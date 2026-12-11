import { Router } from 'express';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, invoices, clients, jobs, journalVouchers, journalEntries, clientInvoicePayments, invoiceAdjustments, insertAndFetch, updateAndFetch, isUniqueViolation } from '../../database/index.ts';
import { AuthRequest, requireAuth, resolveTenant, requirePermission } from '../../middleware/index.ts';
import { writeAuditLog } from '../../utils/index.ts';
import { round2 } from '../../../../src/server/services/erp-logic.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

const invoiceSchema = z.object({
  invoiceNumber: z.string().min(3).max(60),
  invoiceType: z
    .enum(['Service Invoice', 'Expense Reimbursement', 'Proforma Invoice'])
    .default('Service Invoice'),
  clientId: z.coerce.number().int().positive(),
  jobId: z.coerce.number().int().positive().nullable().optional(),
  invoiceDate: z.string().min(4).max(30),
  dueDate: z.string().max(30).optional().default(''),
  serviceAmountBdt: z.coerce.number().min(0).default(0),
  recoverableAmountBdt: z.coerce.number().min(0).default(0),
  vatAmountBdt: z.coerce.number().min(0).default(0),
  notes: z.string().max(1000).optional().default(''),
});

const paymentSchema = z.object({
  amountBdt: z.coerce.number().positive(),
  paymentDate: z.string().date().optional(),
  paymentAccountCode: z.enum(['1010', '1020']).optional().default('1020'),
  referenceNo: z.string().max(80).optional().default(''),
});
const adjustmentSchema = z.object({ noteNumber: z.string().trim().min(3).max(80), noteType: z.enum(['Credit Note', 'Debit Note']), noteDate: z.string().date(), amountBdt: z.coerce.number().positive(), reason: z.string().trim().min(3).max(500) });

router.get('/', requirePermission('billing:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const rows = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        invoiceType: invoices.invoiceType,
        clientId: invoices.clientId,
        clientName: clients.companyName,
        jobId: invoices.jobId,
        jobNumber: jobs.jobNumber,
        invoiceDate: invoices.invoiceDate,
        dueDate: invoices.dueDate,
        serviceAmountBdt: invoices.serviceAmountBdt,
        recoverableAmountBdt: invoices.recoverableAmountBdt,
        vatAmountBdt: invoices.vatAmountBdt,
        totalAmountBdt: invoices.totalAmountBdt,
        paidAmountBdt: invoices.paidAmountBdt,
        status: invoices.status,
        notes: invoices.notes,
        createdAt: invoices.createdAt,
      })
      .from(invoices)
      .innerJoin(clients, eq(invoices.clientId, clients.id))
      .leftJoin(jobs, eq(invoices.jobId, jobs.id))
      .where(eq(invoices.tenantId, tenantId))
      .orderBy(desc(invoices.createdAt));

    const adjustments = await db.select({ invoiceId: invoiceAdjustments.invoiceId, noteType: invoiceAdjustments.noteType, amountBdt: invoiceAdjustments.amountBdt }).from(invoiceAdjustments).where(eq(invoiceAdjustments.tenantId, tenantId));
    const sums = new Map<number, { credit: number; debit: number }>();
    adjustments.forEach((row) => { const values = sums.get(row.invoiceId) || { credit: 0, debit: 0 }; if (row.noteType === 'Credit Note') values.credit += Number(row.amountBdt); else values.debit += Number(row.amountBdt); sums.set(row.invoiceId, values); });
    return res.json({
      invoices: rows.map((inv) => {
        const adjustment = sums.get(inv.id) || { credit: 0, debit: 0 };
        const adjustedTotal = round2(Number(inv.totalAmountBdt) - adjustment.credit + adjustment.debit);
        return ({
        ...inv,
        creditNoteTotalBdt: adjustment.credit.toFixed(2), debitNoteTotalBdt: adjustment.debit.toFixed(2), adjustedTotalBdt: adjustedTotal.toFixed(2),
        dueAmountBdt: inv.invoiceType === 'Proforma Invoice' ? '0.00' : round2(adjustedTotal - Number(inv.paidAmountBdt)).toFixed(2),
      }); }),
    });
  } catch (error) {
    console.error('List invoices failed:', error);
    return res.status(500).json({ error: 'Unable to load client invoices.' });
  }
});

