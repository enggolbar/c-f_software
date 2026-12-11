import { Router } from 'express';
import { and, asc, desc, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import { z } from 'zod';
import { db, clients, journalEntries, journalVouchers, workflowRecords, insertAndFetch, updateAndFetch, isUniqueViolation } from '../../database/index.ts';
import { AuthRequest, requireAuth, resolveTenant, requirePermission } from '../../middleware/index.ts';
import { writeAuditLog } from '../../utils/index.ts';
import { validateDoubleEntryVoucher } from '../../services/workflow-and-finance.ts';
import { round2 } from '../../../../src/server/services/erp-logic.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

const CHART_OF_ACCOUNTS: Record<string, string> = {
  '1010': 'Cash in Hand',
  '1020': 'Bank Operating Account',
  '1110': 'Accounts Receivable - Clients',
  '1120': 'Recoverable Customs & Port Disbursements',
  '1130': 'Employee Advances Receivable',
  '2010': 'Accounts Payable - Suppliers & Vendors',
  '2020': 'Client Advance Deposits Liability',
  '2100': 'VAT Output Payable',
  '2110': 'Input VAT Recoverable',
  '4010': 'C&F Agency Commission Revenue',
  '5010': 'Direct Job & Documentation Expense',
  '5020': 'Staff Salary & Allowance Expense',
  '5030': 'Office & Administration Expense',
  '5040': 'Transport & Delivery Expense',
};

const voucherSchema = z.object({
  voucherNumber: z.string().min(3).max(60),
  voucherType: z.enum(['Journal', 'Payment', 'Receipt', 'Contra']).default('Journal'),
  voucherDate: z.string().min(4).max(30),
  referenceNo: z.string().max(80).optional().default(''),
  narration: z.string().min(3).max(400),
  lines: z
    .array(
      z.object({
        accountCode: z.enum(['1010', '1020', '1110', '1120', '1130', '2010', '2020', '2100', '2110', '4010', '5010', '5020', '5030', '5040']),
        accountName: z.string().min(2).max(160),
        debitBdt: z.coerce.number().min(0).default(0),
        creditBdt: z.coerce.number().min(0).default(0),
        lineMemo: z.string().max(240).optional().default(''),
      })
    )
    .min(2),
});

const payrollPaymentSchema = z.object({ paymentAccountCode: z.enum(['1010', '1020']).default('1020'), paidDate: z.string().date().optional() });
const advanceSchema = z.object({ paymentAccountCode: z.enum(['1010', '1020']).default('1020'), transactionDate: z.string().date().optional(), amountBdt: z.coerce.number().positive().optional() });
const clientAdvanceReceiptSchema = z.object({ clientId: z.coerce.number().int().positive(), amountBdt: z.coerce.number().positive().max(1_000_000_000), paymentAccountCode: z.enum(['1010', '1020']).default('1020'), transactionDate: z.string().date().optional(), referenceNo: z.string().trim().max(80).optional().default('') });

router.post('/client-advances', requirePermission('accounting:create'), async (req: AuthRequest, res) => {
  const parsed = clientAdvanceReceiptSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a valid client advance receipt.' });
  const tenantId = req.activeTenantId!;
  const data = parsed.data;
  const date = data.transactionDate || new Date().toISOString().slice(0, 10);
  const amount = round2(data.amountBdt);
  const cashAccountName = data.paymentAccountCode === '1010' ? 'Cash in Hand' : 'Bank Operating Account';
  try {
    const result = await db.transaction(async (tx) => {
      const [client] = await tx.select({ id: clients.id, clientCode: clients.clientCode, companyName: clients.companyName, advanceBalanceBdt: clients.advanceBalanceBdt })
        .from(clients).where(and(eq(clients.id, data.clientId), eq(clients.tenantId, tenantId), isNull(clients.deletedAt))).for('update').limit(1);
      if (!client) throw Object.assign(new Error('Client not found in your company.'), { status: 404 });
      const voucherNumber = `ADV-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
      const referenceNo = data.referenceNo || `${client.clientCode} advance`;
      const [voucher] = await insertAndFetch(tx, journalVouchers, {
        tenantId, voucherNumber, voucherType: 'Receipt', voucherDate: date, referenceNo,
        narration: `Client advance received from ${client.companyName}`,
        totalDebitBdt: amount.toFixed(2), totalCreditBdt: amount.toFixed(2), status: 'Posted', createdBy: req.authUser!.id,
      });
      await tx.insert(journalEntries).values([
        { tenantId, voucherId: voucher.id, accountCode: data.paymentAccountCode, accountName: cashAccountName, debitBdt: amount.toFixed(2), creditBdt: '0.00', lineMemo: referenceNo },
        { tenantId, voucherId: voucher.id, accountCode: '2020', accountName: 'Client Advance Deposits Liability', debitBdt: '0.00', creditBdt: amount.toFixed(2), lineMemo: `${client.clientCode} · ${client.companyName}` },
      ]);
      const nextBalance = round2(Number(client.advanceBalanceBdt) + amount);
      await tx.update(clients).set({ advanceBalanceBdt: nextBalance.toFixed(2), updatedAt: new Date() }).where(and(eq(clients.id, client.id), eq(clients.tenantId, tenantId)));
      return { voucher, client: { id: client.id, clientCode: client.clientCode, companyName: client.companyName, advanceBalanceBdt: nextBalance } };
    });
    await writeAuditLog({ tenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'CLIENT_ADVANCE_RECEIVED', module: 'accounting', resourceType: 'client_advance', resourceId: result.client.id, ipAddress: req.ip || '', details: { voucherNumber: result.voucher.voucherNumber, amountBdt: amount, clientCode: result.client.clientCode } });
    return res.status(201).json(result);
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status) return res.status(status).json({ error: error instanceof Error ? error.message : 'Unable to record client advance.' });
    console.error('Record client advance failed:', error);
    return res.status(500).json({ error: 'Unable to record client advance.' });
  }
});

router.post('/employee-advances/:id/approve', requirePermission('jobs:edit'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id); if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Select a valid employee advance.' });
  const tenantId = req.activeTenantId!;
  try {
    const updated = await db.transaction(async (tx) => {
      const [record] = await tx.select().from(workflowRecords).where(and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, tenantId), eq(workflowRecords.moduleKey, 'Employee Advances'))).for('update').limit(1);
      if (!record) throw Object.assign(new Error('Employee advance not found in your company.'), { status: 404 });
      const data = record.data as Record<string, unknown>;
      if (data.status !== 'Requested' || Number(data.amountBdt) <= 0) throw Object.assign(new Error('Only a valid requested advance can be approved.'), { status: 409 });
      const [next] = await updateAndFetch(tx, workflowRecords, and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, tenantId)), { data: { ...data, status: 'Approved', approvedAt: new Date().toISOString() }, updatedAt: new Date() });
      return next;
    });
    await writeAuditLog({ tenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'EMPLOYEE_ADVANCE_APPROVED', module: 'hr', resourceType: 'employee_advance', resourceId: id, ipAddress: req.ip || '' });
    return res.json({ record: updated });
  } catch (error) { const status = (error as { status?: number }).status; if (status) return res.status(status).json({ error: error instanceof Error ? error.message : 'Unable to approve advance.' }); console.error('Approve employee advance failed:', error); return res.status(500).json({ error: 'Unable to approve employee advance.' }); }
});

router.post('/employee-advances/:id/disburse', requirePermission('accounting:create'), requirePermission('jobs:edit'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id); const parsed = advanceSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) return res.status(400).json({ error: 'Select a valid employee advance and payment account.' });
  const tenantId = req.activeTenantId!; const date = parsed.data.transactionDate || new Date().toISOString().slice(0, 10);
  try {
    const result = await db.transaction(async (tx) => {
      const [record] = await tx.select().from(workflowRecords).where(and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, tenantId), eq(workflowRecords.moduleKey, 'Employee Advances'))).for('update').limit(1);
      if (!record) throw Object.assign(new Error('Employee advance not found in your company.'), { status: 404 });
      const data = record.data as Record<string, unknown>;
      if (data.status !== 'Approved' || data.disbursementVoucherId) throw Object.assign(new Error('Only an approved, not-yet-disbursed advance can be paid.'), { status: 409 });
      const amount = round2(Number(data.amountBdt)); if (!Number.isFinite(amount) || amount <= 0) throw Object.assign(new Error('Advance amount must be greater than zero.'), { status: 400 });
      const employee = String(data.employeeCode || `EMP-${data.employeeRef || id}`).replace(/[^A-Za-z0-9-]/g, '').slice(0, 24);
      const accountCode = parsed.data.paymentAccountCode; const accountName = CHART_OF_ACCOUNTS[accountCode];
      const [voucher] = await insertAndFetch(tx, journalVouchers, { tenantId, voucherNumber: `EA-${id}-${employee}`, voucherType: 'Payment', voucherDate: date, referenceNo: `${employee}-${id}`, narration: `Employee advance disbursement · ${String(data.employeeName || 'Employee')}`, totalDebitBdt: amount.toFixed(2), totalCreditBdt: amount.toFixed(2), status: 'Posted', createdBy: req.authUser!.id });
      await tx.insert(journalEntries).values([{ tenantId, voucherId: voucher.id, accountCode: '1130', accountName: CHART_OF_ACCOUNTS['1130'], debitBdt: amount.toFixed(2), creditBdt: '0.00', lineMemo: `${employee} advance #${id}` }, { tenantId, voucherId: voucher.id, accountCode, accountName, debitBdt: '0.00', creditBdt: amount.toFixed(2), lineMemo: `${employee} advance #${id}` }]);
      const [updated] = await updateAndFetch(tx, workflowRecords, and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, tenantId)), { data: { ...data, status: 'Disbursed', disbursedBdt: amount.toFixed(2), recoveredBdt: '0.00', outstandingBdt: amount.toFixed(2), disbursementDate: date, paymentAccountCode: accountCode, disbursementVoucherId: voucher.id, disbursementVoucherNumber: voucher.voucherNumber }, updatedAt: new Date() });
      return { voucher, record: updated };
    });
    await writeAuditLog({ tenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'EMPLOYEE_ADVANCE_DISBURSED', module: 'accounting', resourceType: 'employee_advance', resourceId: id, ipAddress: req.ip || '', details: { voucherNumber: result.voucher.voucherNumber, amountBdt: result.voucher.totalDebitBdt } });
    return res.status(201).json(result);
  } catch (error) {
    const status = (error as { status?: number }).status; if (status) return res.status(status).json({ error: error instanceof Error ? error.message : 'Unable to disburse employee advance.' });
    if (isUniqueViolation(error)) return res.status(409).json({ error: 'A disbursement voucher already exists for this employee advance.' });
    console.error('Disburse employee advance failed:', error); return res.status(500).json({ error: 'Unable to disburse employee advance.' });
  }
});

