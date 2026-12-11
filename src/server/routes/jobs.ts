import { Router } from 'express';
import { and, count, desc, eq, like, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, insertAndFetch, updateAndFetch, isUniqueViolation } from '../../db/index.ts';
import { clients, jobs, jobStatusHistory, subscriptionPlans, tenants } from '../../db/schema.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { resolveTenant } from '../middleware/tenant.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { writeAuditLog } from '../lib/audit.ts';
import { calculateJobProfit, checkPlanQuota } from '../services/erp-logic.ts';
import { getWorkflowSteps } from '../../../backend/src/services/workflow-and-finance.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

const jobSchema = z.object({
  jobNumber: z.string().min(3).max(60),
  jobType: z.enum(['Import', 'Export']).default('Import'),
  clientId: z.coerce.number().int().positive(),
  portName: z.string().min(2).max(120).default('Chattogram Port'),
  customsHouse: z.string().min(2).max(160).default('Custom House Chattogram'),
  lcNumber: z.string().max(100).optional().default(''),
  blNumber: z.string().max(100).optional().default(''),
  commercialInvoiceNo: z.string().max(100).optional().default(''),
  commercialInvoiceDate: z.string().max(30).optional().default(''),
  packingListNo: z.string().max(100).optional().default(''),
  lcPaymentTerms: z.string().max(120).optional().default(''),
  paymentMethod: z.string().max(40).optional().default(''),
  beNumber: z.string().max(100).optional().default(''),
  deliveryOrderNo: z.string().max(100).optional().default(''),
  finalDeliveryDate: z.string().max(30).optional().default(''),
  shippingBillNo: z.string().max(100).optional().default(''),
  leoNumber: z.string().max(100).optional().default(''),
  examinationStatus: z.string().max(60).optional().default('Pending'),
  igmReference: z.string().max(100).optional().default(''),
  expReference: z.string().max(100).optional().default(''),
  vesselName: z.string().max(120).optional().default(''),
  voyageNo: z.string().max(60).optional().default(''),
  containerNumber: z.string().max(80).optional().default(''),
  hsCode: z.string().max(40).optional().default(''),
  goodsDescription: z.string().max(300).optional().default(''),
  invoiceCurrency: z.enum(['USD', 'BDT', 'EUR', 'GBP', 'CNY']).default('USD'),
  invoiceValue: z.coerce.number().min(0).default(0),
  exchangeRate: z.coerce.number().positive().default(119.5),
  serviceRevenueBdt: z.coerce.number().min(0).default(0),
  recoverableExpensesBdt: z.coerce.number().min(0).default(0),
  directCostsBdt: z.coerce.number().min(0).default(0),
  workflowStep: z.coerce.number().int().min(1).max(10).default(1),
  status: z.string().min(2).max(120).optional(),
  etaDate: z.string().max(30).optional().default(''),
  remarks: z.string().max(1000).optional().default(''),
});

