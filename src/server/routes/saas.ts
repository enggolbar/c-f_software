import { Router } from 'express';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db, insertAndFetch, updateAndFetch, isUniqueViolation } from '../../db/index.ts';
import {
  companies,
  jobs,
  subscriptionPlans,
  tenantSubscriptions,
  tenants,
  users,
} from '../../db/schema.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { requireSuperAdmin } from '../middleware/rbac.ts';
import { writeAuditLog } from '../lib/audit.ts';

const router = Router();

router.use(requireAuth, requireSuperAdmin);

const createTenantSchema = z.object({
  companyCode: z.string().min(3).max(30).regex(/^[A-Za-z0-9-]+$/, 'Code may only contain letters, numbers, and hyphens'),
  name: z.string().min(2).max(200),
  tradeName: z.string().max(200).optional().default(''),
  email: z.string().email(),
  phone: z.string().max(50).optional().default(''),
  planId: z.coerce.number().int().positive(),
  status: z.enum(['active', 'trial', 'suspended', 'expired']).default('trial'),
  durationDays: z.coerce.number().int().min(7).max(730).default(30),
});

const updateTenantSchema = z.object({
  name: z.string().min(2).max(200).optional(),
  tradeName: z.string().max(200).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(50).optional(),
  planId: z.coerce.number().int().positive().optional(),
  status: z.enum(['active', 'trial', 'suspended', 'expired', 'pending', 'rejected']).optional(),
  extendDays: z.coerce.number().int().min(1).max(730).optional(),
});

const updatePlanSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().max(300).optional(),
  monthlyPriceBdt: z.coerce.number().min(0).optional(),
  annualPriceBdt: z.coerce.number().min(0).optional(),
  maxUsers: z.coerce.number().int().min(1).max(10000).optional(),
  maxJobs: z.coerce.number().int().min(10).max(1000000).optional(),
  storageQuotaMb: z.coerce.number().int().min(256).max(5000000).optional(),
  documentUploadLimit: z.coerce.number().int().min(50).max(1000000).optional(),
  isActive: z.boolean().optional(),
});

// SaaS Overview KPIs
router.get('/overview', async (_req: AuthRequest, res) => {
  try {
    const allTenants = await db
      .select({
        id: tenants.id,
        status: tenants.status,
        planId: tenants.planId,
        planName: subscriptionPlans.name,
        monthlyPriceBdt: subscriptionPlans.monthlyPriceBdt,
      })
      .from(tenants)
      .innerJoin(subscriptionPlans, eq(tenants.planId, subscriptionPlans.id));

    const [{ totalUsers }] = await db.select({ totalUsers: count() }).from(users);
    const [{ totalJobs }] = await db.select({ totalJobs: count() }).from(jobs);

    let activeCount = 0;
    let trialCount = 0;
    let suspendedCount = 0;
    let expiredCount = 0;
    let mrrBdt = 0;
    const planBreakdownMap = new Map<string, number>();

    for (const t of allTenants) {
      if (t.status === 'active') {
        activeCount += 1;
        mrrBdt += Number(t.monthlyPriceBdt) || 0;
      } else if (t.status === 'trial') {
        trialCount += 1;
      } else if (t.status === 'suspended') {
        suspendedCount += 1;
      } else if (t.status === 'expired') {
        expiredCount += 1;
      }
      planBreakdownMap.set(t.planName, (planBreakdownMap.get(t.planName) || 0) + 1);
    }

    return res.json({
      totalCompanies: allTenants.length,
      activeCompanies: activeCount,
      trialCompanies: trialCount,
      suspendedCompanies: suspendedCount,
      expiredSubscriptions: expiredCount,
      totalUsers: Number(totalUsers),
      totalJobs: Number(totalJobs),
      mrrBdt: Math.round(mrrBdt * 100) / 100,
      planBreakdown: Array.from(planBreakdownMap.entries()).map(([name, tenantsCount]) => ({
        name,
        tenantsCount,
      })),
    });
  } catch (error) {
    console.error('SaaS overview query failed:', error);
    return res.status(500).json({ error: 'Unable to load SaaS administration metrics.' });
  }
});

