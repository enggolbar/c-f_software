import { Router } from 'express';
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, insertAndFetch, updateAndFetch, isUniqueViolation } from '../../db/index.ts';
import { supplierBillPayments, supplierBills, vendors } from '../../db/schema.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { resolveTenant } from '../middleware/tenant.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { writeAuditLog } from '../lib/audit.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

const vendorSchema = z.object({
  vendorCode: z.string().trim().min(2).max(40), companyName: z.string().trim().min(2).max(220),
  category: z.string().trim().min(2).max(80).default('General Supplier'), contactPerson: z.string().max(150).optional().default(''),
  phone: z.string().max(50).optional().default(''), email: z.string().email().or(z.literal('')).optional().default(''),
  address: z.string().max(400).optional().default(''), binNumber: z.string().max(80).optional().default(''),
  tinNumber: z.string().max(80).optional().default(''), bankInfo: z.string().max(300).optional().default(''),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(30), status: z.enum(['active','inactive','on_hold']).default('active'),
});

router.get('/', requirePermission('billing:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const [vendorRows, billRows] = await Promise.all([
      db.select().from(vendors).where(eq(vendors.tenantId, tenantId)).orderBy(desc(vendors.createdAt)),
      db.select({ vendorId: supplierBills.vendorId, supplierName: supplierBills.supplierName, totalAmountBdt: supplierBills.totalAmountBdt, paidAmountBdt: supplierBills.paidAmountBdt }).from(supplierBills).where(eq(supplierBills.tenantId, tenantId)),
    ]);
    return res.json({ vendors: vendorRows.map((vendor) => {
      const sameNameProfiles = vendorRows.filter((candidate) => candidate.companyName.trim().toLowerCase() === vendor.companyName.trim().toLowerCase());
      const linkedBills = billRows.filter((bill) => bill.vendorId === vendor.id || (sameNameProfiles.length === 1 && bill.vendorId === null && bill.supplierName.trim().toLowerCase() === vendor.companyName.trim().toLowerCase()));
      return { ...vendor, billCount: linkedBills.length, totalBilledBdt: linkedBills.reduce((sum, bill) => sum + Number(bill.totalAmountBdt), 0).toFixed(2), totalPaidBdt: linkedBills.reduce((sum, bill) => sum + Number(bill.paidAmountBdt), 0).toFixed(2), outstandingBdt: linkedBills.reduce((sum, bill) => sum + Math.max(0, Number(bill.totalAmountBdt) - Number(bill.paidAmountBdt)), 0).toFixed(2) };
    }) });
  } catch (error) { console.error('List vendors failed:', error); return res.status(500).json({ error: 'Unable to load vendor directory.' }); }
});

router.get('/:id/ledger', requirePermission('billing:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!; const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid vendor ID.' });
    const [vendor] = await db.select().from(vendors).where(and(eq(vendors.id, id), eq(vendors.tenantId, tenantId))).limit(1);
    if (!vendor) return res.status(404).json({ error: 'Vendor not found in your company.' });
    const sameNameProfiles = await db.select({ id: vendors.id }).from(vendors).where(and(eq(vendors.tenantId, tenantId), sql`lower(trim(${vendors.companyName})) = lower(trim(${vendor.companyName}))`));
    const legacyNameMatch = sameNameProfiles.length === 1 ? and(isNull(supplierBills.vendorId), sql`lower(trim(${supplierBills.supplierName})) = lower(trim(${vendor.companyName}))`) : undefined;
    const bills = await db.select().from(supplierBills).where(and(eq(supplierBills.tenantId, tenantId), legacyNameMatch ? or(eq(supplierBills.vendorId, id), legacyNameMatch) : eq(supplierBills.vendorId, id))).orderBy(desc(supplierBills.billDate), desc(supplierBills.id));
    const billIds = bills.map((bill) => bill.id);
    const payments = billIds.length ? await db.select().from(supplierBillPayments).where(and(eq(supplierBillPayments.tenantId, tenantId), inArray(supplierBillPayments.billId, billIds))).orderBy(desc(supplierBillPayments.paymentDate), desc(supplierBillPayments.id)) : [];
    const paymentByBill = new Map<number, typeof payments>();
    payments.forEach((payment) => paymentByBill.set(payment.billId, [...(paymentByBill.get(payment.billId) || []), payment]));
    return res.json({ vendor, bills: bills.map((bill) => ({ ...bill, dueAmountBdt: Math.max(0, Number(bill.totalAmountBdt) - Number(bill.paidAmountBdt)).toFixed(2), payments: paymentByBill.get(bill.id) || [] })), summary: { billCount: bills.length, billedBdt: bills.reduce((sum, bill) => sum + Number(bill.totalAmountBdt), 0), paidBdt: bills.reduce((sum, bill) => sum + Number(bill.paidAmountBdt), 0), outstandingBdt: bills.reduce((sum, bill) => sum + Math.max(0, Number(bill.totalAmountBdt) - Number(bill.paidAmountBdt)), 0) } });
  } catch (error) { console.error('Vendor ledger failed:', error); return res.status(500).json({ error: 'Unable to load vendor ledger.' }); }
});

