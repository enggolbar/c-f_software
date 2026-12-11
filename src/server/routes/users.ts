import { Router } from 'express';
import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, insertAndFetch, isUniqueViolation } from '../../db/index.ts';
import {
  loginSessions,
  permissions,
  rolePermissions,
  roles,
  subscriptionPlans,
  tenants,
  userRoles,
  users,
} from '../../db/schema.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { resolveTenant } from '../middleware/tenant.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { hashPassword } from '../lib/auth-utils.ts';
import { writeAuditLog } from '../lib/audit.ts';
import { checkPlanQuota } from '../services/erp-logic.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

const createUserSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(40).optional().default(''),
  designation: z.string().max(100).optional().default(''),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  roleIds: z.array(z.coerce.number().int().positive()).min(1, 'Assign at least one role'),
});

const updateUserSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().max(40).optional(),
  designation: z.string().max(100).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  unlockAccount: z.boolean().optional(),
  roleIds: z.array(z.coerce.number().int().positive()).min(1).optional(),
});

// List users strictly scoped to active tenant
router.get('/users', requirePermission('users:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const tenantUsers = await db
      .select({
        id: users.id,
        tenantId: users.tenantId,
        email: users.email,
        fullName: users.fullName,
        phone: users.phone,
        designation: users.designation,
        isSuperAdmin: users.isSuperAdmin,
        status: users.status,
        failedLoginAttempts: users.failedLoginAttempts,
        lockedUntil: users.lockedUntil,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.tenantId, tenantId))
      .orderBy(desc(users.createdAt));

    const userIds = tenantUsers.map((u) => u.id);
    const assignedRoles =
      userIds.length > 0
        ? await db
            .select({
              userId: userRoles.userId,
              roleId: roles.id,
              roleName: roles.name,
              roleSlug: roles.slug,
            })
            .from(userRoles)
            .innerJoin(roles, eq(userRoles.roleId, roles.id))
            .where(inArray(userRoles.userId, userIds))
        : [];

    const roleMap = new Map<number, { id: number; name: string; slug: string }[]>();
    for (const ar of assignedRoles) {
      const list = roleMap.get(ar.userId) || [];
      list.push({ id: ar.roleId, name: ar.roleName, slug: ar.roleSlug });
      roleMap.set(ar.userId, list);
    }

    return res.json({
      users: tenantUsers.map((u) => ({
        ...u,
        roles: roleMap.get(u.id) || [],
      })),
    });
  } catch (error) {
    console.error('List users failed:', error);
    return res.status(500).json({ error: 'Unable to load company users.' });
  }
});

router.get('/users/login-history', requirePermission('users:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const rows = await db.select({
      id: loginSessions.id,
      userId: users.id,
      fullName: users.fullName,
      email: users.email,
      authProvider: loginSessions.authProvider,
      ipAddress: loginSessions.ipAddress,
      userAgent: loginSessions.userAgent,
      createdAt: loginSessions.createdAt,
      expiresAt: loginSessions.expiresAt,
      revokedAt: loginSessions.revokedAt,
    }).from(loginSessions).innerJoin(users, eq(loginSessions.userId, users.id))
      .where(and(eq(loginSessions.tenantId, tenantId), eq(users.tenantId, tenantId)))
      .orderBy(desc(loginSessions.createdAt)).limit(300);
    return res.json({ sessions: rows });
  } catch (error) {
    console.error('List login history failed:', error);
    return res.status(500).json({ error: 'Unable to load tenant login history.' });
  }
});