router.get('/adjustments', requirePermission('billing:view'), async (req: AuthRequest, res) => {
  try {
    const rows = await db.select({ id: invoiceAdjustments.id, invoiceId: invoiceAdjustments.invoiceId, invoiceNumber: invoices.invoiceNumber, clientName: clients.companyName, noteNumber: invoiceAdjustments.noteNumber, noteType: invoiceAdjustments.noteType, noteDate: invoiceAdjustments.noteDate, amountBdt: invoiceAdjustments.amountBdt, reason: invoiceAdjustments.reason, voucherId: invoiceAdjustments.voucherId, createdAt: invoiceAdjustments.createdAt }).from(invoiceAdjustments).innerJoin(invoices, eq(invoiceAdjustments.invoiceId, invoices.id)).innerJoin(clients, eq(invoices.clientId, clients.id)).where(and(eq(invoiceAdjustments.tenantId, req.activeTenantId!), eq(invoices.tenantId, req.activeTenantId!))).orderBy(desc(invoiceAdjustments.createdAt));
    return res.json({ adjustments: rows });
  } catch (error) { console.error('List invoice adjustments failed:', error); return res.status(500).json({ error: 'Unable to load credit/debit notes.' }); }
});

router.post('/:id/adjustments', requirePermission('billing:edit'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = adjustmentSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) return res.status(400).json({ error: parsed.success ? 'Invalid invoice ID.' : parsed.error.issues[0]?.message || 'Invalid adjustment.' });
  const tenantId = req.activeTenantId!;
  const d = parsed.data;
  try {
    const result = await db.transaction(async (tx) => {
      const [invoice] = await tx.select().from(invoices).where(and(eq(invoices.id, id), eq(invoices.tenantId, tenantId))).for('update').limit(1);
      if (!invoice) throw Object.assign(new Error('Invoice not found in your company.'), { status: 404 });
      if (invoice.invoiceType === 'Proforma Invoice' || invoice.status === 'Cancelled') throw Object.assign(new Error('Credit/debit notes require an active issued invoice.'), { status: 400 });
      const prior = await tx.select({ noteType: invoiceAdjustments.noteType, amountBdt: invoiceAdjustments.amountBdt }).from(invoiceAdjustments).where(and(eq(invoiceAdjustments.tenantId, tenantId), eq(invoiceAdjustments.invoiceId, id)));
      const creditTotal = prior.filter((row) => row.noteType === 'Credit Note').reduce((sum, row) => sum + Number(row.amountBdt), 0);
      const debitTotal = prior.filter((row) => row.noteType === 'Debit Note').reduce((sum, row) => sum + Number(row.amountBdt), 0);
      const openDue = round2(Number(invoice.totalAmountBdt) - Number(invoice.paidAmountBdt) - creditTotal + debitTotal);
      if (d.noteType === 'Credit Note' && d.amountBdt > openDue) throw Object.assign(new Error('Credit note cannot exceed the invoice outstanding balance.'), { status: 400 });
      if (d.noteType === 'Credit Note' && d.amountBdt > Number(invoice.serviceAmountBdt) - creditTotal) throw Object.assign(new Error('This workflow allows service-fee credit notes only; the note cannot exceed remaining service charges.'), { status: 400 });
      const amount = round2(d.amountBdt);
      const [voucher] = await insertAndFetch(tx, journalVouchers, { tenantId, voucherNumber: `${d.noteType === 'Credit Note' ? 'CN' : 'DN'}-${Date.now()}-${Math.floor(Math.random() * 100000)}`, voucherType: 'Journal', voucherDate: d.noteDate, referenceNo: d.noteNumber.trim().toUpperCase(), narration: `${d.noteType} against ${invoice.invoiceNumber}: ${d.reason.trim()}`, totalDebitBdt: amount.toFixed(2), totalCreditBdt: amount.toFixed(2), status: 'Posted', createdBy: req.authUser!.id });
      const lines = d.noteType === 'Credit Note'
        ? [{ tenantId, voucherId: voucher.id, accountCode: '4010', accountName: 'C&F Agency Commission Revenue', debitBdt: amount.toFixed(2), creditBdt: '0.00', lineMemo: invoice.invoiceNumber }, { tenantId, voucherId: voucher.id, accountCode: '1110', accountName: 'Accounts Receivable - Clients', debitBdt: '0.00', creditBdt: amount.toFixed(2), lineMemo: invoice.invoiceNumber }]
        : [{ tenantId, voucherId: voucher.id, accountCode: '1110', accountName: 'Accounts Receivable - Clients', debitBdt: amount.toFixed(2), creditBdt: '0.00', lineMemo: invoice.invoiceNumber }, { tenantId, voucherId: voucher.id, accountCode: '4010', accountName: 'C&F Agency Commission Revenue', debitBdt: '0.00', creditBdt: amount.toFixed(2), lineMemo: invoice.invoiceNumber }];
      await tx.insert(journalEntries).values(lines);
      const [adjustment] = await insertAndFetch(tx, invoiceAdjustments, { tenantId, invoiceId: id, noteNumber: d.noteNumber.trim().toUpperCase(), noteType: d.noteType, noteDate: d.noteDate, amountBdt: amount.toFixed(2), reason: d.reason.trim(), voucherId: voucher.id, createdBy: req.authUser!.id });
      const newDue = round2(openDue + (d.noteType === 'Credit Note' ? -amount : amount));
      await tx.update(invoices).set({ status: newDue <= 0 ? 'Paid' : Number(invoice.paidAmountBdt) > 0 ? 'Partially Paid' : 'Issued', updatedAt: new Date() }).where(and(eq(invoices.id, id), eq(invoices.tenantId, tenantId)));
      await tx.update(clients).set({ outstandingBalanceBdt: d.noteType === 'Credit Note' ? sql`GREATEST(0, ${clients.outstandingBalanceBdt} - ${amount.toFixed(2)})` : sql`${clients.outstandingBalanceBdt} + ${amount.toFixed(2)}`, updatedAt: new Date() }).where(and(eq(clients.id, invoice.clientId), eq(clients.tenantId, tenantId)));
      return { adjustment, voucherId: voucher.id };
    });
    await writeAuditLog({ tenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'POST', module: 'billing', resourceType: d.noteType, resourceId: result.adjustment.id, ipAddress: req.ip || '', details: { noteNumber: d.noteNumber, invoiceId: id, amountBdt: d.amountBdt, journalVoucherId: result.voucherId } });
    return res.status(201).json({ adjustment: result.adjustment });
  } catch (error) { const status = (error as { status?: number }).status; if (status) return res.status(status).json({ error: error instanceof Error ? error.message : 'Unable to post note.' }); if (isUniqueViolation(error)) return res.status(409).json({ error: 'Credit/debit note number already exists in this company.' }); console.error('Post invoice adjustment failed:', error); return res.status(500).json({ error: 'Unable to post credit/debit note.' }); }
});