// List all tenants with live usage metrics
router.get('/tenants', async (_req: AuthRequest, res) => {
  try {
    const tenantRows = await db
      .select({
        id: tenants.id,
        companyCode: tenants.companyCode,
        name: tenants.name,
        tradeName: tenants.tradeName,
        email: tenants.email,
        phone: tenants.phone,
        status: tenants.status,
        planId: tenants.planId,
        planName: subscriptionPlans.name,
        planCode: subscriptionPlans.code,
        maxUsers: subscriptionPlans.maxUsers,
        maxJobs: subscriptionPlans.maxJobs,
        monthlyPriceBdt: subscriptionPlans.monthlyPriceBdt,
        trialEndsAt: tenants.trialEndsAt,
        subscriptionExpiresAt: tenants.subscriptionExpiresAt,
        createdAt: tenants.createdAt,
      })
      .from(tenants)
      .innerJoin(subscriptionPlans, eq(tenants.planId, subscriptionPlans.id))
      .orderBy(desc(tenants.createdAt));

    const userCounts = await db
      .select({ tenantId: users.tenantId, total: count() })
      .from(users)
      .groupBy(users.tenantId);

    const pendingOwners = await db
      .select({ tenantId: users.tenantId, fullName: users.fullName })
      .from(users)
      .where(eq(users.status, 'pending'));

    const jobCounts = await db
      .select({ tenantId: jobs.tenantId, total: count() })
      .from(jobs)
      .groupBy(jobs.tenantId);

    const userMap = new Map(userCounts.map((r) => [r.tenantId, Number(r.total)]));
    const jobMap = new Map(jobCounts.map((r) => [r.tenantId, Number(r.total)]));

    return res.json({
      tenants: tenantRows.map((t) => ({
        ...t,
        userCount: userMap.get(t.id) || 0,
        jobCount: jobMap.get(t.id) || 0,
        requestedByName: pendingOwners.find((owner) => owner.tenantId === t.id)?.fullName || '',
      })),
    });
  } catch (error) {
    console.error('List tenants failed:', error);
    return res.status(500).json({ error: 'Unable to load registered companies.' });
  }
});

// Create a new C&F company tenant (transactional: tenant + company profile + subscription billing entry)
router.post('/tenants', async (req: AuthRequest, res) => {
  try {
    const parsed = createTenantSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid company details.' });
    }

    const data = parsed.data;
    const [plan] = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.id, data.planId))
      .limit(1);

    if (!plan) {
      return res.status(404).json({ error: 'Selected subscription plan does not exist.' });
    }

    const expiresAt = new Date(Date.now() + data.durationDays * 24 * 60 * 60 * 1000);

    const createdTenant = await db.transaction(async (tx) => {
      const [tenant] = await insertAndFetch(tx, tenants, {
          companyCode: data.companyCode.toUpperCase(),
          name: data.name.trim(),
          tradeName: data.tradeName.trim(),
          email: data.email.trim().toLowerCase(),
          phone: data.phone.trim(),
          status: data.status,
          planId: plan.id,
          trialEndsAt: data.status === 'trial' ? expiresAt : null,
          subscriptionExpiresAt: expiresAt,
          timezone: 'Asia/Dhaka',
          baseCurrency: 'BDT',
        });

      await tx.insert(companies).values({
        tenantId: tenant.id,
        registeredName: tenant.name,
        tradeName: tenant.tradeName || tenant.name,
        email: tenant.email,
        phone: tenant.phone,
        city: 'Chattogram',
        invoicePrefix: `${tenant.companyCode}-INV-`,
        jobPrefixImport: `${tenant.companyCode}-IMP-`,
        jobPrefixExport: `${tenant.companyCode}-EXP-`,
        defaultCurrency: 'BDT',
      });

      await tx.insert(tenantSubscriptions).values({
        tenantId: tenant.id,
        planId: plan.id,
        status: data.status === 'trial' ? 'trial' : 'active',
        billingCycle: 'monthly',
        amountBdt: data.status === 'trial' ? '0.00' : plan.monthlyPriceBdt,
        expiresAt,
        paymentRef: `SAAS-INIT-${Date.now()}`,
      });

      return tenant;
    });

    await writeAuditLog({
      tenantId: createdTenant.id,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'CREATE',
      module: 'saas',
      resourceType: 'tenant',
      resourceId: createdTenant.id,
      ipAddress: req.ip || '',
      details: { companyCode: createdTenant.companyCode, plan: plan.name, status: createdTenant.status },
    });

    return res.status(201).json({ tenant: createdTenant });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({ error: 'A company with that Company Code already exists.' });
    }
    console.error('Create tenant failed:', error);
    return res.status(500).json({ error: 'Unable to register new C&F company.' });
  }
});

