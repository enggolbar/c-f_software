import { Router } from 'express';
import { and, count, desc, eq, like, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, insertAndFetch, updateAndFetch, isUniqueViolation } from '../../db/index.ts';
import { clientInvoicePayments, clients, invoices, invoiceAdjustments, jobs } from '../../db/schema.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { resolveTenant } from '../middleware/tenant.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { writeAuditLog } from '../lib/audit.ts';
import { CLIENT_CATEGORIES } from '../services/erp-logic.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

const clientSchema = z.object({
  clientCode: z.string().min(2).max(40),
  companyName: z.string().min(2).max(220),
  category: z.enum(CLIENT_CATEGORIES).default('Importer'),
  contactPerson: z.string().max(150).optional().default(''),
  phone: z.string().max(50).optional().default(''),
  email: z.string().email().or(z.literal('')).optional().default(''),
  address: z.string().max(400).optional().default(''),
  binNumber: z.string().max(80).optional().default(''),
  tinNumber: z.string().max(80).optional().default(''),
  ircNumber: z.string().max(100).optional().default(''),
  ercNumber: z.string().max(100).optional().default(''),
  tradeLicenseNo: z.string().max(100).optional().default(''),
  bankInfo: z.string().max(240).optional().default(''),
  creditLimitBdt: z.coerce.number().min(0).default(0),
  outstandingBalanceBdt: z.coerce.number().min(0).default(0),
  advanceBalanceBdt: z.coerce.number().min(0).default(0),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(30),
  followUpNotes: z.string().max(1000).optional().default(''),
  status: z.enum(['active', 'inactive', 'on_hold']).default('active'),
});

// List clients strictly scoped to active tenant
router.get('/', requirePermission('clients:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const search = String(req.query.search || '').trim();
    const category = String(req.query.category || '').trim();
    const status = String(req.query.status || '').trim();

    const conditions = [eq(clients.tenantId, tenantId), isNull(clients.deletedAt)];

    if (category && category !== 'all') {
      conditions.push(eq(clients.category, category));
    }
    if (status && status !== 'all') {
      conditions.push(eq(clients.status, status));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          like(clients.companyName, pattern),
          like(clients.clientCode, pattern),
          like(clients.contactPerson, pattern),
          like(clients.binNumber, pattern),
          like(clients.phone, pattern)
        )!
      );
    }

    const rows = await db
      .select()
      .from(clients)
      .where(and(...conditions))
      .orderBy(desc(clients.createdAt));

    const jobCounts = await db
      .select({ clientId: jobs.clientId, total: count() })
      .from(jobs)
      .where(eq(jobs.tenantId, tenantId))
      .groupBy(jobs.clientId);

    const jobMap = new Map(jobCounts.map((r) => [r.clientId, Number(r.total)]));

    return res.json({
      clients: rows.map((c) => ({
        ...c,
        jobCount: jobMap.get(c.id) || 0,
      })),
    });
  } catch (error) {
    console.error('List clients failed:', error);
    return res.status(500).json({ error: 'Unable to load client directory.' });
  }
});

