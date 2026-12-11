import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db, jobs, clients, customsDeclarations, portContainers, transportTrips, supplierBills } from '../../database/index.ts';
import { AuthRequest, requireAuth, resolveTenant } from '../../middleware/index.ts';
import { hasPermission } from '../../../../src/server/services/erp-logic.ts';
import { round2 } from '../../../../src/server/services/erp-logic.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

router.get('/', async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    if (!hasPermission(req.userPermissions || new Set(), req.authUser!.isSuperAdmin, 'jobs:view')) {
      return res.status(403).json({ error: 'Access denied: jobs:view permission is required.' });
    }
    const canViewCustoms = hasPermission(req.userPermissions || new Set(), req.authUser!.isSuperAdmin, 'customs:view');
    const canViewBills = hasPermission(req.userPermissions || new Set(), req.authUser!.isSuperAdmin, 'billing:view');
    const [jobRows, declarationRows, containerRows, tripRows, billRows] = await Promise.all([
      db.select({ id: jobs.id, jobNumber: jobs.jobNumber, jobType: jobs.jobType, clientName: clients.companyName, status: jobs.status, serviceRevenueBdt: jobs.serviceRevenueBdt, recoverableExpensesBdt: jobs.recoverableExpensesBdt, directCostsBdt: jobs.directCostsBdt, etaDate: jobs.etaDate, createdAt: jobs.createdAt })
        .from(jobs).innerJoin(clients, eq(jobs.clientId, clients.id)).where(eq(jobs.tenantId, tenantId)).orderBy(desc(jobs.createdAt)),
      canViewCustoms ? db.select({ id: customsDeclarations.id, jobId: customsDeclarations.jobId, declarationType: customsDeclarations.declarationType, beNumber: customsDeclarations.beNumber, totalDutyTaxBdt: customsDeclarations.totalDutyTaxBdt, customsDutyBdt: customsDeclarations.customsDutyBdt, regulatoryDutyBdt: customsDeclarations.regulatoryDutyBdt, supplementaryDutyBdt: customsDeclarations.supplementaryDutyBdt, vatBdt: customsDeclarations.vatBdt, advanceTaxBdt: customsDeclarations.advanceTaxBdt, aitBdt: customsDeclarations.aitBdt, assessmentStatus: customsDeclarations.assessmentStatus, paymentChallanRef: customsDeclarations.paymentChallanRef }).from(customsDeclarations).where(eq(customsDeclarations.tenantId, tenantId)) : Promise.resolve([]),
      db.select({ id: portContainers.id, jobId: portContainers.jobId, containerNumber: portContainers.containerNumber, portName: portContainers.portName, portChargesBdt: portContainers.portChargesBdt, demurrageBdt: portContainers.demurrageBdt, detentionBdt: portContainers.detentionBdt, movementStatus: portContainers.movementStatus }).from(portContainers).where(eq(portContainers.tenantId, tenantId)),
      db.select({ id: transportTrips.id, jobId: transportTrips.jobId, challanNumber: transportTrips.challanNumber, transporterName: transportTrips.transporterName, status: transportTrips.status, tripRentBdt: transportTrips.tripRentBdt, fuelTollExpenseBdt: transportTrips.fuelTollExpenseBdt, driverExpenseBdt: transportTrips.driverExpenseBdt }).from(transportTrips).where(eq(transportTrips.tenantId, tenantId)),
      canViewBills ? db.select({ id: supplierBills.id, jobId: supplierBills.jobId, billNumber: supplierBills.billNumber, supplierName: supplierBills.supplierName, expenseAccountName: supplierBills.expenseAccountName, billDate: supplierBills.billDate, netAmountBdt: supplierBills.netAmountBdt, vatAmountBdt: supplierBills.vatAmountBdt, totalAmountBdt: supplierBills.totalAmountBdt, status: supplierBills.status }).from(supplierBills).where(eq(supplierBills.tenantId, tenantId)) : Promise.resolve([]),
    ]);

    const costs = jobRows.map((job) => {
      const customs = declarationRows.filter((item) => item.jobId === job.id);
      const containers = containerRows.filter((item) => item.jobId === job.id);
      const trips = tripRows.filter((item) => item.jobId === job.id);
      const bills = billRows.filter((item) => item.jobId === job.id);
      const assessedDuty = round2(customs.reduce((sum, item) => sum + Number(item.totalDutyTaxBdt), 0));
      const portAndContainerCharges = round2(containers.reduce((sum, item) => sum + Number(item.portChargesBdt) + Number(item.demurrageBdt) + Number(item.detentionBdt), 0));
      const transportCharges = round2(trips.reduce((sum, item) => sum + Number(item.tripRentBdt) + Number(item.fuelTollExpenseBdt) + Number(item.driverExpenseBdt), 0));
      const directCost = Number(job.directCostsBdt);
      return {
        ...job,
        serviceRevenueBdt: Number(job.serviceRevenueBdt),
        recoverableExpensesBdt: Number(job.recoverableExpensesBdt),
        directCostsBdt: directCost,
        netJobProfitBdt: round2(Number(job.serviceRevenueBdt) - directCost),
        profitMarginPct: Number(job.serviceRevenueBdt) > 0 ? round2((Number(job.serviceRevenueBdt) - directCost) / Number(job.serviceRevenueBdt) * 100) : 0,
        assessedDutyBdt: assessedDuty,
        portAndContainerChargesBdt: portAndContainerCharges,
        transportChargesBdt: transportCharges,
        customs: canViewCustoms ? customs : [],
        containers,
        trips,
        supplierBills: canViewBills ? bills : [],
        dataAccess: { customs: canViewCustoms, supplierBills: canViewBills },
      };
    });
    return res.json({ costs });
  } catch (error) {
    console.error('Load shipment cost sheets failed:', error);
    return res.status(500).json({ error: 'Unable to load shipment cost sheets.' });
  }
});

export default router;