router.post('/employee-advances/:id/recover', requirePermission('accounting:create'), requirePermission('jobs:edit'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id); const parsed = advanceSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id <= 0 || !parsed.success || !parsed.data.amountBdt) return res.status(400).json({ error: 'Enter a valid recovery amount and account.' });
  const tenantId = req.activeTenantId!; const date = parsed.data.transactionDate || new Date().toISOString().slice(0, 10);
  try {
    const result = await db.transaction(async (tx) => {
      const [record] = await tx.select().from(workflowRecords).where(and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, tenantId), eq(workflowRecords.moduleKey, 'Employee Advances'))).for('update').limit(1);
      if (!record) throw Object.assign(new Error('Employee advance not found in your company.'), { status: 404 });
      const data = record.data as Record<string, unknown>; const outstanding = round2(Number(data.outstandingBdt || 0)); const amount = round2(parsed.data.amountBdt!);
      if (!['Disbursed', 'Partially Recovered'].includes(String(data.status))) throw Object.assign(new Error('Only a disbursed advance can receive recovery.'), { status: 409 });
      if (amount <= 0 || amount > outstanding) throw Object.assign(new Error('Recovery must be positive and cannot exceed the outstanding advance.'), { status: 400 });
      const employee = String(data.employeeCode || `EMP-${data.employeeRef || id}`).replace(/[^A-Za-z0-9-]/g, '').slice(0, 24);
      const accountCode = parsed.data.paymentAccountCode; const accountName = CHART_OF_ACCOUNTS[accountCode];
      const [voucher] = await insertAndFetch(tx, journalVouchers, { tenantId, voucherNumber: `ER-${id}-${Date.now()}`, voucherType: 'Receipt', voucherDate: date, referenceNo: `${employee}-${id}`, narration: `Employee advance recovery · ${String(data.employeeName || 'Employee')}`, totalDebitBdt: amount.toFixed(2), totalCreditBdt: amount.toFixed(2), status: 'Posted', createdBy: req.authUser!.id });
      await tx.insert(journalEntries).values([{ tenantId, voucherId: voucher.id, accountCode, accountName, debitBdt: amount.toFixed(2), creditBdt: '0.00', lineMemo: `${employee} advance #${id}` }, { tenantId, voucherId: voucher.id, accountCode: '1130', accountName: CHART_OF_ACCOUNTS['1130'], debitBdt: '0.00', creditBdt: amount.toFixed(2), lineMemo: `${employee} advance #${id}` }]);
      const recovered = round2(Number(data.recoveredBdt || 0) + amount); const nextOutstanding = round2(outstanding - amount);
      const [updated] = await updateAndFetch(tx, workflowRecords, and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, tenantId)), { data: { ...data, status: nextOutstanding === 0 ? 'Recovered' : 'Partially Recovered', recoveredBdt: recovered.toFixed(2), outstandingBdt: nextOutstanding.toFixed(2), lastRecoveryDate: date, lastRecoveryVoucherId: voucher.id, lastRecoveryVoucherNumber: voucher.voucherNumber }, updatedAt: new Date() });
      return { voucher, record: updated };
    });
    await writeAuditLog({ tenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'EMPLOYEE_ADVANCE_RECOVERED', module: 'accounting', resourceType: 'employee_advance', resourceId: id, ipAddress: req.ip || '', details: { voucherNumber: result.voucher.voucherNumber, amountBdt: result.voucher.totalDebitBdt } });
    return res.status(201).json(result);
  } catch (error) {
    const status = (error as { status?: number }).status; if (status) return res.status(status).json({ error: error instanceof Error ? error.message : 'Unable to record advance recovery.' });
    console.error('Recover employee advance failed:', error); return res.status(500).json({ error: 'Unable to record advance recovery.' });
  }
});

