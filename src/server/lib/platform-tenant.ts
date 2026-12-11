import { eq } from 'drizzle-orm';
import { db, insertAndFetch } from '../../db/index.ts';
import { companies, subscriptionPlans, tenantSubscriptions, tenants } from '../../db/schema.ts';

/** Ensure the Super Admin has a stable, non-customer tenant context. */
export async function ensurePlatformTenant(adminEmail: string) {
  const [existing] = await db.select().from(tenants).where(eq(tenants.companyCode, 'ANZ-PLATFORM')).limit(1);
  if (existing) return existing;

  const [plan] = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.code, 'basic')).limit(1);
  if (!plan) throw new Error('Platform subscription plan has not been initialized.');
  const expiresAt = new Date('2099-12-31T23:59:59.000Z');

  try {
    return await db.transaction(async (tx) => {
      const [tenant] = await insertAndFetch(tx, tenants, {
        companyCode: 'ANZ-PLATFORM',
        name: 'ANZ Hi-Tech Solutions',
        tradeName: 'ANZ Hi-Tech Solutions',
        email: adminEmail,
        phone: '',
        status: 'active',
        planId: plan.id,
        subscriptionExpiresAt: expiresAt,
      });
      await tx.insert(companies).values({
        tenantId: tenant.id,
        registeredName: 'ANZ Hi-Tech Solutions',
        tradeName: 'ANZ Hi-Tech Solutions',
        email: adminEmail,
        phone: '',
        city: 'Chattogram',
        invoicePrefix: 'ANZ-INV-',
        jobPrefixImport: 'ANZ-IMP-',
        jobPrefixExport: 'ANZ-EXP-',
        defaultCurrency: 'BDT',
      });
      await tx.insert(tenantSubscriptions).values({
        tenantId: tenant.id,
        planId: plan.id,
        status: 'active',
        billingCycle: 'annual',
        amountBdt: '0.00',
        expiresAt,
        paymentRef: 'PLATFORM-BOOTSTRAP',
      });
      return tenant;
    });
  } catch (error) {
    const [raced] = await db.select().from(tenants).where(eq(tenants.companyCode, 'ANZ-PLATFORM')).limit(1);
    if (raced) return raced;
    throw error;
  }
}
