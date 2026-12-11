import { Router } from 'express';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { clientInvoicePayments, clients, companies, customsDeclarations, invoiceAdjustments, invoices, jobs, journalEntries, journalVouchers, supplierBills, workflowRecords } from '../../db/schema.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { resolveTenant } from '../middleware/tenant.ts';
import { requirePermission } from '../middleware/rbac.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

router.get('/operational', requirePermission('reports:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const [jobRows, invoiceRows, adjustmentRows, paymentRows, customsRows, billRows, ledgerRows, hrRows, clientRows, companyRows] = await Promise.all([
      db.select({ id: jobs.id, jobNumber: jobs.jobNumber, jobType: jobs.jobType, clientId: clients.id, clientName: clients.companyName, portName: jobs.portName, status: jobs.status, serviceRevenueBdt: jobs.serviceRevenueBdt, recoverableExpensesBdt: jobs.recoverableExpensesBdt, directCostsBdt: jobs.directCostsBdt, etaDate: jobs.etaDate, createdAt: jobs.createdAt }).from(jobs).innerJoin(clients, eq(jobs.clientId, clients.id)).where(and(eq(jobs.tenantId, tenantId), eq(clients.tenantId, tenantId), isNull(clients.deletedAt))),
      db.select({ id: invoices.id, invoiceNumber: invoices.invoiceNumber, invoiceType: invoices.invoiceType, clientId: clients.id, clientName: clients.companyName, jobId: invoices.jobId, invoiceDate: invoices.invoiceDate, dueDate: invoices.dueDate, totalAmountBdt: invoices.totalAmountBdt, paidAmountBdt: invoices.paidAmountBdt, status: invoices.status }).from(invoices).innerJoin(clients, eq(invoices.clientId, clients.id)).where(and(eq(invoices.tenantId, tenantId), eq(clients.tenantId, tenantId), isNull(clients.deletedAt))),
      db.select({ invoiceId: invoiceAdjustments.invoiceId, noteType: invoiceAdjustments.noteType, amountBdt: invoiceAdjustments.amountBdt }).from(invoiceAdjustments).where(eq(invoiceAdjustments.tenantId, tenantId)),
      db.select({ id: clientInvoicePayments.id, invoiceId: invoices.id, invoiceNumber: invoices.invoiceNumber, clientId: clients.id, clientName: clients.companyName, paymentDate: clientInvoicePayments.paymentDate, amountBdt: clientInvoicePayments.amountBdt, paymentAccountName: clientInvoicePayments.paymentAccountName, referenceNo: clientInvoicePayments.referenceNo }).from(clientInvoicePayments).innerJoin(invoices, eq(clientInvoicePayments.invoiceId, invoices.id)).innerJoin(clients, eq(invoices.clientId, clients.id)).where(and(eq(clientInvoicePayments.tenantId, tenantId), eq(invoices.tenantId, tenantId), eq(clients.tenantId, tenantId), isNull(clients.deletedAt))),
      db.select({ id: customsDeclarations.id, jobId: jobs.id, jobNumber: jobs.jobNumber, jobType: jobs.jobType, clientName: clients.companyName, declarationType: customsDeclarations.declarationType, beNumber: customsDeclarations.beNumber, beDate: customsDeclarations.beDate, customsOffice: customsDeclarations.customsOffice, hsCode: customsDeclarations.hsCode, totalDutyTaxBdt: customsDeclarations.totalDutyTaxBdt, assessmentStatus: customsDeclarations.assessmentStatus, paymentChallanRef: customsDeclarations.paymentChallanRef }).from(customsDeclarations).innerJoin(jobs, eq(customsDeclarations.jobId, jobs.id)).innerJoin(clients, eq(jobs.clientId, clients.id)).where(and(eq(customsDeclarations.tenantId, tenantId), eq(jobs.tenantId, tenantId), eq(clients.tenantId, tenantId), isNull(clients.deletedAt))),
      db.select({ id: supplierBills.id, billNumber: supplierBills.billNumber, supplierName: supplierBills.supplierName, billDate: supplierBills.billDate, dueDate: supplierBills.dueDate, totalAmountBdt: supplierBills.totalAmountBdt, paidAmountBdt: supplierBills.paidAmountBdt, status: supplierBills.status, jobId: supplierBills.jobId }).from(supplierBills).where(eq(supplierBills.tenantId, tenantId)),
      db.select({ voucherDate: journalVouchers.voucherDate, voucherNumber: journalVouchers.voucherNumber, voucherType: journalVouchers.voucherType, accountCode: journalEntries.accountCode, accountName: journalEntries.accountName, debitBdt: journalEntries.debitBdt, creditBdt: journalEntries.creditBdt, lineMemo: journalEntries.lineMemo }).from(journalEntries).innerJoin(journalVouchers, eq(journalEntries.voucherId, journalVouchers.id)).where(and(eq(journalEntries.tenantId, tenantId), eq(journalVouchers.tenantId, tenantId), eq(journalVouchers.status, 'Posted'))),
      db.select({ id: workflowRecords.id, moduleKey: workflowRecords.moduleKey, data: workflowRecords.data, createdAt: workflowRecords.createdAt }).from(workflowRecords).where(and(eq(workflowRecords.tenantId, tenantId), eq(workflowRecords.moduleKey, 'Performance & Task Tracking'))),
      db.select({ id: clients.id, companyName: clients.companyName, outstandingBalanceBdt: clients.outstandingBalanceBdt, advanceBalanceBdt: clients.advanceBalanceBdt, status: clients.status }).from(clients).where(and(eq(clients.tenantId, tenantId), isNull(clients.deletedAt))),
      db.select({ financialYearStart: companies.financialYearStart }).from(companies).where(eq(companies.tenantId, tenantId)).limit(1),
    ]);
    const adjustmentsByInvoice = new Map<number, { credit: number; debit: number }>();
    adjustmentRows.forEach((note) => { const totals = adjustmentsByInvoice.get(note.invoiceId) || { credit: 0, debit: 0 }; if (note.noteType === 'Credit Note') totals.credit += Number(note.amountBdt); else totals.debit += Number(note.amountBdt); adjustmentsByInvoice.set(note.invoiceId, totals); });
    const reportInvoices = invoiceRows.map((invoice) => { const adjustments = adjustmentsByInvoice.get(invoice.id) || { credit: 0, debit: 0 }; const adjustedTotalBdt = Math.max(0, Number(invoice.totalAmountBdt) - adjustments.credit + adjustments.debit); return { ...invoice, adjustedTotalBdt: adjustedTotalBdt.toFixed(2), dueAmountBdt: invoice.invoiceType === 'Proforma Invoice' ? '0.00' : Math.max(0, adjustedTotalBdt - Number(invoice.paidAmountBdt)).toFixed(2) }; });
    return res.json({ jobs: jobRows, invoices: reportInvoices, collections: paymentRows, customs: customsRows, supplierBills: billRows, ledger: ledgerRows, clients: clientRows, hrRecords: hrRows, financialYearStart: companyRows[0]?.financialYearStart || '07-01' });
  } catch (error) {
    console.error('Operational reports failed:', error);
    return res.status(500).json({ error: 'Unable to generate operational reports.' });
  }
});

export default router;