router.post('/', requirePermission('billing:create'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const parsed = invoiceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid invoice data.' });
    }

    const d = parsed.data;
    const [ownedClient] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, d.clientId), eq(clients.tenantId, tenantId), isNull(clients.deletedAt)))
      .limit(1);

    if (!ownedClient) {
      return res.status(400).json({ error: 'Selected client does not belong to your company.' });
    }

    if (d.jobId) {
      const [ownedJob] = await db
        .select({ id: jobs.id })
        .from(jobs)
        .where(and(eq(jobs.id, d.jobId), eq(jobs.tenantId, tenantId)))
        .limit(1);
      if (!ownedJob) {
        return res.status(400).json({ error: 'Selected job does not belong to your company.' });
      }
    }

    const totalAmount = round2(d.serviceAmountBdt + d.recoverableAmountBdt + d.vatAmountBdt);
    if (d.invoiceType !== 'Proforma Invoice' && totalAmount <= 0) {
      return res.status(400).json({ error: 'Issued invoices must have a positive total amount.' });
    }

    const created = await db.transaction(async (tx) => {
      const voucher = d.invoiceType === 'Proforma Invoice' ? null : (await insertAndFetch(tx, journalVouchers, {
        tenantId,
        voucherNumber: `SI-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        voucherType: 'Journal',
        voucherDate: d.invoiceDate.trim(),
        referenceNo: d.invoiceNumber.trim().toUpperCase(),
        narration: `Client invoice ${d.invoiceNumber.trim().toUpperCase()}`,
        totalDebitBdt: totalAmount.toFixed(2),
        totalCreditBdt: totalAmount.toFixed(2),
        status: 'Posted',
        createdBy: req.authUser!.id,
      }))[0];

      if (voucher) {
        const lines = [
          { tenantId, voucherId: voucher.id, accountCode: '1110', accountName: 'Accounts Receivable · Clients', debitBdt: totalAmount.toFixed(2), creditBdt: '0.00', lineMemo: d.invoiceNumber.trim() },
          ...(d.serviceAmountBdt > 0 ? [{ tenantId, voucherId: voucher.id, accountCode: '4010', accountName: 'C&F Agency Commission Revenue', debitBdt: '0.00', creditBdt: d.serviceAmountBdt.toFixed(2), lineMemo: d.invoiceNumber.trim() }] : []),
          ...(d.recoverableAmountBdt > 0 ? [{ tenantId, voucherId: voucher.id, accountCode: '1120', accountName: 'Recoverable Customs & Port Disbursements', debitBdt: '0.00', creditBdt: d.recoverableAmountBdt.toFixed(2), lineMemo: d.invoiceNumber.trim() }] : []),
          ...(d.vatAmountBdt > 0 ? [{ tenantId, voucherId: voucher.id, accountCode: '2100', accountName: 'VAT Output Payable', debitBdt: '0.00', creditBdt: d.vatAmountBdt.toFixed(2), lineMemo: d.invoiceNumber.trim() }] : []),
        ];
        await tx.insert(journalEntries).values(lines);
      }

      const [invoice] = await insertAndFetch(tx, invoices, {
        tenantId,
        invoiceNumber: d.invoiceNumber.trim().toUpperCase(),
        invoiceType: d.invoiceType,
        clientId: d.clientId,
        jobId: d.jobId ?? null,
        invoiceDate: d.invoiceDate.trim(),
        dueDate: d.dueDate.trim(),
        serviceAmountBdt: d.serviceAmountBdt.toFixed(2),
        recoverableAmountBdt: d.recoverableAmountBdt.toFixed(2),
        vatAmountBdt: d.vatAmountBdt.toFixed(2),
        totalAmountBdt: totalAmount.toFixed(2),
        paidAmountBdt: '0.00',
        status: d.invoiceType === 'Proforma Invoice' ? 'Draft' : 'Issued',
        notes: d.notes.trim(),
        createdBy: req.authUser!.id,
      });
      if (invoice.invoiceType !== 'Proforma Invoice') {
        await tx.update(clients).set({
          outstandingBalanceBdt: sql`${clients.outstandingBalanceBdt} + ${totalAmount.toFixed(2)}`,
          updatedAt: new Date(),
        }).where(and(eq(clients.id, d.clientId), eq(clients.tenantId, tenantId)));
      }
      return invoice;
    });

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'CREATE',
      module: 'billing',
      resourceType: 'invoice',
      resourceId: created.id,
      ipAddress: req.ip || '',
      details: { invoiceNumber: created.invoiceNumber, totalAmountBdt: created.totalAmountBdt, journalPosted: created.invoiceType !== 'Proforma Invoice' },
    });

    return res.status(201).json({ invoice: created });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({ error: 'Invoice number already exists in your company.' });
    }
    console.error('Create invoice failed:', error);
    return res.status(500).json({ error: 'Unable to issue invoice.' });
  }
});

// Record payment collection on invoice (supports partial & full payment)
router.post('/:id/payment', requirePermission('billing:edit'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const id = Number(req.params.id);
    const parsedPayment = paymentSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsedPayment.success) {
      return res.status(400).json({ error: 'Enter a valid positive payment amount.' });
    }
    // Keep invoice, client balance, and journal entries on the same currency precision.
    const paymentAmountBdt = round2(parsedPayment.data.amountBdt);
    if (paymentAmountBdt <= 0) return res.status(400).json({ error: 'Payment must be at least BDT 0.01.' });

    const [inv] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, id), eq(invoices.tenantId, tenantId)))
      .limit(1);

    if (!inv) {
      return res.status(404).json({ error: 'Invoice not found in your company.' });
    }

    const total = Number(inv.totalAmountBdt);
    if (inv.invoiceType === 'Proforma Invoice') return res.status(400).json({ error: 'Convert the proforma to an issued invoice before collecting payment.' });
    const existingAdjustments = await db.select({ noteType: invoiceAdjustments.noteType, amountBdt: invoiceAdjustments.amountBdt }).from(invoiceAdjustments).where(and(eq(invoiceAdjustments.tenantId, tenantId), eq(invoiceAdjustments.invoiceId, id)));
    const creditTotal = existingAdjustments.filter((row) => row.noteType === 'Credit Note').reduce((sum, row) => sum + Number(row.amountBdt), 0);
    const debitTotal = existingAdjustments.filter((row) => row.noteType === 'Debit Note').reduce((sum, row) => sum + Number(row.amountBdt), 0);
    const adjustedTotal = round2(total - creditTotal + debitTotal);
    const newPaid = round2(Number(inv.paidAmountBdt) + paymentAmountBdt);
    if (newPaid > adjustedTotal) {
      return res.status(400).json({ error: 'Payment exceeds remaining invoice due balance.' });
    }

    const paymentDate = parsedPayment.data.paymentDate || new Date().toISOString().slice(0, 10);
    const paymentAccountCode = parsedPayment.data.paymentAccountCode;
    const paymentAccountName = paymentAccountCode === '1010' ? 'Cash in Hand' : 'Bank Operating Account';

    const result = await db.transaction(async (tx) => {
      const [lockedInvoice] = await tx.select().from(invoices)
        .where(and(eq(invoices.id, id), eq(invoices.tenantId, tenantId))).for('update').limit(1);
      if (!lockedInvoice) throw Object.assign(new Error('Invoice not found in your company.'), { status: 404 });
      if (lockedInvoice.invoiceType === 'Proforma Invoice') throw Object.assign(new Error('Proforma invoices cannot receive payment.'), { status: 400 });
      const lockedAdjustments = await tx.select({ noteType: invoiceAdjustments.noteType, amountBdt: invoiceAdjustments.amountBdt }).from(invoiceAdjustments).where(and(eq(invoiceAdjustments.tenantId, tenantId), eq(invoiceAdjustments.invoiceId, id)));
      const lockedCredit = lockedAdjustments.filter((row) => row.noteType === 'Credit Note').reduce((sum, row) => sum + Number(row.amountBdt), 0);
      const lockedDebit = lockedAdjustments.filter((row) => row.noteType === 'Debit Note').reduce((sum, row) => sum + Number(row.amountBdt), 0);
      const lockedTotal = round2(Number(lockedInvoice.totalAmountBdt) - lockedCredit + lockedDebit);
      const lockedNewPaid = round2(Number(lockedInvoice.paidAmountBdt) + paymentAmountBdt);
      if (lockedNewPaid > lockedTotal) throw Object.assign(new Error('Payment exceeds remaining invoice due balance.'), { status: 400 });
      const lockedNextStatus = lockedNewPaid >= lockedTotal ? 'Paid' : 'Partially Paid';
      const [voucher] = await insertAndFetch(tx, journalVouchers, {
        tenantId, voucherNumber: `CR-${Date.now()}-${Math.floor(Math.random() * 100000)}`, voucherType: 'Receipt', voucherDate: paymentDate,
        referenceNo: parsedPayment.data.referenceNo.trim() || lockedInvoice.invoiceNumber,
        narration: `Receipt against client invoice ${lockedInvoice.invoiceNumber}`,
        totalDebitBdt: paymentAmountBdt.toFixed(2), totalCreditBdt: paymentAmountBdt.toFixed(2),
        status: 'Posted', createdBy: req.authUser!.id,
      });
      await tx.insert(journalEntries).values([
        { tenantId, voucherId: voucher.id, accountCode: paymentAccountCode, accountName: paymentAccountName, debitBdt: paymentAmountBdt.toFixed(2), creditBdt: '0.00', lineMemo: parsedPayment.data.referenceNo.trim() },
        { tenantId, voucherId: voucher.id, accountCode: '1110', accountName: 'Accounts Receivable · Clients', debitBdt: '0.00', creditBdt: paymentAmountBdt.toFixed(2), lineMemo: lockedInvoice.invoiceNumber },
      ]);
      const [nextInvoice] = await updateAndFetch(tx, invoices, and(eq(invoices.id, id), eq(invoices.tenantId, tenantId)), {
        paidAmountBdt: lockedNewPaid.toFixed(2),
        status: lockedNextStatus,
        updatedAt: new Date(),
      });
      await tx.insert(clientInvoicePayments).values({
        tenantId, invoiceId: id, voucherId: voucher.id, paymentDate,
        amountBdt: paymentAmountBdt.toFixed(2), paymentAccountCode, paymentAccountName,
        referenceNo: parsedPayment.data.referenceNo.trim(), createdBy: req.authUser!.id,
      });
      await tx.update(clients).set({
        outstandingBalanceBdt: sql`GREATEST(0, ${clients.outstandingBalanceBdt} - ${paymentAmountBdt.toFixed(2)})`,
        updatedAt: new Date(),
      }).where(and(eq(clients.id, lockedInvoice.clientId), eq(clients.tenantId, tenantId)));
      return { invoice: nextInvoice, status: lockedNextStatus };
    });

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'PAYMENT_RECEIVED',
      module: 'billing',
      resourceType: 'invoice',
      resourceId: result.invoice.id,
      ipAddress: req.ip || '',
      details: { amountBdt: paymentAmountBdt, newStatus: result.status },
    });

    return res.json({ invoice: result.invoice });
  } catch (error) {
    console.error('Invoice payment failed:', error);
    const status = (error as { status?: number }).status;
    if (status) return res.status(status).json({ error: error instanceof Error ? error.message : 'Unable to record payment.' });
    return res.status(500).json({ error: 'Unable to record invoice payment.' });
  }
});

export default router;