router.post('/payroll/:id/pay', requirePermission('accounting:create'), requirePermission('jobs:edit'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = payrollPaymentSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) return res.status(400).json({ error: 'Select a valid payroll record and payment account.' });
  const tenantId = req.activeTenantId!;
  const paidDate = parsed.data.paidDate || new Date().toISOString().slice(0, 10);
  try {
    const result = await db.transaction(async (tx) => {
      const [record] = await tx.select().from(workflowRecords).where(and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, tenantId), eq(workflowRecords.moduleKey, 'Salary & Payroll'))).for('update').limit(1);
      if (!record) throw Object.assign(new Error('Payroll record not found in your company.'), { status: 404 });
      const data = record.data as Record<string, unknown>;
      if (data.paymentStatus !== 'Approved') throw Object.assign(new Error('Only approved and unpaid payroll can be posted.'), { status: 409 });
      if (data.payrollVoucherId) throw Object.assign(new Error('A payment voucher is already linked to this payroll.'), { status: 409 });
      const amount = round2(Number(data.netBdt));
      if (!Number.isFinite(amount) || amount <= 0) throw Object.assign(new Error('Payroll net amount must be greater than zero.'), { status: 400 });
      if (!/^\d{4}-\d{2}$/.test(String(data.period || ''))) throw Object.assign(new Error('Payroll period must use YYYY-MM format.'), { status: 400 });
      const employeeCode = String(data.employeeCode || `EMP-${data.employeeRef || id}`).replace(/[^A-Za-z0-9-]/g, '').slice(0, 24);
      const voucherNumber = `PAY-${String(data.period).replace('-', '')}-${employeeCode}`;
      const accountCode = parsed.data.paymentAccountCode;
      const accountName = CHART_OF_ACCOUNTS[accountCode];
      const [voucher] = await insertAndFetch(tx, journalVouchers, { tenantId, voucherNumber, voucherType: 'Payment', voucherDate: paidDate, referenceNo: `${employeeCode}-${data.period}`, narration: `Payroll payment · ${String(data.employeeName || 'Employee')} · ${String(data.period)}`, totalDebitBdt: amount.toFixed(2), totalCreditBdt: amount.toFixed(2), status: 'Posted', createdBy: req.authUser!.id });
      await tx.insert(journalEntries).values([
        { tenantId, voucherId: voucher.id, accountCode: '5020', accountName: CHART_OF_ACCOUNTS['5020'], debitBdt: amount.toFixed(2), creditBdt: '0.00', lineMemo: `${employeeCode} · ${data.period}` },
        { tenantId, voucherId: voucher.id, accountCode, accountName, debitBdt: '0.00', creditBdt: amount.toFixed(2), lineMemo: `${employeeCode} · ${data.period}` },
      ]);
      const nextData = { ...data, paymentStatus: 'Paid', paidDate, paymentAccountCode: accountCode, payrollVoucherId: voucher.id, payrollVoucherNumber: voucher.voucherNumber };
      const [updated] = await updateAndFetch(tx, workflowRecords, and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, tenantId)), { data: nextData, updatedAt: new Date() });
      return { voucher, record: updated };
    });
    await writeAuditLog({ tenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'PAYROLL_PAID', module: 'accounting', resourceType: 'payroll', resourceId: id, ipAddress: req.ip || '', details: { voucherNumber: result.voucher.voucherNumber, amountBdt: result.voucher.totalDebitBdt } });
    return res.status(201).json(result);
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status) return res.status(status).json({ error: error instanceof Error ? error.message : 'Unable to post payroll payment.' });
    if (isUniqueViolation(error)) return res.status(409).json({ error: 'A payroll voucher already exists for this employee and month.' });
    console.error('Post payroll payment failed:', error);
    return res.status(500).json({ error: 'Unable to post payroll payment.' });
  }
});

