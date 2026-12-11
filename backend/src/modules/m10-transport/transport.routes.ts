import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, transportTrips, jobs, clients, insertAndFetch, updateAndFetch } from '../../database/index.ts';
import { AuthRequest, requireAuth, resolveTenant, requirePermission } from '../../middleware/index.ts';
import { writeAuditLog } from '../../utils/index.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

const tripSchema = z.object({
  jobId: z.coerce.number().int().positive(),
  challanNumber: z.string().min(2).max(60),
  transporterName: z.string().min(2).max(160),
  vehicleRegNo: z.string().min(2).max(60),
  driverName: z.string().min(2).max(120),
  driverPhone: z.string().max(40).optional().default(''),
  pickupLocation: z.string().min(2).max(160).default('Chattogram Port NCT Gate'),
  deliveryLocation: z.string().min(2).max(200),
  tripRentBdt: z.coerce.number().min(0).default(0),
  fuelTollExpenseBdt: z.coerce.number().min(0).default(0),
  driverExpenseBdt: z.coerce.number().min(0).default(0),
  status: z.enum(['Scheduled', 'Dispatched', 'In Transit', 'Delivered']).default('Scheduled'),
  dispatchDate: z.string().date().or(z.literal('')).optional().default(''),
  deliveryDate: z.string().date().or(z.literal('')).optional().default(''),
});

router.get('/', requirePermission('jobs:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const rows = await db
      .select({
        id: transportTrips.id,
        jobId: transportTrips.jobId,
        jobNumber: jobs.jobNumber,
        clientName: clients.companyName,
        challanNumber: transportTrips.challanNumber,
        transporterName: transportTrips.transporterName,
        vehicleRegNo: transportTrips.vehicleRegNo,
        driverName: transportTrips.driverName,
        driverPhone: transportTrips.driverPhone,
        pickupLocation: transportTrips.pickupLocation,
        deliveryLocation: transportTrips.deliveryLocation,
        tripRentBdt: transportTrips.tripRentBdt,
        fuelTollExpenseBdt: transportTrips.fuelTollExpenseBdt,
        driverExpenseBdt: transportTrips.driverExpenseBdt,
        status: transportTrips.status,
        dispatchDate: transportTrips.dispatchDate,
        deliveryDate: transportTrips.deliveryDate,
      })
      .from(transportTrips)
      .innerJoin(jobs, eq(transportTrips.jobId, jobs.id))
      .innerJoin(clients, eq(jobs.clientId, clients.id))
      .where(eq(transportTrips.tenantId, tenantId))
      .orderBy(desc(transportTrips.createdAt));

    return res.json({ trips: rows });
  } catch (error) {
    console.error('List transport trips failed:', error);
    return res.status(500).json({ error: 'Unable to load transport trips.' });
  }
});

router.post('/', requirePermission('jobs:create'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const parsed = tripSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trip details.' });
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
    const [duplicate] = await db.select({ id: transportTrips.id }).from(transportTrips).where(and(eq(transportTrips.tenantId, tenantId), sql`lower(trim(${transportTrips.challanNumber})) = lower(trim(${d.challanNumber}))`)).limit(1);
    if (duplicate) return res.status(409).json({ error: 'This delivery challan number is already registered in your company.' });

    const [created] = await insertAndFetch(db, transportTrips, {
        tenantId,
        jobId: d.jobId,
        challanNumber: d.challanNumber.trim().toUpperCase(),
        transporterName: d.transporterName.trim(),
        vehicleRegNo: d.vehicleRegNo.trim().toUpperCase(),
        driverName: d.driverName.trim(),
        driverPhone: d.driverPhone.trim(),
        pickupLocation: d.pickupLocation.trim(),
        deliveryLocation: d.deliveryLocation.trim(),
        tripRentBdt: d.tripRentBdt.toFixed(2),
        fuelTollExpenseBdt: d.fuelTollExpenseBdt.toFixed(2),
        driverExpenseBdt: d.driverExpenseBdt.toFixed(2),
        status: d.status,
        dispatchDate: d.dispatchDate.trim(),
        deliveryDate: d.deliveryDate.trim(),
      });

    await writeAuditLog({
      tenantId,
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      action: 'CREATE',
      module: 'transport',
      resourceType: 'transport_trip',
      resourceId: created.id,
      ipAddress: req.ip || '',
      details: { challanNumber: created.challanNumber, vehicleRegNo: created.vehicleRegNo },
    });

    return res.status(201).json({ trip: created });
  } catch (error) {
    console.error('Create trip failed:', error);
    return res.status(500).json({ error: 'Unable to dispatch transport trip.' });
  }
});

