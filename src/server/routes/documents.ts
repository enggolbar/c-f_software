import { Router } from 'express';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, insertAndFetch, updateAndFetch, deleteAndFetch } from '../../db/index.ts';
import { clients, documentAssets, jobs } from '../../db/schema.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { resolveTenant } from '../middleware/tenant.ts';
import { hasPermission } from '../services/erp-logic.ts';
import { writeAuditLog } from '../lib/audit.ts';

const router = Router();
router.use(requireAuth, resolveTenant);
const allowedMime = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const baseFields = { title: z.string().trim().min(1).max(180), documentType: z.string().trim().min(1).max(80), reference: z.string().max(100).optional().default(''), clientId: z.union([z.coerce.number().int().positive(), z.null()]).optional().default(null), jobId: z.union([z.coerce.number().int().positive(), z.null()]).optional().default(null), jobNumber: z.string().max(80).optional().default(''), clientName: z.string().max(180).optional().default(''), expiryDate: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/).optional().default('') };
const permitted = (req: AuthRequest, action: 'view' | 'create' | 'edit' | 'delete') => !!req.authUser && (hasPermission(req.userPermissions || new Set(), req.authUser.isSuperAdmin, `customs:${action}`) || hasPermission(req.userPermissions || new Set(), req.authUser.isSuperAdmin, `clients:${action}`));

router.get('/', (req: AuthRequest, res) => {
  if (!permitted(req, 'view')) return res.status(403).json({ error: 'You do not have access to document archive.' });
  void db.select({ id: documentAssets.id, clientId: documentAssets.clientId, jobId: documentAssets.jobId, title: documentAssets.title, documentType: documentAssets.documentType, reference: documentAssets.reference, jobNumber: documentAssets.jobNumber, clientName: documentAssets.clientName, expiryDate: documentAssets.expiryDate, verificationStatus: documentAssets.verificationStatus, verifiedBy: documentAssets.verifiedBy, verifiedAt: documentAssets.verifiedAt, verificationRemarks: documentAssets.verificationRemarks, fileName: documentAssets.fileName, mimeType: documentAssets.mimeType, sizeBytes: documentAssets.sizeBytes, createdAt: documentAssets.createdAt }).from(documentAssets).where(eq(documentAssets.tenantId, req.activeTenantId!)).orderBy(desc(documentAssets.createdAt)).then((documents) => res.json({ documents })).catch(() => res.status(500).json({ error: 'Unable to load document archive.' }));
});

router.patch('/:id/verification', async (req: AuthRequest, res) => {
  if (!permitted(req, 'edit')) return res.status(403).json({ error: 'You do not have permission to verify documents.' });
  const id = Number(req.params.id);
  const parsed = z.object({ status: z.enum(['Verified', 'Rejected']), remarks: z.string().trim().max(500).optional().default('') }).safeParse(req.body);
  if (!Number.isInteger(id) || id < 1 || !parsed.success) return res.status(400).json({ error: 'Choose a valid verification decision.' });
  const [existing] = await db.select({ verificationStatus: documentAssets.verificationStatus }).from(documentAssets).where(and(eq(documentAssets.id, id), eq(documentAssets.tenantId, req.activeTenantId!))).limit(1);
  if (!existing) return res.status(404).json({ error: 'Document not found.' });
  if (existing.verificationStatus !== 'Pending Verification') return res.status(409).json({ error: 'Only documents awaiting verification can receive a decision.' });
  const [updated] = await updateAndFetch(db, documentAssets, and(eq(documentAssets.id, id), eq(documentAssets.tenantId, req.activeTenantId!), eq(documentAssets.verificationStatus, 'Pending Verification')), { verificationStatus: parsed.data.status, verifiedBy: req.authUser!.id, verifiedAt: new Date(), verificationRemarks: parsed.data.remarks }, { id: documentAssets.id, verificationStatus: documentAssets.verificationStatus, verifiedAt: documentAssets.verifiedAt, verificationRemarks: documentAssets.verificationRemarks });
  if (!updated) return res.status(409).json({ error: 'This document has already received a verification decision.' });
  await writeAuditLog({ tenantId: req.activeTenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: `DOCUMENT_${parsed.data.status.toUpperCase()}`, module: 'customs', resourceType: 'document_asset', resourceId: id, ipAddress: req.ip || '', details: { remarks: parsed.data.remarks } });
  return res.json({ document: updated });
});