router.get('/ledger', requirePermission('accounting:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const accountCode = z.string().min(2).max(30).safeParse(req.query.accountCode);
    const fromDate = z.string().date().optional().safeParse(req.query.fromDate);
    const toDate = z.string().date().optional().safeParse(req.query.toDate);
    if (!accountCode.success || !fromDate.success || !toDate.success) {
      return res.status(400).json({ error: 'Select an account and valid date range.' });
    }
    if (fromDate.data && toDate.data && fromDate.data > toDate.data) {
      return res.status(400).json({ error: 'Start date must be before end date.' });
    }

    const dateConditions = [
      eq(journalEntries.tenantId, tenantId),
      eq(journalEntries.accountCode, accountCode.data),
      eq(journalVouchers.tenantId, tenantId),
      eq(journalVouchers.status, 'Posted'),
      ...(toDate.data ? [lte(journalVouchers.voucherDate, toDate.data)] : []),
    ];
    const entries = await db.select({
      id: journalEntries.id,
      voucherId: journalVouchers.id,
      voucherNumber: journalVouchers.voucherNumber,
      voucherDate: journalVouchers.voucherDate,
      voucherType: journalVouchers.voucherType,
      referenceNo: journalVouchers.referenceNo,
      narration: journalVouchers.narration,
      accountCode: journalEntries.accountCode,
      accountName: journalEntries.accountName,
      debitBdt: journalEntries.debitBdt,
      creditBdt: journalEntries.creditBdt,
      lineMemo: journalEntries.lineMemo,
    }).from(journalEntries)
      .innerJoin(journalVouchers, eq(journalEntries.voucherId, journalVouchers.id))
      .where(and(...dateConditions))
      .orderBy(asc(journalVouchers.voucherDate), asc(journalVouchers.id), asc(journalEntries.id));

    const openingBalanceBdt = round2(entries
      .filter((entry) => !!fromDate.data && entry.voucherDate < fromDate.data)
      .reduce((balance, entry) => balance + Number(entry.debitBdt) - Number(entry.creditBdt), 0));
    let running = openingBalanceBdt;
    const rows = entries.filter((entry) => !fromDate.data || entry.voucherDate >= fromDate.data).map((entry) => {
      running = round2(running + Number(entry.debitBdt) - Number(entry.creditBdt));
      return { ...entry, runningBalanceBdt: running };
    });
    return res.json({
      accountCode: accountCode.data,
      accountName: rows[0]?.accountName || entries[0]?.accountName || '',
      fromDate: fromDate.data || '',
      toDate: toDate.data || '',
      openingBalanceBdt,
      debitBdt: round2(rows.reduce((sum, row) => sum + Number(row.debitBdt), 0)),
      creditBdt: round2(rows.reduce((sum, row) => sum + Number(row.creditBdt), 0)),
      closingBalanceBdt: running,
      entries: rows,
    });
  } catch (error) {
    console.error('Load account ledger failed:', error);
    return res.status(500).json({ error: 'Unable to load account ledger.' });
  }
});