// List tenant jobs joined with client name + real-time profit calculation
router.get('/', requirePermission('jobs:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const search = String(req.query.search || '').trim();
    const jobType = String(req.query.jobType || '').trim();
    const status = String(req.query.status || '').trim();

    const conditions = [eq(jobs.tenantId, tenantId)];

    if (jobType && jobType !== 'all') {
      conditions.push(eq(jobs.jobType, jobType));
    }
    if (status && status !== 'all') {
      conditions.push(eq(jobs.status, status));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          like(jobs.jobNumber, pattern),
          like(jobs.lcNumber, pattern),
          like(jobs.blNumber, pattern),
          like(jobs.commercialInvoiceNo, pattern),
          like(jobs.packingListNo, pattern),
          like(jobs.beNumber, pattern),
          like(jobs.deliveryOrderNo, pattern),
          like(jobs.shippingBillNo, pattern),
          like(jobs.leoNumber, pattern),
          like(jobs.igmReference, pattern),
          like(jobs.expReference, pattern),
          like(jobs.containerNumber, pattern),
          like(jobs.goodsDescription, pattern),
          like(clients.companyName, pattern)
        )!
      );
    }

    const rows = await db
      .select({
        id: jobs.id,
        tenantId: jobs.tenantId,
        jobNumber: jobs.jobNumber,
        jobType: jobs.jobType,
        clientId: jobs.clientId,
        clientName: clients.companyName,
        clientCode: clients.clientCode,
        portName: jobs.portName,
        customsHouse: jobs.customsHouse,
        lcNumber: jobs.lcNumber,
        blNumber: jobs.blNumber,
        commercialInvoiceNo: jobs.commercialInvoiceNo,
        commercialInvoiceDate: jobs.commercialInvoiceDate,
        packingListNo: jobs.packingListNo,
        lcPaymentTerms: jobs.lcPaymentTerms,
        paymentMethod: jobs.paymentMethod,
        beNumber: jobs.beNumber,
        deliveryOrderNo: jobs.deliveryOrderNo,
        finalDeliveryDate: jobs.finalDeliveryDate,
        shippingBillNo: jobs.shippingBillNo,
        leoNumber: jobs.leoNumber,
        examinationStatus: jobs.examinationStatus,
        igmReference: jobs.igmReference,
        expReference: jobs.expReference,
        vesselName: jobs.vesselName,
        voyageNo: jobs.voyageNo,
        containerNumber: jobs.containerNumber,
        hsCode: jobs.hsCode,
        goodsDescription: jobs.goodsDescription,
        invoiceCurrency: jobs.invoiceCurrency,
        invoiceValue: jobs.invoiceValue,
        exchangeRate: jobs.exchangeRate,
        serviceRevenueBdt: jobs.serviceRevenueBdt,
        recoverableExpensesBdt: jobs.recoverableExpensesBdt,
        directCostsBdt: jobs.directCostsBdt,
        status: jobs.status,
        workflowStep: jobs.workflowStep,
        etaDate: jobs.etaDate,
        remarks: jobs.remarks,
        createdAt: jobs.createdAt,
        updatedAt: jobs.updatedAt,
      })
      .from(jobs)
      .innerJoin(clients, eq(jobs.clientId, clients.id))
      .where(and(...conditions))
      .orderBy(desc(jobs.createdAt));

    return res.json({
      jobs: rows.map((row) => ({
        ...row,
        profit: calculateJobProfit({
          serviceRevenueBdt: row.serviceRevenueBdt,
          recoverableExpensesBdt: row.recoverableExpensesBdt,
          directCostsBdt: row.directCostsBdt,
        }),
      })),
    });
  } catch (error) {
    console.error('List jobs failed:', error);
    return res.status(500).json({ error: 'Unable to load C&F jobs.' });
  }
});

// Get workflow history for a specific job (strict tenant scoped)
router.get('/:id/history', requirePermission('jobs:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const jobId = Number(req.params.id);
    if (!Number.isInteger(jobId) || jobId <= 0) {
      return res.status(400).json({ error: 'Invalid job ID.' });
    }

    const history = await db
      .select()
      .from(jobStatusHistory)
      .where(and(eq(jobStatusHistory.jobId, jobId), eq(jobStatusHistory.tenantId, tenantId)))
      .orderBy(desc(jobStatusHistory.createdAt));

    return res.json({ history });
  } catch (error) {
    console.error('Job history fetch failed:', error);
    return res.status(500).json({ error: 'Unable to load job workflow history.' });
  }
});

