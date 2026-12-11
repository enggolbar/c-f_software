import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, portContainers, jobs, clients, insertAndFetch, updateAndFetch } from '../../database/index.ts';
import { AuthRequest, requireAuth, resolveTenant, requirePermission } from '../../middleware/index.ts';
import { writeAuditLog } from '../../utils/index.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

const containerSchema = z.object({
  jobId: z.coerce.number().int().positive(),
  containerNumber: z.string().min(4).max(60),
  containerSizeType: z.string().max(40).default('40ft HC'),
  shippingLine: z.string().max(120).optional().default(''),
  vesselName: z.string().max(120).optional().default(''),
  voyageNo: z.string().max(60).optional().default(''),
  portName: z.string().max(120).default('Chattogram Port'),
  terminalName: z.string().max(120).default('New Mooring Container Terminal (NCT)'),
  dischargeDate: z.string().date().or(z.literal('')).optional().default(''),
  deliveryOrderNo: z.string().max(80).optional().default(''),
  gatePassNo: z.string().max(80).optional().default(''),
  portChargesBdt: z.coerce.number().min(0).default(0),
  demurrageBdt: z.coerce.number().min(0).default(0),
  detentionBdt: z.coerce.number().min(0).default(0),
  emptyReturnDate: z.string().date().or(z.literal('')).optional().default(''),
  movementStatus: z
    .enum(['Arrived', 'Discharged', 'At Port Yard', 'DO Issued', 'Gate Out', 'Delivered', 'Empty Returned'])
    .default('At Port Yard'),
});

router.get('/', requirePermission('jobs:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const rows = await db
      .select({
        id: portContainers.id,
        jobId: portContainers.jobId,
        jobNumber: jobs.jobNumber,
        clientName: clients.companyName,
        containerNumber: portContainers.containerNumber,
        containerSizeType: portContainers.containerSizeType,
        shippingLine: portContainers.shippingLine,
        vesselName: portContainers.vesselName,
        voyageNo: portContainers.voyageNo,
        portName: portContainers.portName,
        terminalName: portContainers.terminalName,
        dischargeDate: portContainers.dischargeDate,
        deliveryOrderNo: portContainers.deliveryOrderNo,
        gatePassNo: portContainers.gatePassNo,
        portChargesBdt: portContainers.portChargesBdt,
        demurrageBdt: portContainers.demurrageBdt,
        detentionBdt: portContainers.detentionBdt,
        emptyReturnDate: portContainers.emptyReturnDate,
        movementStatus: portContainers.movementStatus,
      })
      .from(portContainers)
      .innerJoin(jobs, eq(portContainers.jobId, jobs.id))
      .innerJoin(clients, eq(jobs.clientId, clients.id))
      .where(eq(portContainers.tenantId, tenantId))
      .orderBy(desc(portContainers.createdAt));

    return res.json({ containers: rows });
  } catch (error) {
    console.error('List port containers failed:', error);
    return res.status(500).json({ error: 'Unable to load port container ledger.' });
  }
});

router.post('/', requirePermission('jobs:create'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const parsed = containerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid container data.' });
    }

    const d = parsed.data;
    const [ownedJob] = await db
      .select({ id: jobs.id })
      .from(jobs)
      .where(and(eq(jobs.id, d.jobId), eq(jobs.tenantId, tenantId)))
      .limit(1);

    if (!ownedJob) {
      return res.status(400).json({ error: 'Selected job does not belong to your company.' });
    }
    const [duplicate] = await db.select({ id: portContainers.id }).from(portContainers).where(and(
      eq(portContainers.tenantId, tenantId),
      sql`lower(trim(${portContainers.containerNumber})) = lower(trim(${d.containerNumber}))`,
    )).limit(1);
    if (duplicate) return res.status(409).json({ error: 'This container number is already registered in your company.' });

    const [created] = await insertAndFetch(db, portContainers, {
        tenantId,
        jobId: d.jobId,
        containerNumber: d.containerNumber.trim().toUpperCase(),
        containerSizeType: d.containerSizeType.trim(),
        shippingLine: d.shippingLine.trim(),
        vesselName: d.vesselName.trim(),
        voyageNo: d.voyageNo.trim(),
        portName: d.portName.trim(),
        terminalName: d.terminalName.trim(),
        dischargeDate: d.dischargeDate.trim(),
        deliveryOrderNo: d.deliveryOrderNo.trim(),
        gatePassNo: d.gatePassNo.trim(),
        portChargesBdt: d.portChargesBdt.toFixed(2),
        demurrageBdt: d.demurrageBdt.toFixed(2),
        detentionBdt: d.detentionBdt.toFixed(2),
        emptyReturnDate: d.emptyReturnDate.trim(),
        movementStatus: d.movementStatus,
      });

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'CREATE',
      module: 'port',
      resourceType: 'port_container',
      resourceId: created.id,
      ipAddress: req.ip || '',
      details: { containerNumber: created.containerNumber, terminalName: created.terminalName },
    });

    return res.status(201).json({ container: created });
  } catch (error) {
    console.error('Create port container failed:', error);
    return res.status(500).json({ error: 'Unable to register container.' });
  }
});

