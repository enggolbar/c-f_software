import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, customsDeclarations, jobs, clients, insertAndFetch, updateAndFetch } from '../../database/index.ts';
import { AuthRequest, requireAuth, resolveTenant, requirePermission } from '../../middleware/index.ts';
import { writeAuditLog } from '../../utils/index.ts';
import { calculateCustomsTotalDuty } from '../../services/workflow-and-finance.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

const declarationSchema = z.object({
  jobId: z.coerce.number().int().positive(),
  declarationType: z.enum(['Bill of Entry', 'Bill of Export']).default('Bill of Entry'),
  beNumber: z.string().trim().min(2).max(80),
  beDate: z.string().date().or(z.literal('')).optional().default(''),
  customsOffice: z.string().min(2).max(160).default('Custom House Chattogram'),
  assessmentNumber: z.string().max(80).optional().default(''),
  hsCode: z.string().max(40).optional().default(''),
  assessableValueBdt: z.coerce.number().min(0).default(0),
  customsDutyBdt: z.coerce.number().min(0).default(0),
  regulatoryDutyBdt: z.coerce.number().min(0).default(0),
  supplementaryDutyBdt: z.coerce.number().min(0).default(0),
  vatBdt: z.coerce.number().min(0).default(0),
  advanceTaxBdt: z.coerce.number().min(0).default(0),
  aitBdt: z.coerce.number().min(0).default(0),
  assessmentStatus: z
    .enum(['Prepared', 'Submitted', 'Queried', 'Assessed', 'Duty Paid', 'Released'])
    .default('Prepared'),
  paymentChallanRef: z.string().max(100).optional().default(''),
  releaseOrderRef: z.string().max(100).optional().default(''),
  verificationStatus: z
    .enum(['Pending Verification', 'Verified by Authorized Officer'])
    .default('Pending Verification'),
  queryRemarks: z.string().max(1000).optional().default(''),
});

// List tenant Customs declarations (Bill of Entry / Bill of Export)
router.get('/', requirePermission('customs:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const rows = await db
      .select({
        id: customsDeclarations.id,
        jobId: customsDeclarations.jobId,
        jobNumber: jobs.jobNumber,
        jobType: jobs.jobType,
        clientName: clients.companyName,
        declarationType: customsDeclarations.declarationType,
        beNumber: customsDeclarations.beNumber,
        beDate: customsDeclarations.beDate,
        customsOffice: customsDeclarations.customsOffice,
        assessmentNumber: customsDeclarations.assessmentNumber,
        hsCode: customsDeclarations.hsCode,
        assessableValueBdt: customsDeclarations.assessableValueBdt,
        customsDutyBdt: customsDeclarations.customsDutyBdt,
        regulatoryDutyBdt: customsDeclarations.regulatoryDutyBdt,
        supplementaryDutyBdt: customsDeclarations.supplementaryDutyBdt,
        vatBdt: customsDeclarations.vatBdt,
        advanceTaxBdt: customsDeclarations.advanceTaxBdt,
        aitBdt: customsDeclarations.aitBdt,
        totalDutyTaxBdt: customsDeclarations.totalDutyTaxBdt,
        assessmentStatus: customsDeclarations.assessmentStatus,
        paymentChallanRef: customsDeclarations.paymentChallanRef,
        releaseOrderRef: customsDeclarations.releaseOrderRef,
        verificationStatus: customsDeclarations.verificationStatus,
        queryRemarks: customsDeclarations.queryRemarks,
        createdAt: customsDeclarations.createdAt,
      })
      .from(customsDeclarations)
      .innerJoin(jobs, eq(customsDeclarations.jobId, jobs.id))
      .innerJoin(clients, eq(jobs.clientId, clients.id))
      .where(eq(customsDeclarations.tenantId, tenantId))
      .orderBy(desc(customsDeclarations.createdAt));

    return res.json({ declarations: rows });
  } catch (error) {
    console.error('List customs declarations failed:', error);
    return res.status(500).json({ error: 'Unable to load customs declarations.' });
  }
});