// Client profile with tenant-owned shipment, invoice, and receipt history.
router.get('/:id/summary', requirePermission('clients:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const clientId = Number(req.params.id);
    if (!Number.isInteger(clientId) || clientId <= 0) return res.status(400).json({ error: 'Invalid client ID.' });
    const [client] = await db.select().from(clients).where(and(eq(clients.id, clientId), eq(clients.tenantId, tenantId), isNull(clients.deletedAt))).limit(1);
    if (!client) return res.status(404).json({ error: 'Client not found in your company.' });
    const [shipmentRows, invoiceRows, receiptRows, adjustmentRows] = await Promise.all([
      db.select({ id: jobs.id, jobNumber: jobs.jobNumber, jobType: jobs.jobType, status: jobs.status, etaDate: jobs.etaDate, portName: jobs.portName, serviceRevenueBdt: jobs.serviceRevenueBdt, createdAt: jobs.createdAt }).from(jobs).where(and(eq(jobs.tenantId, tenantId), eq(jobs.clientId, clientId))).orderBy(desc(jobs.createdAt)),
      db.select({ id: invoices.id, invoiceNumber: invoices.invoiceNumber, invoiceType: invoices.invoiceType, invoiceDate: invoices.invoiceDate, dueDate: invoices.dueDate, totalAmountBdt: invoices.totalAmountBdt, paidAmountBdt: invoices.paidAmountBdt, status: invoices.status }).from(invoices).where(and(eq(invoices.tenantId, tenantId), eq(invoices.clientId, clientId))).orderBy(desc(invoices.createdAt)),
      db.select({ id: clientInvoicePayments.id, invoiceId: clientInvoicePayments.invoiceId, invoiceNumber: invoices.invoiceNumber, paymentDate: clientInvoicePayments.paymentDate, amountBdt: clientInvoicePayments.amountBdt, paymentAccountName: clientInvoicePayments.paymentAccountName, referenceNo: clientInvoicePayments.referenceNo }).from(clientInvoicePayments).innerJoin(invoices, eq(clientInvoicePayments.invoiceId, invoices.id)).where(and(eq(clientInvoicePayments.tenantId, tenantId), eq(invoices.clientId, clientId))).orderBy(desc(clientInvoicePayments.createdAt)),
      db.select({ invoiceId: invoiceAdjustments.invoiceId, invoiceNumber: invoices.invoiceNumber, noteNumber: invoiceAdjustments.noteNumber, noteType: invoiceAdjustments.noteType, noteDate: invoiceAdjustments.noteDate, amountBdt: invoiceAdjustments.amountBdt, reason: invoiceAdjustments.reason }).from(invoiceAdjustments).innerJoin(invoices, eq(invoiceAdjustments.invoiceId, invoices.id)).where(and(eq(invoiceAdjustments.tenantId, tenantId), eq(invoices.tenantId, tenantId), eq(invoices.clientId, clientId))).orderBy(desc(invoiceAdjustments.createdAt)),
    ]);
    const adjustmentTotals = new Map<number, { credit: number; debit: number }>();
    adjustmentRows.forEach((note) => { const total = adjustmentTotals.get(note.invoiceId) || { credit: 0, debit: 0 }; total[note.noteType === 'Credit Note' ? 'credit' : 'debit'] += Number(note.amountBdt); adjustmentTotals.set(note.invoiceId, total); });
    const adjustedInvoices = invoiceRows.map((invoice) => { const notes = adjustmentTotals.get(invoice.id) || { credit: 0, debit: 0 }; const dueAmountBdt = Math.max(0, Number(invoice.totalAmountBdt) - notes.credit + notes.debit - Number(invoice.paidAmountBdt)); return { ...invoice, dueAmountBdt, creditNoteTotalBdt: notes.credit, debitNoteTotalBdt: notes.debit }; });
    const invoiceDueBdt = adjustedInvoices.filter((invoice) => invoice.invoiceType !== 'Proforma Invoice').reduce((sum, invoice) => sum + invoice.dueAmountBdt, 0);
    return res.json({ client, shipments: shipmentRows, invoices: adjustedInvoices, receipts: receiptRows, adjustments: adjustmentRows, summary: { shipmentCount: shipmentRows.length, invoiceCount: invoiceRows.filter((invoice) => invoice.invoiceType !== 'Proforma Invoice').length, receivableBdt: Number(Math.max(Number(client.outstandingBalanceBdt), invoiceDueBdt).toFixed(2)), invoiceDueBdt: Number(invoiceDueBdt.toFixed(2)), collectedBdt: Number(invoiceRows.reduce((sum, invoice) => sum + Number(invoice.paidAmountBdt), 0).toFixed(2)) } });
  } catch (error) {
    console.error('Client profile summary failed:', error);
    return res.status(500).json({ error: 'Unable to load the client profile.' });
  }
});