router.post('/', async (req: AuthRequest, res) => {
  if (!permitted(req, 'create')) return res.status(403).json({ error: 'You do not have permission to upload documents.' });
  const parsed = z.object({ ...baseFields, fileName: z.string().trim().min(1).max(200), mimeType: z.string().min(1).max(100), fileDataBase64: z.string().min(1).max(1_500_000) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid document data.' });
  const value = parsed.data;
  if (!allowedMime.has(value.mimeType)) return res.status(400).json({ error: 'Only PDF, JPEG, and PNG documents are supported.' });
  const normalized = value.fileDataBase64.replace(/^data:[^;]+;base64,/, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) return res.status(400).json({ error: 'Invalid file encoding.' });
  const buffer = Buffer.from(normalized, 'base64');
  const validSignature = value.mimeType === 'application/pdf' ? buffer.subarray(0, 5).toString('ascii') === '%PDF-' : value.mimeType === 'image/jpeg' ? buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff : buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (!validSignature) return res.status(400).json({ error: 'File content does not match its declared PDF or image type.' });
  const sizeBytes = buffer.length;
  if (!sizeBytes || sizeBytes > 1_000_000) return res.status(413).json({ error: 'File must be smaller than 1 MB.' });
  const tenantId = req.activeTenantId!;
  let clientId = value.clientId; let jobId = value.jobId; let jobNumber = ''; let clientName = '';
  if (jobId) {
    const [ownedJob] = await db.select({ id: jobs.id, jobNumber: jobs.jobNumber, clientId: jobs.clientId }).from(jobs).where(and(eq(jobs.id, jobId), eq(jobs.tenantId, tenantId))).limit(1);
    if (!ownedJob) return res.status(400).json({ error: 'Selected shipment does not belong to your company.' });
    if (clientId && clientId !== ownedJob.clientId) return res.status(400).json({ error: 'The selected client does not match this shipment.' });
    jobNumber = ownedJob.jobNumber; clientId = ownedJob.clientId;
  }
  if (clientId) {
    const [ownedClient] = await db.select({ id: clients.id, companyName: clients.companyName }).from(clients).where(and(eq(clients.id, clientId), eq(clients.tenantId, tenantId), isNull(clients.deletedAt))).limit(1);
    if (!ownedClient) return res.status(400).json({ error: 'Selected client does not belong to your company.' });
    clientName = ownedClient.companyName;
  }
  const [created] = await insertAndFetch(db, documentAssets, { tenantId, clientId, jobId, title: value.title, documentType: value.documentType, reference: value.reference, jobNumber, clientName, expiryDate: value.expiryDate, fileName: value.fileName.replace(/[\\/]/g, '_'), mimeType: value.mimeType, sizeBytes, fileDataBase64: normalized, uploadedBy: req.authUser!.id }, { id: documentAssets.id, clientId: documentAssets.clientId, jobId: documentAssets.jobId, title: documentAssets.title, documentType: documentAssets.documentType, reference: documentAssets.reference, jobNumber: documentAssets.jobNumber, clientName: documentAssets.clientName, expiryDate: documentAssets.expiryDate, fileName: documentAssets.fileName, mimeType: documentAssets.mimeType, sizeBytes: documentAssets.sizeBytes, createdAt: documentAssets.createdAt });
  await writeAuditLog({ tenantId: req.activeTenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'UPLOAD', module: 'customs', resourceType: 'document_asset', resourceId: created.id, ipAddress: req.ip || '', details: { fileName: created.fileName, sizeBytes } });
  res.status(201).json({ document: created });
});

router.get('/:id/download', async (req: AuthRequest, res) => {
  if (!permitted(req, 'view')) return res.status(403).json({ error: 'You do not have access to download documents.' });
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid document ID.' });
  const [file] = await db.select().from(documentAssets).where(and(eq(documentAssets.id, id), eq(documentAssets.tenantId, req.activeTenantId!))).limit(1);
  if (!file) return res.status(404).json({ error: 'Document not found.' });
  res.json({ fileName: file.fileName, mimeType: file.mimeType, fileDataBase64: file.fileDataBase64 });
});

router.delete('/:id', async (req: AuthRequest, res) => {
  if (!permitted(req, 'delete')) return res.status(403).json({ error: 'You do not have permission to delete documents.' });
  const id = Number(req.params.id);
  const [deleted] = await deleteAndFetch(db, documentAssets, and(eq(documentAssets.id, id), eq(documentAssets.tenantId, req.activeTenantId!)), { id: documentAssets.id, fileName: documentAssets.fileName });
  if (!deleted) return res.status(404).json({ error: 'Document not found.' });
  await writeAuditLog({ tenantId: req.activeTenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'DELETE', module: 'customs', resourceType: 'document_asset', resourceId: deleted.id, ipAddress: req.ip || '', details: { fileName: deleted.fileName } });
  res.json({ success: true });
});

export default router;