// Create manual Bill of Entry / Bill of Export tracking record
router.post('/', requirePermission('customs:create'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const parsed = declarationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid declaration input.' });
    }

    const d = parsed.data;
    // Cross-tenant FK guard: confirm job belongs to active tenant
    const [ownedJob] = await db
      .select({ id: jobs.id, jobType: jobs.jobType })
      .from(jobs)
      .where(and(eq(jobs.id, d.jobId), eq(jobs.tenantId, tenantId)))
      .limit(1);

    if (!ownedJob) {
      return res.status(400).json({ error: 'Selected job does not belong to your company.' });
    }
    if ((d.declarationType === 'Bill of Entry' && ownedJob.jobType !== 'Import') || (d.declarationType === 'Bill of Export' && ownedJob.jobType !== 'Export')) {
      return res.status(400).json({ error: 'Bill of Entry must link to an import job and Bill of Export must link to an export job.' });
    }
    const [duplicate] = await db.select({ id: customsDeclarations.id }).from(customsDeclarations).where(and(
      eq(customsDeclarations.tenantId, tenantId),
      eq(customsDeclarations.declarationType, d.declarationType),
      sql`lower(trim(${customsDeclarations.beNumber})) = lower(trim(${d.beNumber}))`,
      sql`lower(trim(${customsDeclarations.customsOffice})) = lower(trim(${d.customsOffice}))`,
    )).limit(1);
    if (duplicate) return res.status(409).json({ error: 'This declaration reference already exists for the selected declaration type and customs office.' });

    const totalDuty = calculateCustomsTotalDuty(d);

    const [created] = await insertAndFetch(db, customsDeclarations, {
        tenantId,
        jobId: d.jobId,
        declarationType: d.declarationType,
        beNumber: d.beNumber.trim(),
        beDate: d.beDate.trim(),
        customsOffice: d.customsOffice.trim(),
        assessmentNumber: d.assessmentNumber.trim(),
        hsCode: d.hsCode.trim(),
        assessableValueBdt: d.assessableValueBdt.toFixed(2),
        customsDutyBdt: d.customsDutyBdt.toFixed(2),
        regulatoryDutyBdt: d.regulatoryDutyBdt.toFixed(2),
        supplementaryDutyBdt: d.supplementaryDutyBdt.toFixed(2),
        vatBdt: d.vatBdt.toFixed(2),
        advanceTaxBdt: d.advanceTaxBdt.toFixed(2),
        aitBdt: d.aitBdt.toFixed(2),
        totalDutyTaxBdt: totalDuty.toFixed(2),
        assessmentStatus: d.assessmentStatus,
        paymentChallanRef: d.paymentChallanRef.trim(),
        releaseOrderRef: d.releaseOrderRef.trim(),
        verificationStatus: d.verificationStatus,
        queryRemarks: d.queryRemarks.trim(),
        createdBy: req.authUser!.id,
      });

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'CREATE',
      module: 'customs',
      resourceType: 'customs_declaration',
      resourceId: created.id,
      ipAddress: req.ip || '',
      details: { beNumber: created.beNumber, totalDutyTaxBdt: created.totalDutyTaxBdt },
    });

    return res.status(201).json({ declaration: created });
  } catch (error) {
    console.error('Create customs declaration failed:', error);
    return res.status(500).json({ error: 'Unable to record customs declaration.' });
  }
});

// Update assessment / verification status
router.patch('/:id', requirePermission('customs:edit'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid declaration ID.' });
    }

    const patchSchema = z.object({
      assessmentStatus: z
        .enum(['Prepared', 'Submitted', 'Queried', 'Assessed', 'Duty Paid', 'Released'])
        .optional(),
      verificationStatus: z
        .enum(['Pending Verification', 'Verified by Authorized Officer'])
        .optional(),
      paymentChallanRef: z.string().max(100).optional(),
      releaseOrderRef: z.string().max(100).optional(),
      queryRemarks: z.string().max(1000).optional(),
    });

    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
    }

    const [updated] = await updateAndFetch(db, customsDeclarations, and(eq(customsDeclarations.id, id), eq(customsDeclarations.tenantId, tenantId)), { ...parsed.data, updatedAt: new Date() });

    if (!updated) {
      return res.status(404).json({ error: 'Customs declaration not found in your company.' });
    }

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'UPDATE',
      module: 'customs',
      resourceType: 'customs_declaration',
      resourceId: updated.id,
      ipAddress: req.ip || '',
      details: parsed.data,
    });

    return res.json({ declaration: updated });
  } catch (error) {
    console.error('Update customs declaration failed:', error);
    return res.status(500).json({ error: 'Unable to update customs declaration.' });
  }
});

export default router;