// Create tenant user (dynamically checks subscription plan maxUsers quota!)
router.post('/users', requirePermission('users:create'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid user details.' });
    }

    // Dynamic subscription quota enforcement
    const [tenantPlan] = await db
      .select({ maxUsers: subscriptionPlans.maxUsers })
      .from(tenants)
      .innerJoin(subscriptionPlans, eq(tenants.planId, subscriptionPlans.id))
      .where(eq(tenants.id, tenantId))
      .limit(1);

    const [{ currentUsers }] = await db
      .select({ currentUsers: count() })
      .from(users)
      .where(eq(users.tenantId, tenantId));

    const quota = checkPlanQuota(Number(currentUsers), tenantPlan?.maxUsers || 5, 'users');
    if (!quota.allowed) {
      return res.status(403).json({ error: quota.reason });
    }

    // Prevent non-SuperAdmin from assigning super_admin role
    const selectedRoles = await db
      .select()
      .from(roles)
      .where(inArray(roles.id, parsed.data.roleIds));

    if (selectedRoles.length === 0) {
      return res.status(400).json({ error: 'Selected roles are invalid.' });
    }

    if (!req.authUser!.isSuperAdmin && selectedRoles.some((r) => r.slug === 'super_admin')) {
      return res.status(403).json({ error: 'Cannot assign Super Admin role from a company workspace.' });
    }

    const passwordHash = await hashPassword(parsed.data.password);

    const createdUser = await db.transaction(async (tx) => {
      const [newUser] = await insertAndFetch(tx, users, {
          tenantId,
          email: parsed.data.email.trim().toLowerCase(),
          fullName: parsed.data.fullName.trim(),
          phone: parsed.data.phone.trim(),
          designation: parsed.data.designation.trim(),
          passwordHash,
          isSuperAdmin: false,
          status: 'active',
        }, {
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          designation: users.designation,
          status: users.status,
          tenantId: users.tenantId,
        });

      await tx.insert(userRoles).values(
        selectedRoles.map((r) => ({
          tenantId,
          userId: newUser.id,
          roleId: r.id,
        }))
      );

      return newUser;
    });

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'CREATE',
      module: 'users',
      resourceType: 'user',
      resourceId: createdUser.id,
      ipAddress: req.ip || '',
      details: { email: createdUser.email, roles: selectedRoles.map((r) => r.slug) },
    });

    return res.status(201).json({ user: createdUser });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({ error: 'A user with this email address already exists.' });
    }
    console.error('Create user failed:', error);
    return res.status(500).json({ error: 'Unable to create user.' });
  }
});

// Update user strictly within active tenant
router.patch('/users/:id', requirePermission('users:edit'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const targetUserId = Number(req.params.id);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
    }

    // Strict tenant ownership check
    const [existing] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, targetUserId), eq(users.tenantId, tenantId)))
      .limit(1);

    if (!existing) {
      await writeAuditLog({
        tenantId,
        userId: req.authUser!.id,
        userEmail: req.authUser!.email,
        action: 'ACCESS_DENIED',
        module: 'users',
        resourceType: 'user',
        resourceId: targetUserId,
        ipAddress: req.ip || '',
        details: { reason: 'Target user not found in active tenant' },
      });
      return res.status(404).json({ error: 'User not found in your company.' });
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.fullName !== undefined) updates.fullName = parsed.data.fullName.trim();
    if (parsed.data.phone !== undefined) updates.phone = parsed.data.phone.trim();
    if (parsed.data.designation !== undefined) updates.designation = parsed.data.designation.trim();
    if (parsed.data.status !== undefined) updates.status = parsed.data.status;
    if (parsed.data.unlockAccount) {
      updates.failedLoginAttempts = 0;
      updates.lockedUntil = null;
    }

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set(updates)
        .where(and(eq(users.id, targetUserId), eq(users.tenantId, tenantId)));

      if (parsed.data.roleIds) {
        const selectedRoles = await tx
          .select()
          .from(roles)
          .where(inArray(roles.id, parsed.data.roleIds));

        if (!req.authUser!.isSuperAdmin && selectedRoles.some((r) => r.slug === 'super_admin')) {
          throw new Error('SUPER_ADMIN_ROLE_FORBIDDEN');
        }

        await tx.delete(userRoles).where(eq(userRoles.userId, targetUserId));
        if (selectedRoles.length > 0) {
          await tx.insert(userRoles).values(
            selectedRoles.map((r) => ({
              tenantId,
              userId: targetUserId,
              roleId: r.id,
            }))
          );
        }
      }
    });

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'UPDATE',
      module: 'users',
      resourceType: 'user',
      resourceId: targetUserId,
      ipAddress: req.ip || '',
      details: { status: parsed.data.status, unlockAccount: parsed.data.unlockAccount },
    });

    return res.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === 'SUPER_ADMIN_ROLE_FORBIDDEN') {
      return res.status(403).json({ error: 'Cannot assign Super Admin role.' });
    }
    console.error('Update user failed:', error);
    return res.status(500).json({ error: 'Unable to update user.' });
  }
});

