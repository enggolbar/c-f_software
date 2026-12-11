import { Router } from 'express';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  db, jobs, journalEntries, journalVouchers, supplierBills, supplierBillPayments, vendors, insertAndFetch, updateAndFetch, isUniqueViolation,
} from '../../database/index.ts';
import { AuthRequest, requireAuth, resolveTenant, requirePermission } from '../../middleware/index.ts';
import { writeAuditLog } from '../../utils/index.ts';
import { round2 } from '../../../../src/server/services/erp-logic.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

const EXPENSE_ACCOUNTS = {
  '5010': 'Direct Job & Documentation Expense',
  '5020': 'Staff Salary & Allowance Expense',
  '5030': 'Office & Administration Expense',
  '5040': 'Transport & Delivery Expense',
} as const;
const PAYMENT_ACCOUNTS = {
  '1010': 'Cash in Hand',
  '1020': 'Bank Operating Account',
} as const;

const billSchema = z.object({
  billNumber: z.string().min(3).max(60),
  supplierInvoiceNumber: z.string().max(80).optional().default(''),
  supplierName: z.string().min(2).max(180),
  supplierPhone: z.string().max(40).optional().default(''),
  vendorId: z.coerce.number().int().positive().nullable().optional(),
  billDate: z.string().date(),
  dueDate: z.string().date().or(z.literal('')).optional().default(''),
  description: z.string().min(3).max(500),
  jobId: z.coerce.number().int().positive().nullable().optional(),
  expenseAccountCode: z.enum(['5010', '5020', '5030', '5040']),
  netAmountBdt: z.coerce.number().positive(),
  vatAmountBdt: z.coerce.number().min(0).default(0),
});

const paymentSchema = z.object({
  amountBdt: z.coerce.number().positive(),
  paymentDate: z.string().date(),
  paymentAccountCode: z.enum(['1010', '1020']),
  referenceNo: z.string().max(80).optional().default(''),
});

router.get('/', requirePermission('billing:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const bills = await db.select().from(supplierBills)
      .where(eq(supplierBills.tenantId, tenantId))
      .orderBy(desc(supplierBills.billDate), desc(supplierBills.id));
    const billIds = bills.map((bill) => bill.id);
    const payments = billIds.length
      ? await db.select().from(supplierBillPayments).where(and(
          eq(supplierBillPayments.tenantId, tenantId),
          inArray(supplierBillPayments.billId, billIds),
        )).orderBy(desc(supplierBillPayments.paymentDate), desc(supplierBillPayments.id))
      : [];
    const paymentMap = new Map<number, typeof payments>();
    payments.forEach((payment) => paymentMap.set(payment.billId, [...(paymentMap.get(payment.billId) || []), payment]));
    return res.json({ bills: bills.map((bill) => ({
      ...bill,
      dueAmountBdt: round2(Number(bill.totalAmountBdt) - Number(bill.paidAmountBdt)).toFixed(2),
      payments: paymentMap.get(bill.id) || [],
    })) });
  } catch (error) {
    console.error('List supplier bills failed:', error);
    return res.status(500).json({ error: 'Unable to load supplier bills.' });
  }
});

router.post('/', requirePermission('billing:create'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const parsed = billSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid supplier bill.' });
    const data = parsed.data;
    let vendorProfile: { id: number; companyName: string; phone: string } | undefined;
    if (data.vendorId) {
      const [vendor] = await db.select({ id: vendors.id, companyName: vendors.companyName, phone: vendors.phone }).from(vendors)
        .where(and(eq(vendors.id, data.vendorId), eq(vendors.tenantId, tenantId), eq(vendors.status, 'active'))).limit(1);
      if (!vendor) return res.status(400).json({ error: 'Selected vendor is inactive or does not belong to your company.' });
      vendorProfile = vendor;
    }
    const supplierName = vendorProfile?.companyName || data.supplierName.trim();
    const supplierPhone = vendorProfile?.phone || data.supplierPhone.trim();
    if (data.jobId) {
      const [job] = await db.select({ id: jobs.id }).from(jobs)
        .where(and(eq(jobs.id, data.jobId), eq(jobs.tenantId, tenantId))).limit(1);
      if (!job) return res.status(400).json({ error: 'Selected job does not belong to this company.' });
    }
    const expenseAccountName = EXPENSE_ACCOUNTS[data.expenseAccountCode];
    const net = round2(data.netAmountBdt);
    const vat = round2(data.vatAmountBdt);
    const total = round2(net + vat);
    const voucherNumber = `PB-${Date.now()}-${Math.floor(Math.random() * 100000)}`;

    const created = await db.transaction(async (tx) => {
      const [voucher] = await insertAndFetch(tx, journalVouchers, {
        tenantId, voucherNumber, voucherType: 'Journal', voucherDate: data.billDate,
        referenceNo: data.billNumber.trim().toUpperCase(),
        narration: `Supplier bill ${data.billNumber.trim().toUpperCase()} Â· ${supplierName}`,
        totalDebitBdt: total.toFixed(2), totalCreditBdt: total.toFixed(2), status: 'Posted', createdBy: req.authUser!.id,
      });
      const lines = [
        { tenantId, voucherId: voucher.id, accountCode: data.expenseAccountCode, accountName: expenseAccountName, debitBdt: net.toFixed(2), creditBdt: '0.00', lineMemo: data.description.trim() },
        ...(vat > 0 ? [{ tenantId, voucherId: voucher.id, accountCode: '2110', accountName: 'Input VAT Recoverable', debitBdt: vat.toFixed(2), creditBdt: '0.00', lineMemo: 'Supplier bill VAT' }] : []),
        { tenantId, voucherId: voucher.id, accountCode: '2010', accountName: 'Accounts Payable - Suppliers & Vendors', debitBdt: '0.00', creditBdt: total.toFixed(2), lineMemo: supplierName },
      ];
      await tx.insert(journalEntries).values(lines);
      if (data.jobId) {
        await tx.update(jobs).set({
          directCostsBdt: sql`${jobs.directCostsBdt} + ${net.toFixed(2)}`,
          updatedBy: req.authUser!.id,
          updatedAt: new Date(),
        }).where(and(eq(jobs.id, data.jobId), eq(jobs.tenantId, tenantId)));
      }
      const [bill] = await insertAndFetch(tx, supplierBills, {
        tenantId, billNumber: data.billNumber.trim().toUpperCase(),
        supplierInvoiceNumber: data.supplierInvoiceNumber.trim(), supplierName,
        supplierPhone, vendorId: vendorProfile?.id ?? null, billDate: data.billDate, dueDate: data.dueDate,
        description: data.description.trim(), jobId: data.jobId ?? null,
        expenseAccountCode: data.expenseAccountCode, expenseAccountName,
        netAmountBdt: net.toFixed(2), vatAmountBdt: vat.toFixed(2), totalAmountBdt: total.toFixed(2),
        paidAmountBdt: '0.00', status: 'Unpaid', voucherId: voucher.id, createdBy: req.authUser!.id,
      });
      return bill;
    });

    await writeAuditLog({
      tenantId, userId: req.authUser!.id, userEmail: req.authUser!.email,
      action: 'POST_SUPPLIER_BILL', module: 'billing', resourceType: 'supplier_bill', resourceId: created.id,
      ipAddress: req.ip || '', details: { billNumber: created.billNumber, totalAmountBdt: created.totalAmountBdt, voucherNumber, vendorId: vendorProfile?.id ?? null },
    });
    return res.status(201).json({ bill: created });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) return res.status(409).json({ error: 'Bill number already exists for this company.' });
    console.error('Post supplier bill failed:', error);
    return res.status(500).json({ error: 'Unable to process supplier bill.' });
  }
});

