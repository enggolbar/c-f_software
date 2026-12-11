import { Router } from 'express';
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, insertAndFetch, updateAndFetch } from '../../db/index.ts';
import {
  companies,
  loginSessions,
  roles,
  subscriptionPlans,
  tenants,
  userRoles,
  users,
} from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { hashPassword, hashToken, signAccessToken, verifyPassword } from '../lib/auth-utils.ts';
import { writeAuditLog } from '../lib/audit.ts';
import { AuthRequest, loadUserRolesAndPermissions, requireAuth } from '../middleware/auth.ts';
import { resolveTenant } from '../middleware/tenant.ts';
import { createRateLimiter } from '../middleware/rate-limit.ts';

const router = Router();

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many login attempts. Please wait 15 minutes before trying again.',
});

const loginSchema = z.object({
  email: z.string().email('Please provide a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const claimAdminSchema = z.object({
  fullName: z.string().min(2, 'Full name is required').max(120),
  email: z.string().email('Please provide a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
});

// Check if a first-run local Super Admin password can be claimed
router.get('/bootstrap-status', async (_req, res) => {
  try {
    await ensureSeeded();
    const localAdmins = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.isSuperAdmin, true), isNotNull(users.passwordHash)))
      .limit(1);

    return res.json({
      canClaimLocalAdmin: localAdmins.length === 0,
    });
  } catch (error) {
    console.error('Bootstrap status error:', error);
    return res.status(500).json({ error: 'Unable to check initialization status.' });
  }
});

// One-time atomic first-run local Super Admin setup (locks permanently once claimed)
router.post('/claim-admin', authRateLimiter, async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = claimAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input.' });
    }

    const existingLocalAdmins = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.isSuperAdmin, true), isNotNull(users.passwordHash)))
      .limit(1);

    if (existingLocalAdmins.length > 0) {
      return res.status(403).json({
        error: 'Initial local Super Admin account has already been claimed. Please sign in normally.',
      });
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const passwordHash = await hashPassword(parsed.data.password);
    const [defaultTenant] = await db.select().from(tenants).orderBy(tenants.id).limit(1);
    const [superAdminRole] = await db.select().from(roles).where(eq(roles.slug, 'super_admin')).limit(1);

    const existingUser = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    let adminUser;
    if (existingUser.length > 0) {
      const [updated] = await updateAndFetch(db, users, eq(users.id, existingUser[0].id), {
          fullName: parsed.data.fullName.trim(),
          passwordHash,
          isSuperAdmin: true,
          status: 'active',
          tenantId: existingUser[0].tenantId ?? defaultTenant?.id ?? null,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        });
      adminUser = updated;
    } else {
      const [created] = await insertAndFetch(db, users, {
          tenantId: defaultTenant?.id ?? null,
          email: normalizedEmail,
          fullName: parsed.data.fullName.trim(),
          designation: 'Platform Super Admin',
          passwordHash,
          isSuperAdmin: true,
          status: 'active',
          lastLoginAt: new Date(),
        });
      adminUser = created;
    }

    if (superAdminRole) {
      await db
        .insert(userRoles)
        .values({
          tenantId: adminUser.tenantId,
          userId: adminUser.id,
          roleId: superAdminRole.id,
        })
        .onDuplicateKeyUpdate({ set: { userId: sql`user_id` } });
    }

    const { token, expiresAt } = signAccessToken({
      sub: adminUser.id,
      email: adminUser.email,
      tenantId: adminUser.tenantId,
      isSuperAdmin: adminUser.isSuperAdmin,
    });

    await db.insert(loginSessions).values({
      userId: adminUser.id,
      tenantId: adminUser.tenantId,
      tokenHash: hashToken(token),
      authProvider: 'local',
      ipAddress: req.ip || '',
      userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
      expiresAt,
    });

    await writeAuditLog({
      tenantId: adminUser.tenantId,
      userId: adminUser.id,
      userEmail: adminUser.email,
      action: 'ADMIN_CLAIMED',
      module: 'auth',
      resourceType: 'user',
      resourceId: adminUser.id,
      ipAddress: req.ip || '',
      details: { message: 'First-run local Super Admin password initialized' },
    });

    return res.status(201).json({
      token,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    console.error('Claim admin failed:', error);
    return res.status(500).json({ error: 'Failed to initialize Super Admin account.' });
  }
});