// Revoke all sessions for a tenant user
router.post('/users/:id/revoke-sessions', requirePermission('users:edit'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const targetUserId = Number(req.params.id);

    const [existing] = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(and(eq(users.id, targetUserId), eq(users.tenantId, tenantId)))
      .limit(1);

    if (!existing) {
      return res.status(404).json({ error: 'User not found in your company.' });
    }

    await db
      .update(loginSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(loginSessions.userId, targetUserId), isNull(loginSessions.revokedAt)));

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'SESSION_REVOKED',
      module: 'users',
      resourceType: 'user',
      resourceId: targetUserId,
      ipAddress: req.ip || '',
      details: { targetEmail: existing.email },
    });

    return res.json({ success: true });
  } catch (error) {
    console.error('Revoke sessions failed:', error);
    return res.status(500).json({ error: 'Unable to revoke user sessions.' });
  }
});

// List RBAC Roles and Permission Matrix
router.get('/roles', requirePermission('roles:view'), async (req: AuthRequest, res) => {
  try {
    const allRoles = await db.select().from(roles).orderBy(roles.id);
    const allPerms = await db.select().from(permissions).orderBy(permissions.module, permissions.id);
    const mappings = await db.select().from(rolePermissions);

    const permById = new Map(allPerms.map((p) => [p.id, p.code]));
    const rolePermMap = new Map<number, string[]>();
    for (const m of mappings) {
      const code = permById.get(m.permissionId);
      if (code) {
        const list = rolePermMap.get(m.roleId) || [];
        list.push(code);
        rolePermMap.set(m.roleId, list);
      }
    }

    // Hide super_admin role from non-super-admins
    const visibleRoles = req.authUser!.isSuperAdmin
      ? allRoles
      : allRoles.filter((r) => r.slug !== 'super_admin');

    return res.json({
      roles: visibleRoles.map((r) => ({
        ...r,
        permissions: rolePermMap.get(r.id) || [],
      })),
      permissionsCatalog: allPerms,
    });
  } catch (error) {
    console.error('Fetch roles failed:', error);
    return res.status(500).json({ error: 'Unable to load roles and permissions.' });
  }
});

// Update granular permissions for a role
router.put('/roles/:id/permissions', requirePermission('roles:edit'), async (req: AuthRequest, res) => {
  try {
    const roleId = Number(req.params.id);
    const permissionCodes = z.array(z.string()).safeParse(req.body?.permissions);
    if (!Number.isInteger(roleId) || roleId <= 0 || !permissionCodes.success) {
      return res.status(400).json({ error: 'Invalid role or permission list.' });
    }

    const [roleRow] = await db.select().from(roles).where(eq(roles.id, roleId)).limit(1);
    if (!roleRow) {
      return res.status(404).json({ error: 'Role not found.' });
    }

    if (roleRow.slug === 'super_admin') {
      return res.status(403).json({ error: 'Super Admin permissions are immutable.' });
    }

    const validPerms =
      permissionCodes.data.length > 0
        ? await db.select().from(permissions).where(inArray(permissions.code, permissionCodes.data))
        : [];

    const filteredPerms = req.authUser!.isSuperAdmin
      ? validPerms
      : validPerms.filter((p) => p.module !== 'saas');

    await db.transaction(async (tx) => {
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
      if (filteredPerms.length > 0) {
        await tx.insert(rolePermissions).values(
          filteredPerms.map((p) => ({
            roleId,
            permissionId: p.id,
          }))
        );
      }
    });

    await writeAuditLog({
      tenantId: req.activeTenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'PERMISSION_UPDATE',
      module: 'roles',
      resourceType: 'role',
      resourceId: roleId,
      ipAddress: req.ip || '',
      details: { roleSlug: roleRow.slug, permissionCount: filteredPerms.length },
    });

    return res.json({ success: true, permissions: filteredPerms.map((p) => p.code) });
  } catch (error) {
    console.error('Update role permissions failed:', error);
    return res.status(500).json({ error: 'Unable to update role permissions.' });
  }
});

export default router;