router.post('/:id/payment', requirePermission('billing:edit'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const id = Number(req.params.id);
    const parsed = paymentSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      return res.status(400).json({ error: parsed.success ? 'Invalid bill ID.' : parsed.error.issues[0]?.message });
    }
    const amount = round2(parsed.data.amountBdt);
    const paymentAccountCode = parsed.data.paymentAccountCode;
    const paymentAccountName = PAYMENT_ACCOUNTS[paymentAccountCode];
    const voucherNumber = `BP-${id}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const result = await db.transaction(async (tx) => {
      const [bill] = await tx.select().from(supplierBills)
        .where(and(eq(supplierBills.id, id), eq(supplierBills.tenantId, tenantId))).for('update').limit(1);
      if (!bill) throw Object.assign(new Error('Supplier bill not found.'), { status: 404 });
      const due = round2(Number(bill.totalAmountBdt) - Number(bill.paidAmountBdt));
      if (amount > due) throw Object.assign(new Error('Payment exceeds the outstanding bill balance.'), { status: 400 });
      const [voucher] = await insertAndFetch(tx, journalVouchers, {
        tenantId, voucherNumber, voucherType: 'Payment', voucherDate: parsed.data.paymentDate,
        referenceNo: parsed.data.referenceNo.trim() || bill.billNumber,
        narration: `Payment to ${bill.supplierName} for bill ${bill.billNumber}`,
        totalDebitBdt: amount.toFixed(2), totalCreditBdt: amount.toFixed(2), status: 'Posted', createdBy: req.authUser!.id,
      });
      await tx.insert(journalEntries).values([
        { tenantId, voucherId: voucher.id, accountCode: '2010', accountName: 'Accounts Payable - Suppliers & Vendors', debitBdt: amount.toFixed(2), creditBdt: '0.00', lineMemo: bill.supplierName },
        { tenantId, voucherId: voucher.id, accountCode: paymentAccountCode, accountName: paymentAccountName, debitBdt: '0.00', creditBdt: amount.toFixed(2), lineMemo: parsed.data.referenceNo.trim() },
      ]);
      const newPaid = round2(Number(bill.paidAmountBdt) + amount);
      const [nextBill] = await updateAndFetch(tx, supplierBills, and(eq(supplierBills.id, id), eq(supplierBills.tenantId, tenantId)), {
        paidAmountBdt: newPaid.toFixed(2), status: newPaid >= Number(bill.totalAmountBdt) ? 'Paid' : 'Partially Paid', updatedAt: new Date(),
      });
      await tx.insert(supplierBillPayments).values({
        tenantId, billId: id, voucherId: voucher.id, paymentDate: parsed.data.paymentDate,
        amountBdt: amount.toFixed(2), paymentAccountCode, paymentAccountName,
        referenceNo: parsed.data.referenceNo.trim(), createdBy: req.authUser!.id,
      });
      return { bill: nextBill, supplierName: bill.supplierName };
    });
    await writeAuditLog({
      tenantId, userId: req.authUser!.id, userEmail: req.authUser!.email,
      action: 'PAY_SUPPLIER_BILL', module: 'billing', resourceType: 'supplier_bill', resourceId: result.bill.id,
      ipAddress: req.ip || '', details: { amountBdt: amount, voucherNumber },
    });
    return res.json({ bill: result.bill });
  } catch (error) {
    console.error('Supplier bill payment failed:', error);
    const status = (error as { status?: number }).status;
    if (status) return res.status(status).json({ error: error instanceof Error ? error.message : 'Unable to record payment.' });
    return res.status(500).json({ error: 'Unable to record supplier bill payment.' });
  }
});

export default router;