// List double-entry vouchers + live Trial Balance computed from posted entries
router.get('/vouchers', requirePermission('accounting:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const vouchers = await db
      .select()
      .from(journalVouchers)
      .where(eq(journalVouchers.tenantId, tenantId))
      .orderBy(desc(journalVouchers.voucherDate), desc(journalVouchers.id));

    const voucherIds = vouchers.map((v) => v.id);
    const entries =
      voucherIds.length > 0
        ? await db
            .select()
            .from(journalEntries)
            .where(inArray(journalEntries.voucherId, voucherIds))
        : [];

    const entriesByVoucher = new Map<number, typeof entries>();
    const trialMap = new Map<string, { accountCode: string; accountName: string; debitBdt: number; creditBdt: number }>();

    const postedVoucherIds = new Set(vouchers.filter((v) => v.status === 'Posted').map((v) => v.id));

    for (const e of entries) {
      const list = entriesByVoucher.get(e.voucherId) || [];
      list.push(e);
      entriesByVoucher.set(e.voucherId, list);

      if (postedVoucherIds.has(e.voucherId)) {
        const key = `${e.accountCode}::${e.accountName}`;
        const existing = trialMap.get(key) || {
          accountCode: e.accountCode,
          accountName: e.accountName,
          debitBdt: 0,
          creditBdt: 0,
        };
        existing.debitBdt = round2(existing.debitBdt + Number(e.debitBdt));
        existing.creditBdt = round2(existing.creditBdt + Number(e.creditBdt));
        trialMap.set(key, existing);
      }
    }

    const trialBalance = Array.from(trialMap.values()).sort((a, b) =>
      a.accountCode.localeCompare(b.accountCode)
    );
    const totalTrialDebit = round2(trialBalance.reduce((s, r) => s + r.debitBdt, 0));
    const totalTrialCredit = round2(trialBalance.reduce((s, r) => s + r.creditBdt, 0));

    return res.json({
      vouchers: vouchers.map((v) => ({
        ...v,
        lines: entriesByVoucher.get(v.id) || [],
      })),
      trialBalance,
      totals: {
        debitBdt: totalTrialDebit,
        creditBdt: totalTrialCredit,
        balanced: totalTrialDebit === totalTrialCredit,
      },
    });
  } catch (error) {
    console.error('Fetch accounting vouchers failed:', error);
    return res.status(500).json({ error: 'Unable to load accounting ledger.' });
  }
});