// Create Import/Export job (validates plan maxJobs & verifies client belongs to same tenant!)
router.post('/', requirePermission('jobs:create'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const parsed = jobSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid job data.' });
    }

    const [tenantPlan] = await db
      .select({ maxJobs: subscriptionPlans.maxJobs })
      .from(tenants)
      .innerJoin(subscriptionPlans, eq(tenants.planId, subscriptionPlans.id))
      .where(eq(tenants.id, tenantId))
      .limit(1);

    const [{ currentJobs }] = await db
      .select({ currentJobs: count() })
      .from(jobs)
      .where(eq(jobs.tenantId, tenantId));

    const quota = checkPlanQuota(Number(currentJobs), tenantPlan?.maxJobs || 100, 'jobs');
    if (!quota.allowed) {
      return res.status(403).json({ error: quota.reason });
    }

    const [ownedClient] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, parsed.data.clientId), eq(clients.tenantId, tenantId), isNull(clients.deletedAt)))
      .limit(1);

    if (!ownedClient) {
      await writeAuditLog({
        tenantId,
        userId: req.authUser!.id,
        userEmail: req.authUser!.email,
        action: 'ACCESS_DENIED',
        module: 'jobs',
        resourceType: 'client',
        resourceId: parsed.data.clientId,
        ipAddress: req.ip || '',
        details: { reason: 'Attempted to attach cross-tenant or non-existent client to job' },
      });
      return res.status(400).json({ error: 'Selected client does not belong to your company.' });
    }

    const d = parsed.data;
    const steps = getWorkflowSteps(d.jobType);
    const clampedStep = Math.min(Math.max(d.workflowStep, 1), steps.length);
    const stepMeta = steps[clampedStep - 1];
    const resolvedStatus = d.status || stepMeta.label;

    const created = await db.transaction(async (tx) => {
      const [job] = await insertAndFetch(tx, jobs, {
          tenantId,
          jobNumber: d.jobNumber.trim().toUpperCase(),
          jobType: d.jobType,
          clientId: d.clientId,
          portName: d.portName.trim(),
          customsHouse: d.customsHouse.trim(),
          lcNumber: d.lcNumber.trim(),
          blNumber: d.blNumber.trim(),
          commercialInvoiceNo: d.commercialInvoiceNo.trim(),
          commercialInvoiceDate: d.commercialInvoiceDate.trim(),
          packingListNo: d.packingListNo.trim(),
          lcPaymentTerms: d.lcPaymentTerms.trim(),
          paymentMethod: d.paymentMethod.trim(),
          beNumber: d.beNumber.trim(),
          deliveryOrderNo: d.deliveryOrderNo.trim(),
          finalDeliveryDate: d.finalDeliveryDate.trim(),
          shippingBillNo: d.shippingBillNo.trim(),
          leoNumber: d.leoNumber.trim(),
          examinationStatus: d.examinationStatus.trim(),
          igmReference: d.igmReference.trim(),
          expReference: d.expReference.trim(),
          vesselName: d.vesselName.trim(),
          voyageNo: d.voyageNo.trim(),
          containerNumber: d.containerNumber.trim(),
          hsCode: d.hsCode.trim(),
          goodsDescription: d.goodsDescription.trim(),
          invoiceCurrency: d.invoiceCurrency,
          invoiceValue: d.invoiceValue.toFixed(2),
          exchangeRate: d.exchangeRate.toFixed(4),
          serviceRevenueBdt: d.serviceRevenueBdt.toFixed(2),
          recoverableExpensesBdt: d.recoverableExpensesBdt.toFixed(2),
          directCostsBdt: d.directCostsBdt.toFixed(2),
          status: resolvedStatus,
          workflowStep: clampedStep,
          etaDate: d.etaDate.trim(),
          remarks: d.remarks.trim(),
          createdBy: req.authUser!.id,
          updatedBy: req.authUser!.id,
        });

      await tx.insert(jobStatusHistory).values({
        tenantId,
        jobId: job.id,
        stepNumber: clampedStep,
        statusLabel: resolvedStatus,
        remarks: d.remarks.trim() || 'Job opened in ERP.',
        changedBy: req.authUser!.id,
        changedByEmail: req.authUser!.email,
      });

      return job;
    });

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'CREATE',
      module: 'jobs',
      resourceType: 'job',
      resourceId: created.id,
      ipAddress: req.ip || '',
      details: { jobNumber: created.jobNumber, jobType: created.jobType, step: clampedStep },
    });

    return res.status(201).json({
      job: {
        ...created,
        profit: calculateJobProfit({
          serviceRevenueBdt: created.serviceRevenueBdt,
          recoverableExpensesBdt: created.recoverableExpensesBdt,
          directCostsBdt: created.directCostsBdt,
        }),
      },
    });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({ error: 'A job with this Job Number already exists in your company.' });
    }
    console.error('Create job failed:', error);
    return res.status(500).json({ error: 'Unable to create C&F job.' });
  }
});