router.patch('/:id', requirePermission('jobs:edit'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const id = Number(req.params.id);
    const parsed = tripSchema.partial().safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) return res.status(400).json({ error: parsed.success ? 'Invalid trip ID.' : parsed.error.issues[0]?.message || 'Invalid trip update.' });
    const [current] = await db.select().from(transportTrips).where(and(eq(transportTrips.id, id), eq(transportTrips.tenantId, tenantId))).limit(1);
    if (!current) return res.status(404).json({ error: 'Transport trip not found in your company.' });
    const d = parsed.data;
    if (d.jobId) {
      const [ownedJob] = await db.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.id, d.jobId), eq(jobs.tenantId, tenantId))).limit(1);
      if (!ownedJob) return res.status(400).json({ error: 'Selected job does not belong to your company.' });
    }
    if (d.challanNumber) {
      const [duplicate] = await db.select({ id: transportTrips.id }).from(transportTrips).where(and(eq(transportTrips.tenantId, tenantId), sql`lower(trim(${transportTrips.challanNumber})) = lower(trim(${d.challanNumber}))`)).limit(1);
      if (duplicate && duplicate.id !== id) return res.status(409).json({ error: 'This delivery challan number is already registered in your company.' });
    }
    const orderedStatuses = ['Scheduled', 'Dispatched', 'In Transit', 'Delivered'];
    if (d.status && orderedStatuses.indexOf(d.status) < orderedStatuses.indexOf(current.status)) return res.status(400).json({ error: 'Trip status cannot move backwards.' });
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (d.jobId !== undefined) updates.jobId = d.jobId;
    if (d.challanNumber !== undefined) updates.challanNumber = d.challanNumber.trim().toUpperCase();
    if (d.transporterName !== undefined) updates.transporterName = d.transporterName.trim();
    if (d.vehicleRegNo !== undefined) updates.vehicleRegNo = d.vehicleRegNo.trim().toUpperCase();
    if (d.driverName !== undefined) updates.driverName = d.driverName.trim();
    if (d.driverPhone !== undefined) updates.driverPhone = d.driverPhone.trim();
    if (d.pickupLocation !== undefined) updates.pickupLocation = d.pickupLocation.trim();
    if (d.deliveryLocation !== undefined) updates.deliveryLocation = d.deliveryLocation.trim();
    if (d.tripRentBdt !== undefined) updates.tripRentBdt = d.tripRentBdt.toFixed(2);
    if (d.fuelTollExpenseBdt !== undefined) updates.fuelTollExpenseBdt = d.fuelTollExpenseBdt.toFixed(2);
    if (d.driverExpenseBdt !== undefined) updates.driverExpenseBdt = d.driverExpenseBdt.toFixed(2);
    if (d.status !== undefined) {
      updates.status = d.status;
      const todayDhaka = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      if (d.status !== 'Scheduled' && !current.dispatchDate && !d.dispatchDate) updates.dispatchDate = todayDhaka;
      if (d.status === 'Delivered' && !current.deliveryDate && !d.deliveryDate) updates.deliveryDate = todayDhaka;
    }
    if (d.dispatchDate !== undefined) updates.dispatchDate = d.dispatchDate;
    if (d.deliveryDate !== undefined) updates.deliveryDate = d.deliveryDate;
    const [updated] = await updateAndFetch(db, transportTrips, and(eq(transportTrips.id, id), eq(transportTrips.tenantId, tenantId)), updates);
    await writeAuditLog({ tenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'UPDATE', module: 'transport', resourceType: 'transport_trip', resourceId: id, ipAddress: req.ip || '', details: { changedFields: Object.keys(d), from: current.status, to: updated.status } });
    return res.json({ trip: updated });
  } catch (error) {
    console.error('Update transport trip failed:', error);
    return res.status(500).json({ error: 'Unable to update transport trip.' });
  }
});

router.patch('/:id/status', requirePermission('jobs:edit'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const id = Number(req.params.id);
    const statusParsed = z.enum(['Scheduled', 'Dispatched', 'In Transit', 'Delivered']).safeParse(req.body?.status);
    if (!Number.isInteger(id) || id <= 0 || !statusParsed.success) {
      return res.status(400).json({ error: 'Invalid trip status.' });
    }

    const [currentTrip] = await db.select().from(transportTrips).where(and(eq(transportTrips.id, id), eq(transportTrips.tenantId, tenantId))).limit(1);
    if (!currentTrip) return res.status(404).json({ error: 'Transport trip not found in your company.' });
    const orderedStatuses = ['Scheduled', 'Dispatched', 'In Transit', 'Delivered'];
    if (orderedStatuses.indexOf(statusParsed.data) < orderedStatuses.indexOf(currentTrip.status)) {
      return res.status(400).json({ error: 'Trip status cannot move backwards. Contact an administrator to correct an incorrectly recorded milestone.' });
    }
    const todayDhaka = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

    const [updated] = await updateAndFetch(db, transportTrips, and(eq(transportTrips.id, id), eq(transportTrips.tenantId, tenantId)), {
        status: statusParsed.data,
        dispatchDate: statusParsed.data !== 'Scheduled' && !currentTrip.dispatchDate ? todayDhaka : undefined,
        deliveryDate:
          statusParsed.data === 'Delivered' ? (currentTrip.deliveryDate || todayDhaka) : undefined,
        updatedAt: new Date(),
      });

    if (!updated) {
      return res.status(404).json({ error: 'Transport trip not found in your company.' });
    }
    await writeAuditLog({ tenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'WORKFLOW_STATUS_CHANGED', module: 'transport', resourceType: 'transport_trip', resourceId: updated.id, ipAddress: req.ip || '', details: { from: currentTrip.status, to: updated.status } });
    return res.json({ trip: updated });
  } catch (error) {
    console.error('Update trip status failed:', error);
    return res.status(500).json({ error: 'Unable to update trip status.' });
  }
});

export default router;