router.post('/', requirePermission('billing:create'), async (req: AuthRequest, res) => {
  const parsed = vendorSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid vendor details.' });
  try {
    const [vendor] = await insertAndFetch(db, vendors, { ...parsed.data, vendorCode: parsed.data.vendorCode.toUpperCase(), companyName: parsed.data.companyName.trim(), email: parsed.data.email.toLowerCase(), tenantId: req.activeTenantId!, createdBy: req.authUser!.id, updatedBy: req.authUser!.id });
    await writeAuditLog({ tenantId: req.activeTenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'CREATE', module: 'vendors', resourceType: 'vendor', resourceId: vendor.id, ipAddress: req.ip || '', details: { vendorCode: vendor.vendorCode, companyName: vendor.companyName } });
    return res.status(201).json({ vendor });
  } catch (error: unknown) { if (isUniqueViolation(error)) return res.status(409).json({ error: 'Vendor code already exists in your company.' }); console.error('Create vendor failed:', error); return res.status(500).json({ error: 'Unable to create vendor.' }); }
});

router.put('/:id', requirePermission('billing:edit'), async (req: AuthRequest, res) => {
  const parsed = vendorSchema.safeParse(req.body); const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) return res.status(400).json({ error: 'Valid vendor details are required.' });
  try {
    const vendor = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(vendors).where(and(eq(vendors.id, id), eq(vendors.tenantId, req.activeTenantId!))).for('update').limit(1);
      if (!existing) return null;
      const sameNameProfiles = await tx.select({ id: vendors.id }).from(vendors).where(and(eq(vendors.tenantId, req.activeTenantId!), sql`lower(trim(${vendors.companyName})) = lower(trim(${existing.companyName}))`));
      if (sameNameProfiles.length === 1) await tx.update(supplierBills).set({ vendorId: id }).where(and(eq(supplierBills.tenantId, req.activeTenantId!), isNull(supplierBills.vendorId), sql`lower(trim(${supplierBills.supplierName})) = lower(trim(${existing.companyName}))`));
      const [updated] = await updateAndFetch(tx, vendors, and(eq(vendors.id, id), eq(vendors.tenantId, req.activeTenantId!)), { ...parsed.data, vendorCode: parsed.data.vendorCode.toUpperCase(), companyName: parsed.data.companyName.trim(), email: parsed.data.email.toLowerCase(), updatedBy: req.authUser!.id, updatedAt: new Date() });
      return updated;
    });
    if (!vendor) return res.status(404).json({ error: 'Vendor not found in your company.' });
    await writeAuditLog({ tenantId: req.activeTenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'UPDATE', module: 'vendors', resourceType: 'vendor', resourceId: vendor.id, ipAddress: req.ip || '', details: { vendorCode: vendor.vendorCode, companyName: vendor.companyName } });
    return res.json({ vendor });
  } catch (error: unknown) { if (isUniqueViolation(error)) return res.status(409).json({ error: 'Vendor code already exists in your company.' }); console.error('Update vendor failed:', error); return res.status(500).json({ error: 'Unable to update vendor.' }); }
});

export default router;
