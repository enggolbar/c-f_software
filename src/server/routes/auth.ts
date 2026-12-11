import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, insertAndFetch, updateAndFetch } from '../../db/index.ts';
import {
  companies,
  loginSessions,
  roles,
  subscriptionPlans,
  tenantSubscriptions,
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

const signupSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  companyName: z.string().trim().min(2).max(200),
  email: z.string().email().max(191),
  phone: z.string().trim().max(50).optional().default(''),
  password: z.string().min(8).max(100),
});

// Customer account requests create an isolated, disabled tenant until Super Admin approval.
router.post('/signup', authRateLimiter, async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid sign-up details.' });
    const data = parsed.data;
    const email = data.email.trim().toLowerCase();
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing) return res.status(409).json({ error: 'An account request already exists for this email.' });
    const [plan] = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.code, 'basic')).limit(1);
    const [companyAdminRole] = await db.select().from(roles).where(eq(roles.slug, 'company_admin')).limit(1);
    if (!plan || !companyAdminRole) return res.status(503).json({ error: 'Sign-up is temporarily unavailable.' });
    const passwordHash = await hashPassword(data.password);
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const companyCode = `CNF-${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`;

    const created = await db.transaction(async (tx) => {
      const [tenant] = await insertAndFetch(tx, tenants, {
        companyCode,
        name: data.companyName,
        tradeName: data.companyName,
        email,
        phone: data.phone,
        status: 'pending',
        planId: plan.id,
        subscriptionExpiresAt: expiresAt,
        timezone: 'Asia/Dhaka',
        baseCurrency: 'BDT',
      });
      const [user] = await insertAndFetch(tx, users, {
        tenantId: tenant.id,
        email,
        fullName: data.fullName,
        phone: data.phone,
        designation: 'Company Administrator',
        passwordHash,
        isSuperAdmin: false,
        status: 'pending',
      });
      await tx.insert(companies).values({
        tenantId: tenant.id,
        registeredName: data.companyName,
        tradeName: data.companyName,
        email,
        phone: data.phone,
        city: 'Chattogram',
        invoicePrefix: `${companyCode}-INV-`,
        jobPrefixImport: `${companyCode}-IMP-`,
        jobPrefixExport: `${companyCode}-EXP-`,
        defaultCurrency: 'BDT',
      });
      await tx.insert(tenantSubscriptions).values({
        tenantId: tenant.id,
        planId: plan.id,
        status: 'pending',
        billingCycle: 'monthly',
        amountBdt: '0.00',
        expiresAt,
        paymentRef: 'PENDING-APPROVAL',
      });
      await tx.insert(userRoles).values({ tenantId: tenant.id, userId: user.id, roleId: companyAdminRole.id });
      return { tenant, user };
    });
    await writeAuditLog({
      tenantId: created.tenant.id,
      userId: created.user.id,
      userEmail: email,
      action: 'SIGNUP_REQUESTED',
      module: 'auth',
      resourceType: 'tenant',
      resourceId: created.tenant.id,
      ipAddress: req.ip || '',
      details: { companyCode, approvalRequired: true },
    });
    return res.status(202).json({
      message: 'Your account request has been submitted. You can sign in after Super Admin approval.',
      company: { name: created.tenant.name, email: created.tenant.email },
    });
  } catch (error) {
    console.error('Customer sign-up failed:', error);
    return res.status(500).json({ error: 'Unable to submit your account request.' });
  }
});

// Check if a first-run local Super Admin password can be claimed
router.get('/bootstrap-status', async (_req, res) => {
  try {
    await ensureSeeded();
    const localAdmins = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.isSuperAdmin, true))
      .limit(1);

    return res.json({
      canClaimLocalAdmin: localAdmins.length === 0,
    });
  } catch (error) {
    console.error('Bootstrap status error:', error);
    return res.status(500).json({ error: 'Unable to check initialization status.' });
  }
});

// One-time first-run local Super Admin setup (locks permanently once an admin exists)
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
      .where(eq(users.isSuperAdmin, true))
      .limit(1);

    if (existingLocalAdmins.length > 0) {
      return res.status(403).json({
        error: 'Initial local Super Admin account has already been claimed. Please sign in normally.',
      });
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const passwordHash = await hashPassword(parsed.data.password);
    let [defaultTenant] = await db.select().from(tenants).orderBy(tenants.id).limit(1);
    if (!defaultTenant) {
      const [basicPlan] = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.code, 'basic')).limit(1);
      if (!basicPlan) return res.status(503).json({ error: 'Platform setup is not ready. Please contact support.' });
      const platformExpiry = new Date('2099-12-31T23:59:59.000Z');
      [defaultTenant] = await insertAndFetch(db, tenants, {
        companyCode: 'ANZ-PLATFORM',
        name: 'ANZ Hi-Tech Solutions',
        tradeName: 'ANZ Hi-Tech Solutions',
        email: parsed.data.email.trim().toLowerCase(),
        phone: '',
        status: 'active',
        planId: basicPlan.id,
        subscriptionExpiresAt: platformExpiry,
      });
      await db.insert(companies).values({
        tenantId: defaultTenant.id,
        registeredName: 'ANZ Hi-Tech Solutions',
        tradeName: 'ANZ Hi-Tech Solutions',
        email: parsed.data.email.trim().toLowerCase(),
        phone: '',
        city: 'Chattogram',
        invoicePrefix: 'ANZ-INV-',
        jobPrefixImport: 'ANZ-IMP-',
        jobPrefixExport: 'ANZ-EXP-',
        defaultCurrency: 'BDT',
      });
      await db.insert(tenantSubscriptions).values({
        tenantId: defaultTenant.id,
        planId: basicPlan.id,
        status: 'active',
        billingCycle: 'annual',
        amountBdt: '0.00',
        expiresAt: platformExpiry,
        paymentRef: 'PLATFORM-BOOTSTRAP',
      });
    }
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

    if (user.status === 'pending') {
      return res.status(403).json({ error: 'Your account request is waiting for Super Admin approval.' });
    }
    if (user.status === 'rejected') {
      return res.status(403).json({ error: 'Your account request was not approved. Contact support for help.' });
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