// Create client inside active tenant
router.post('/', requirePermission('clients:create'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const parsed = clientSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid client data.' });
    }

    const d = parsed.data;
    const [created] = await insertAndFetch(db, clients, {
        tenantId, // Always server-resolved, never from request body
        clientCode: d.clientCode.trim().toUpperCase(),
        companyName: d.companyName.trim(),
        category: d.category,
        contactPerson: d.contactPerson.trim(),
        phone: d.phone.trim(),
        email: d.email.trim().toLowerCase(),
        address: d.address.trim(),
        binNumber: d.binNumber.trim(),
        tinNumber: d.tinNumber.trim(),
        ircNumber: d.ircNumber.trim(),
        ercNumber: d.ercNumber.trim(),
        tradeLicenseNo: d.tradeLicenseNo.trim(),
        bankInfo: d.bankInfo.trim(),
        creditLimitBdt: d.creditLimitBdt.toFixed(2),
        outstandingBalanceBdt: d.outstandingBalanceBdt.toFixed(2),
        advanceBalanceBdt: d.advanceBalanceBdt.toFixed(2),
        paymentTermsDays: d.paymentTermsDays,
        followUpNotes: d.followUpNotes.trim(),
        status: d.status,
        createdBy: req.authUser!.id,
        updatedBy: req.authUser!.id,
      });

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'CREATE',
      module: 'clients',
      resourceType: 'client',
      resourceId: created.id,
      ipAddress: req.ip || '',
      details: { clientCode: created.clientCode, companyName: created.companyName },
    });

    return res.status(201).json({ client: created });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({ error: 'A client with that Client Code already exists in your company.' });
    }
    console.error('Create client failed:', error);
    return res.status(500).json({ error: 'Unable to create client.' });
  }
});

// Update client (strict tenant ownership check)
router.put('/:id', requirePermission('clients:edit'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const clientId = Number(req.params.id);
    if (!Number.isInteger(clientId) || clientId <= 0) {
      return res.status(400).json({ error: 'Invalid client ID.' });
    }

    const parsed = clientSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid client data.' });
    }

    const d = parsed.data;
    const [updated] = await updateAndFetch(db, clients, and(eq(clients.id, clientId), eq(clients.tenantId, tenantId), isNull(clients.deletedAt)), {
        clientCode: d.clientCode.trim().toUpperCase(),
        companyName: d.companyName.trim(),
        category: d.category,
        contactPerson: d.contactPerson.trim(),
        phone: d.phone.trim(),
        email: d.email.trim().toLowerCase(),
        address: d.address.trim(),
        binNumber: d.binNumber.trim(),
        tinNumber: d.tinNumber.trim(),
        ircNumber: d.ircNumber.trim(),
        ercNumber: d.ercNumber.trim(),
        tradeLicenseNo: d.tradeLicenseNo.trim(),
        bankInfo: d.bankInfo.trim(),
        creditLimitBdt: d.creditLimitBdt.toFixed(2),
        paymentTermsDays: d.paymentTermsDays,
        followUpNotes: d.followUpNotes.trim(),
        status: d.status,
        updatedBy: req.authUser!.id,
        updatedAt: new Date(),
      });

    if (!updated) {
      await writeAuditLog({
        tenantId,
        userId: req.authUser!.id,
        userEmail: req.authUser!.email,
        action: 'ACCESS_DENIED',
        module: 'clients',
        resourceType: 'client',
        resourceId: clientId,
        ipAddress: req.ip || '',
        details: { reason: 'Client update attempted on non-existent or cross-tenant record' },
      });
      return res.status(404).json({ error: 'Client not found in your company.' });
    }

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'UPDATE',
      module: 'clients',
      resourceType: 'client',
      resourceId: updated.id,
      ipAddress: req.ip || '',
      details: { clientCode: updated.clientCode, companyName: updated.companyName },
    });

    return res.json({ client: updated });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({ error: 'Client Code already in use by another client.' });
    }
    console.error('Update client failed:', error);
    return res.status(500).json({ error: 'Unable to update client.' });
  }
});

// Soft-delete client (strict tenant ownership check)
router.delete('/:id', requirePermission('clients:delete'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const clientId = Number(req.params.id);
    if (!Number.isInteger(clientId) || clientId <= 0) {
      return res.status(400).json({ error: 'Invalid client ID.' });
    }

    const [deleted] = await updateAndFetch(db, clients, and(eq(clients.id, clientId), eq(clients.tenantId, tenantId), isNull(clients.deletedAt)), {
        deletedAt: new Date(),
        status: 'inactive',
        updatedBy: req.authUser!.id,
        updatedAt: new Date(),
      });

    if (!deleted) {
      return res.status(404).json({ error: 'Client not found in your company.' });
    }

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'DELETE',
      module: 'clients',
      resourceType: 'client',
      resourceId: deleted.id,
      ipAddress: req.ip || '',
      details: { clientCode: deleted.clientCode, softDelete: true },
    });

    return res.json({ success: true });
  } catch (error) {
    console.error('Delete client failed:', error);
    return res.status(500).json({ error: 'Unable to archive client.' });
  }
});

export default router;