// Update tenant status, plan, or subscription duration
router.patch('/tenants/:id', async (req: AuthRequest, res) => {
  try {
    const tenantId = Number(req.params.id);
    if (!Number.isInteger(tenantId) || tenantId <= 0) {
      return res.status(400).json({ error: 'Invalid company ID.' });
    }

    const parsed = updateTenantSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
    }

    const [existing] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'Company not found.' });
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.name !== undefined) updates.name = parsed.data.name.trim();
    if (parsed.data.tradeName !== undefined) updates.tradeName = parsed.data.tradeName.trim();
    if (parsed.data.email !== undefined) updates.email = parsed.data.email.trim().toLowerCase();
    if (parsed.data.phone !== undefined) updates.phone = parsed.data.phone.trim();
    if (parsed.data.status !== undefined) updates.status = parsed.data.status;
    if (parsed.data.planId !== undefined) updates.planId = parsed.data.planId;
    if (parsed.data.extendDays !== undefined) {
      const baseDate =
        existing.subscriptionExpiresAt && existing.subscriptionExpiresAt > new Date()
          ? existing.subscriptionExpiresAt
          : new Date();
      updates.subscriptionExpiresAt = new Date(
        baseDate.getTime() + parsed.data.extendDays * 24 * 60 * 60 * 1000
      );
    }

    const updated = await db.transaction(async (tx) => {
      const [tenant] = await updateAndFetch(tx, tenants, eq(tenants.id, tenantId), updates);
      if (parsed.data.status === 'trial' || parsed.data.status === 'active') {
        const approvalExpiry = existing.status === 'pending' ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) : undefined;
        await tx.update(users).set({ status: 'active', updatedAt: new Date() }).where(and(eq(users.tenantId, tenantId), inArray(users.status, ['pending', 'rejected'])));
        await tx.update(tenantSubscriptions).set({
          status: parsed.data.status,
          ...(approvalExpiry ? { startedAt: new Date(), expiresAt: approvalExpiry } : {}),
        }).where(and(eq(tenantSubscriptions.tenantId, tenantId), inArray(tenantSubscriptions.status, ['pending', 'rejected'])));
        if (approvalExpiry) {
          await tx.update(tenants).set({
            subscriptionExpiresAt: approvalExpiry,
            trialEndsAt: parsed.data.status === 'trial' ? approvalExpiry : null,
          }).where(eq(tenants.id, tenantId));
        }
      } else if (parsed.data.status === 'rejected') {
        await tx.update(users).set({ status: 'rejected', updatedAt: new Date() }).where(and(eq(users.tenantId, tenantId), eq(users.status, 'pending')));
        await tx.update(tenantSubscriptions).set({ status: 'rejected' }).where(and(eq(tenantSubscriptions.tenantId, tenantId), eq(tenantSubscriptions.status, 'pending')));
      }
      return tenant;
    });

    await writeAuditLog({
      tenantId: updated.id,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: existing.status === 'pending' && (parsed.data.status === 'trial' || parsed.data.status === 'active')
        ? 'SIGNUP_APPROVED'
        : parsed.data.status === 'rejected'
          ? 'SIGNUP_REJECTED'
          : 'UPDATE',
      module: 'saas',
      resourceType: 'tenant',
      resourceId: updated.id,
      ipAddress: req.ip || '',
      details: parsed.data,
    });

    return res.json({ tenant: updated });
  } catch (error) {
    console.error('Update tenant failed:', error);
    return res.status(500).json({ error: 'Unable to update company.' });
  }
});

// List configurable subscription plans
router.get('/plans', async (_req: AuthRequest, res) => {
  try {
    const plans = await db.select().from(subscriptionPlans).orderBy(subscriptionPlans.id);
    return res.json({ plans });
  } catch (error) {
    console.error('Fetch plans failed:', error);
    return res.status(500).json({ error: 'Unable to load subscription plans.' });
  }
});

// Update configurable subscription plan limits & pricing (never hardcoded!)
router.patch('/plans/:id', async (req: AuthRequest, res) => {
  try {
    const planId = Number(req.params.id);
    if (!Number.isInteger(planId) || planId <= 0) {
      return res.status(400).json({ error: 'Invalid plan ID.' });
    }

    const parsed = updatePlanSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid plan configuration.' });
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.name !== undefined) updates.name = parsed.data.name.trim();
    if (parsed.data.description !== undefined) updates.description = parsed.data.description.trim();
    if (parsed.data.monthlyPriceBdt !== undefined) updates.monthlyPriceBdt = parsed.data.monthlyPriceBdt.toFixed(2);
    if (parsed.data.annualPriceBdt !== undefined) updates.annualPriceBdt = parsed.data.annualPriceBdt.toFixed(2);
    if (parsed.data.maxUsers !== undefined) updates.maxUsers = parsed.data.maxUsers;
    if (parsed.data.maxJobs !== undefined) updates.maxJobs = parsed.data.maxJobs;
    if (parsed.data.storageQuotaMb !== undefined) updates.storageQuotaMb = parsed.data.storageQuotaMb;
    if (parsed.data.documentUploadLimit !== undefined) updates.documentUploadLimit = parsed.data.documentUploadLimit;
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;

    const [updated] = await updateAndFetch(db, subscriptionPlans, eq(subscriptionPlans.id, planId), updates);

    if (!updated) {
      return res.status(404).json({ error: 'Subscription plan not found.' });
    }

    await writeAuditLog({
      tenantId: null,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'UPDATE',
      module: 'saas',
      resourceType: 'subscription_plan',
      resourceId: updated.id,
      ipAddress: req.ip || '',
      details: parsed.data,
    });

    return res.json({ plan: updated });
  } catch (error) {
    console.error('Update plan failed:', error);
    return res.status(500).json({ error: 'Unable to update subscription plan.' });
  }
});

export default router;