router.patch('/:id', requirePermission('jobs:edit'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const id = Number(req.params.id);
    const patchSchema = containerSchema.partial();
    const parsed = patchSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      return res.status(400).json({ error: 'Invalid container update request.' });
    }

    const [currentContainer] = await db.select().from(portContainers).where(and(eq(portContainers.id, id), eq(portContainers.tenantId, tenantId))).limit(1);
    if (!currentContainer) return res.status(404).json({ error: 'Container not found in your company.' });
    const d = parsed.data;
    if (d.jobId) {
      const [ownedJob] = await db.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.id, d.jobId), eq(jobs.tenantId, tenantId))).limit(1);
      if (!ownedJob) return res.status(400).json({ error: 'Selected job does not belong to your company.' });
    }
    if (d.containerNumber) {
      const [duplicate] = await db.select({ id: portContainers.id }).from(portContainers).where(and(eq(portContainers.tenantId, tenantId), sql`lower(trim(${portContainers.containerNumber})) = lower(trim(${d.containerNumber}))`)).limit(1);
      if (duplicate && duplicate.id !== id) return res.status(409).json({ error: 'This container number is already registered in your company.' });
    }
    const orderedStatuses = ['Arrived', 'Discharged', 'At Port Yard', 'DO Issued', 'Gate Out', 'Delivered', 'Empty Returned'];
    if (d.movementStatus && orderedStatuses.indexOf(d.movementStatus) < orderedStatuses.indexOf(currentContainer.movementStatus)) {
      return res.status(400).json({ error: 'Container movement cannot move backwards. Contact an administrator to correct an incorrectly recorded milestone.' });
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (d.jobId !== undefined) updates.jobId = d.jobId;
    if (d.containerNumber !== undefined) updates.containerNumber = d.containerNumber.trim().toUpperCase();
    if (d.containerSizeType !== undefined) updates.containerSizeType = d.containerSizeType.trim();
    if (d.shippingLine !== undefined) updates.shippingLine = d.shippingLine.trim();
    if (d.vesselName !== undefined) updates.vesselName = d.vesselName.trim();
    if (d.voyageNo !== undefined) updates.voyageNo = d.voyageNo.trim();
    if (d.portName !== undefined) updates.portName = d.portName.trim();
    if (d.terminalName !== undefined) updates.terminalName = d.terminalName.trim();
    if (d.dischargeDate !== undefined) updates.dischargeDate = d.dischargeDate;
    if (d.deliveryOrderNo !== undefined) updates.deliveryOrderNo = d.deliveryOrderNo.trim();
    if (d.gatePassNo !== undefined) updates.gatePassNo = d.gatePassNo.trim();
    if (d.portChargesBdt !== undefined) updates.portChargesBdt = d.portChargesBdt.toFixed(2);
    if (d.demurrageBdt !== undefined) updates.demurrageBdt = d.demurrageBdt.toFixed(2);
    if (d.detentionBdt !== undefined) updates.detentionBdt = d.detentionBdt.toFixed(2);
    if (d.emptyReturnDate !== undefined) updates.emptyReturnDate = d.emptyReturnDate;
    if (d.movementStatus !== undefined) updates.movementStatus = d.movementStatus;
    if (d.movementStatus === 'Empty Returned' && !currentContainer.emptyReturnDate && d.emptyReturnDate === undefined) {
      updates.emptyReturnDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    }

    const [updated] = await updateAndFetch(db, portContainers, and(eq(portContainers.id, id), eq(portContainers.tenantId, tenantId)), updates);

    if (!updated) {
      return res.status(404).json({ error: 'Container not found in your company.' });
    }

    await writeAuditLog({ tenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'UPDATE', module: 'port', resourceType: 'port_container', resourceId: updated.id, ipAddress: req.ip || '', details: { changedFields: Object.keys(d), from: currentContainer.movementStatus, to: updated.movementStatus } });

    return res.json({ container: updated });
  } catch (error) {
    console.error('Update container failed:', error);
    return res.status(500).json({ error: 'Unable to update container movement.' });
  }
});

export default router;