// Post a balanced Double-Entry Journal Voucher inside an ACID transaction
router.post('/vouchers', requirePermission('accounting:create'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const parsed = voucherSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid voucher lines.' });
    }

    const validation = validateDoubleEntryVoucher(parsed.data.lines);
    if (!validation.balanced) {
      return res.status(400).json({ error: validation.error });
    }

    const d = parsed.data;
    const created = await db.transaction(async (tx) => {
      const [voucher] = await insertAndFetch(tx, journalVouchers, {
          tenantId,
          voucherNumber: d.voucherNumber.trim().toUpperCase(),
          voucherType: d.voucherType,
          voucherDate: d.voucherDate.trim(),
          referenceNo: d.referenceNo.trim(),
          narration: d.narration.trim(),
          totalDebitBdt: validation.totalDebitBdt.toFixed(2),
          totalCreditBdt: validation.totalCreditBdt.toFixed(2),
          status: 'Posted',
          createdBy: req.authUser!.id,
        });

      await tx.insert(journalEntries).values(
        d.lines.map((line) => ({
          tenantId,
          voucherId: voucher.id,
          accountCode: line.accountCode.trim(),
          accountName: CHART_OF_ACCOUNTS[line.accountCode],
          debitBdt: round2(line.debitBdt).toFixed(2),
          creditBdt: round2(line.creditBdt).toFixed(2),
          lineMemo: line.lineMemo.trim(),
        }))
      );

      return voucher;
    });

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'POST_VOUCHER',
      module: 'accounting',
      resourceType: 'journal_voucher',
      resourceId: created.id,
      ipAddress: req.ip || '',
      details: {
        voucherNumber: created.voucherNumber,
        voucherType: created.voucherType,
        amountBdt: created.totalDebitBdt,
      },
    });

    return res.status(201).json({ voucher: created });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({ error: 'Voucher number already exists in your company.' });
    }
    console.error('Post voucher failed:', error);
    return res.status(500).json({ error: 'Unable to post journal voucher.' });
  }
});

export default router;
