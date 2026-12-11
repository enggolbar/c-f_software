import { Router } from 'express';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { auditLogs, clients, jobs, users } from '../../db/schema.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { resolveTenant } from '../middleware/tenant.ts';
import { requirePermission } from '../middleware/rbac.ts';
import { calculateJobProfit, round2 } from '../services/erp-logic.ts';

const router = Router();
router.use(requireAuth, resolveTenant);

// Tenant Dashboard KPIs & Financial Summary (computed from the MySQL ledger)
router.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;

    const tenantJobs = await db
      .select({
        id: jobs.id,
        jobNumber: jobs.jobNumber,
        jobType: jobs.jobType,
        portName: jobs.portName,
        status: jobs.status,
        serviceRevenueBdt: jobs.serviceRevenueBdt,
        recoverableExpensesBdt: jobs.recoverableExpensesBdt,
        directCostsBdt: jobs.directCostsBdt,
        etaDate: jobs.etaDate,
        clientName: clients.companyName,
        createdAt: jobs.createdAt,
      })
      .from(jobs)
      .innerJoin(clients, eq(jobs.clientId, clients.id))
      .where(eq(jobs.tenantId, tenantId))
      .orderBy(desc(jobs.createdAt));

    const tenantClients = await db
      .select({
        id: clients.id,
        companyName: clients.companyName,
        outstandingBalanceBdt: clients.outstandingBalanceBdt,
        advanceBalanceBdt: clients.advanceBalanceBdt,
        status: clients.status,
      })
      .from(clients)
      .where(and(eq(clients.tenantId, tenantId), isNull(clients.deletedAt)));

    const tenantUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.tenantId, tenantId));

    let importJobs = 0;
    let exportJobs = 0;
    let activeJobs = 0;
    let pendingClearance = 0;
    let releasedOrDelivered = 0;
    let totalServiceRevenueBdt = 0;
    let totalDirectCostsBdt = 0;
    let totalRecoverableBdt = 0;

    const statusCounts = new Map<string, number>();
    const portCounts = new Map<string, number>();

    for (const j of tenantJobs) {
      if (j.jobType === 'Import') importJobs += 1;
      else exportJobs += 1;

      if (j.status !== 'Closed' && j.status !== 'Delivered') activeJobs += 1;
      if (['Document Received', 'IGM Filed', 'BE Submitted', 'Customs Assessment'].includes(j.status)) {
        pendingClearance += 1;
      }
      if (['Port Release', 'Delivered', 'Closed'].includes(j.status)) {
        releasedOrDelivered += 1;
      }

      const profit = calculateJobProfit({
        serviceRevenueBdt: j.serviceRevenueBdt,
        recoverableExpensesBdt: j.recoverableExpensesBdt,
        directCostsBdt: j.directCostsBdt,
      });

      totalServiceRevenueBdt += profit.serviceRevenueBdt;
      totalDirectCostsBdt += profit.directCostsBdt;
      totalRecoverableBdt += profit.recoverableExpensesBdt;

      statusCounts.set(j.status, (statusCounts.get(j.status) || 0) + 1);
      portCounts.set(j.portName, (portCounts.get(j.portName) || 0) + 1);
    }

    const totalReceivablesBdt = round2(
      tenantClients.reduce((acc, c) => acc + (Number(c.outstandingBalanceBdt) || 0), 0)
    );
    const totalAdvancesBdt = round2(
      tenantClients.reduce((acc, c) => acc + (Number(c.advanceBalanceBdt) || 0), 0)
    );
    const netProfitBdt = round2(totalServiceRevenueBdt - totalDirectCostsBdt);
    const todayDhaka = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
    const deadlineEnd = new Date(`${todayDhaka}T00:00:00+06:00`);
    deadlineEnd.setDate(deadlineEnd.getDate() + 14);
    const deadlineEndDate = deadlineEnd.toISOString().slice(0, 10);
    const upcomingDeadlines = tenantJobs
      .filter((job) => job.etaDate && job.status !== 'Closed' && job.status !== 'Delivered' && job.etaDate <= deadlineEndDate)
      .sort((a, b) => a.etaDate.localeCompare(b.etaDate))
      .slice(0, 8)
      .map((job) => ({ jobNumber: job.jobNumber, jobType: job.jobType, clientName: job.clientName, status: job.status, etaDate: job.etaDate }));
    const topOutstandingClients = [...tenantClients]
      .filter((client) => Number(client.outstandingBalanceBdt) > 0)
      .sort((a, b) => Number(b.outstandingBalanceBdt) - Number(a.outstandingBalanceBdt))
      .slice(0, 5)
      .map((client) => ({ id: client.id, companyName: client.companyName, outstandingBalanceBdt: Number(client.outstandingBalanceBdt), advanceBalanceBdt: Number(client.advanceBalanceBdt) }));

    // Chart data: Job-wise revenue vs direct cost & profit
    const jobFinancialChart = tenantJobs.slice(0, 8).map((j) => {
      const p = calculateJobProfit({
        serviceRevenueBdt: j.serviceRevenueBdt,
        recoverableExpensesBdt: j.recoverableExpensesBdt,
        directCostsBdt: j.directCostsBdt,
      });
      return {
        jobNumber: j.jobNumber,
        revenue: p.serviceRevenueBdt,
        directCost: p.directCostsBdt,
        netProfit: p.netProfitBdt,
      };
    });

    return res.json({
      kpis: {
        totalJobs: tenantJobs.length,
        importJobs,
        exportJobs,
        activeJobs,
        pendingClearance,
        releasedOrDelivered,
        activeClients: tenantClients.filter((c) => c.status === 'active').length,
        totalUsers: tenantUsers.length,
        totalServiceRevenueBdt: round2(totalServiceRevenueBdt),
        totalDirectCostsBdt: round2(totalDirectCostsBdt),
        netProfitBdt,
        totalRecoverableBdt: round2(totalRecoverableBdt),
        totalReceivablesBdt,
        totalAdvancesBdt,
      },
      statusDistribution: Array.from(statusCounts.entries()).map(([status, count]) => ({
        status,
        count,
      })),
      portDistribution: Array.from(portCounts.entries()).map(([port, count]) => ({
        port,
        count,
      })),
      jobFinancialChart,
      upcomingDeadlines,
      topOutstandingClients,
      recentJobs: tenantJobs.slice(0, 5),
    });
  } catch (error) {
    console.error('Dashboard aggregation failed:', error);
    return res.status(500).json({ error: 'Unable to load dashboard metrics.' });
  }
});

// Audit Logs (tenant-scoped for company admins/auditors; optional global view for Super Admin)
router.get('/audit-logs', requirePermission('audit:view'), async (req: AuthRequest, res) => {
  try {
    const tenantId = req.activeTenantId!;
    const scope = String(req.query.scope || 'tenant');
    const actionFilter = String(req.query.action || '').trim();

    const conditions = [];
    if (!(scope === 'global' && req.authUser!.isSuperAdmin)) {
      conditions.push(eq(auditLogs.tenantId, tenantId));
    }
    if (actionFilter && actionFilter !== 'all') {
      conditions.push(eq(auditLogs.action, actionFilter));
    }

    const logs =
      conditions.length > 0
        ? await db
            .select()
            .from(auditLogs)
            .where(and(...conditions))
            .orderBy(desc(auditLogs.createdAt))
            .limit(100)
        : await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100);

    return res.json({ logs });
  } catch (error) {
    console.error('Audit logs fetch failed:', error);
    return res.status(500).json({ error: 'Unable to load audit logs.' });
  }
});

export default router;