// Update job details & costing
router.put('/:id', requirePermission('jobs:edit'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const jobId = Number(req.params.id);
    if (!Number.isInteger(jobId) || jobId <= 0) {
      return res.status(400).json({ error: 'Invalid job ID.' });
    }

    const parsed = jobSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid job data.' });
    }

    const [ownedClient] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, parsed.data.clientId), eq(clients.tenantId, tenantId), isNull(clients.deletedAt)))
      .limit(1);

    if (!ownedClient) {
      return res.status(400).json({ error: 'Selected client does not belong to your company.' });
    }

    const d = parsed.data;
    const steps = getWorkflowSteps(d.jobType);
    const clampedStep = Math.min(Math.max(d.workflowStep, 1), steps.length);
    const resolvedStatus = d.status || steps[clampedStep - 1].label;

    const [updated] = await updateAndFetch(db, jobs, and(eq(jobs.id, jobId), eq(jobs.tenantId, tenantId)), {
        jobNumber: d.jobNumber.trim().toUpperCase(),
        jobType: d.jobType,
        clientId: d.clientId,
        portName: d.portName.trim(),
        customsHouse: d.customsHouse.trim(),
        lcNumber: d.lcNumber.trim(),
        blNumber: d.blNumber.trim(),
        commercialInvoiceNo: d.commercialInvoiceNo.trim(),
        commercialInvoiceDate: d.commercialInvoiceDate.trim(),
        packingListNo: d.packingListNo.trim(),
        lcPaymentTerms: d.lcPaymentTerms.trim(),
        paymentMethod: d.paymentMethod.trim(),
        beNumber: d.beNumber.trim(),
        deliveryOrderNo: d.deliveryOrderNo.trim(),
        finalDeliveryDate: d.finalDeliveryDate.trim(),
        shippingBillNo: d.shippingBillNo.trim(),
        leoNumber: d.leoNumber.trim(),
        examinationStatus: d.examinationStatus.trim(),
        igmReference: d.igmReference.trim(),
        expReference: d.expReference.trim(),
        vesselName: d.vesselName.trim(),
        voyageNo: d.voyageNo.trim(),
        containerNumber: d.containerNumber.trim(),
        hsCode: d.hsCode.trim(),
        goodsDescription: d.goodsDescription.trim(),
        invoiceCurrency: d.invoiceCurrency,
        invoiceValue: d.invoiceValue.toFixed(2),
        exchangeRate: d.exchangeRate.toFixed(4),
        serviceRevenueBdt: d.serviceRevenueBdt.toFixed(2),
        recoverableExpensesBdt: d.recoverableExpensesBdt.toFixed(2),
        directCostsBdt: d.directCostsBdt.toFixed(2),
        status: resolvedStatus,
        workflowStep: clampedStep,
        etaDate: d.etaDate.trim(),
        remarks: d.remarks.trim(),
        updatedBy: req.authUser!.id,
        updatedAt: new Date(),
      });

    if (!updated) {
      return res.status(404).json({ error: 'Job not found in your company.' });
    }

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'UPDATE',
      module: 'jobs',
      resourceType: 'job',
      resourceId: updated.id,
      ipAddress: req.ip || '',
      details: { jobNumber: updated.jobNumber, status: updated.status, workflowStep: clampedStep },
    });

    return res.json({
      job: {
        ...updated,
        profit: calculateJobProfit({
          serviceRevenueBdt: updated.serviceRevenueBdt,
          recoverableExpensesBdt: updated.recoverableExpensesBdt,
          directCostsBdt: updated.directCostsBdt,
        }),
      },
    });
  } catch (error) {
    console.error('Update job failed:', error);
    return res.status(500).json({ error: 'Unable to update C&F job.' });
  }
});

// Workflow step transition with immutable status history entry
router.patch('/:id/status', requirePermission('jobs:edit'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const jobId = Number(req.params.id);
    if (!Number.isInteger(jobId) || jobId <= 0) {
      return res.status(400).json({ error: 'Invalid job ID.' });
    }

    const [existing] = await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.id, jobId), eq(jobs.tenantId, tenantId)))
      .limit(1);

    if (!existing) {
      return res.status(404).json({ error: 'Job not found in your company.' });
    }

    const steps = getWorkflowSteps(existing.jobType === 'Export' ? 'Export' : 'Import');
    const stepNumber = Number(req.body?.workflowStep);
    const matchingStep =
      (Number.isInteger(stepNumber) && steps.find((s) => s.step === stepNumber)) ||
      steps.find((s) => s.label === req.body?.status);

    if (!matchingStep) {
      return res.status(400).json({ error: 'Invalid Bangladesh C&F workflow stage for this job type.' });
    }

    const remarks = String(req.body?.remarks || '').trim();

    const updated = await db.transaction(async (tx) => {
      const [row] = await updateAndFetch(tx, jobs, and(eq(jobs.id, jobId), eq(jobs.tenantId, tenantId)), {
          workflowStep: matchingStep.step,
          status: matchingStep.label,
          updatedBy: req.authUser!.id,
          updatedAt: new Date(),
        });

      await tx.insert(jobStatusHistory).values({
        tenantId,
        jobId: row.id,
        stepNumber: matchingStep.step,
        statusLabel: matchingStep.label,
        remarks: remarks || `Moved to Step ${matchingStep.step}: ${matchingStep.label}`,
        changedBy: req.authUser!.id,
        changedByEmail: req.authUser!.email,
      });

      return row;
    });

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'STATUS_CHANGE',
      module: 'jobs',
      resourceType: 'job',
      resourceId: updated.id,
      ipAddress: req.ip || '',
      details: { jobNumber: updated.jobNumber, step: matchingStep.step, status: matchingStep.label },
    });

    return res.json({ job: updated });
  } catch (error) {
    console.error('Job status update failed:', error);
    return res.status(500).json({ error: 'Unable to update job workflow status.' });
  }
});

export default router;