// Local email + password sign-in with bcrypt verification, lockout policy, and session tracking
router.post('/login', authRateLimiter, async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const [user] = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);

    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minsLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      return res.status(423).json({
        error: `Account temporarily locked due to failed logins. Try again in ${minsLeft} minute(s).`,
      });
    }

    if (user.status !== 'active') {
      return res.status(403).json({ error: 'Account is inactive. Contact your company administrator.' });
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= 5;
      await db
        .update(users)
        .set({
          failedLoginAttempts: nextAttempts,
          lockedUntil: shouldLock ? new Date(Date.now() + 15 * 60 * 1000) : null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id));

      await writeAuditLog({
        tenantId: user.tenantId,
        userId: user.id,
        userEmail: user.email,
        action: 'LOGIN_FAILED',
        module: 'auth',
        ipAddress: req.ip || '',
        details: { attempts: nextAttempts, locked: shouldLock },
      });

      return res.status(401).json({
        error: shouldLock
          ? 'Account locked for 15 minutes after 5 failed attempts.'
          : 'Invalid email or password.',
      });
    }

    await db
      .update(users)
      .set({
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    const { token, expiresAt } = signAccessToken({
      sub: user.id,
      email: user.email,
      tenantId: user.tenantId,
      isSuperAdmin: user.isSuperAdmin,
    });

    await db.insert(loginSessions).values({
      userId: user.id,
      tenantId: user.tenantId,
      tokenHash: hashToken(token),
      authProvider: 'local',
      ipAddress: req.ip || '',
      userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
      expiresAt,
    });

    await writeAuditLog({
      tenantId: user.tenantId,
      userId: user.id,
      userEmail: user.email,
      action: 'LOGIN',
      module: 'auth',
      resourceType: 'session',
      ipAddress: req.ip || '',
      details: { provider: 'local' },
    });

    return res.json({
      token,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Authentication service encountered an error.' });
  }
});

// Get current authenticated session context (works for both Firebase Google & Local JWT)
router.get('/me', requireAuth, resolveTenant, async (req: AuthRequest, res) => {
  try {
    const authUser = req.authUser!;
    const activeTenantId = req.activeTenantId!;

    const [tenantRow] = await db
      .select({
        id: tenants.id,
        companyCode: tenants.companyCode,
        name: tenants.name,
        tradeName: tenants.tradeName,
        status: tenants.status,
        timezone: tenants.timezone,
        baseCurrency: tenants.baseCurrency,
        subscriptionExpiresAt: tenants.subscriptionExpiresAt,
        planId: tenants.planId,
        planCode: subscriptionPlans.code,
        planName: subscriptionPlans.name,
        maxUsers: subscriptionPlans.maxUsers,
        maxJobs: subscriptionPlans.maxJobs,
        storageQuotaMb: subscriptionPlans.storageQuotaMb,
        enabledModules: subscriptionPlans.enabledModules,
      })
      .from(tenants)
      .innerJoin(subscriptionPlans, eq(tenants.planId, subscriptionPlans.id))
      .where(eq(tenants.id, activeTenantId))
      .limit(1);

    const [companyRow] = await db
      .select()
      .from(companies)
      .where(eq(companies.tenantId, activeTenantId))
      .limit(1);

    let availableTenants: { id: number; companyCode: string; name: string; status: string }[] = [];
    if (authUser.isSuperAdmin) {
      availableTenants = await db
        .select({
          id: tenants.id,
          companyCode: tenants.companyCode,
          name: tenants.name,
          status: tenants.status,
        })
        .from(tenants)
        .orderBy(tenants.id);
    }

    const { roleList, permSet } = await loadUserRolesAndPermissions(authUser.id);

    return res.json({
      user: authUser,
      roles: roleList,
      permissions: Array.from(permSet),
      tenant: tenantRow,
      company: companyRow || null,
      isTenantImpersonated: Boolean(req.isTenantImpersonated),
      availableTenants,
    });
  } catch (error) {
    console.error('Failed to load session context:', error);
    return res.status(500).json({ error: 'Failed to load workspace profile.' });
  }
});

// Update language preference
router.patch('/preferences', requireAuth, async (req: AuthRequest, res) => {
  try {
    const lang = req.body?.preferredLanguage;
    if (lang !== 'en' && lang !== 'bn') {
      return res.status(400).json({ error: 'Language must be en or bn.' });
    }

    await db
      .update(users)
      .set({ preferredLanguage: lang, updatedAt: new Date() })
      .where(eq(users.id, req.authUser!.id));

    return res.json({ preferredLanguage: lang });
  } catch (error) {
    console.error('Preference update failed:', error);
    return res.status(500).json({ error: 'Unable to save preference.' });
  }
});

// Revoke active server-side session
router.post('/logout', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (req.sessionId) {
      await db
        .update(loginSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(loginSessions.id, req.sessionId), isNull(loginSessions.revokedAt)));
    }

    await writeAuditLog({
      tenantId: req.authUser?.tenantId,
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      action: 'LOGOUT',
      module: 'auth',
      ipAddress: req.ip || '',
    });

    return res.json({ success: true });
  } catch (error) {
    console.error('Logout error:', error);
    return res.status(500).json({ error: 'Unable to complete logout.' });
  }
});

export default router;
