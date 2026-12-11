import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, insertAndFetch, updateAndFetch, deleteAndFetch } from '../../db/index.ts';
import { workflowRecords } from '../../db/schema.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { resolveTenant } from '../middleware/tenant.ts';
import { hasPermission } from '../services/erp-logic.ts';
import { writeAuditLog } from '../lib/audit.ts';

const router = Router();
router.use(requireAuth, resolveTenant);
const keySchema = z.string().min(1).max(180).regex(/^[a-zA-Z0-9 _&()/.-]+$/);
const dataSchema = z.record(z.string().max(80), z.unknown()).refine((data) => JSON.stringify(data).length <= 20000);
const taskApprovalSchema = z.object({ decision: z.enum(['Approved', 'Rejected']), comment: z.string().trim().max(500).optional().default('') });
const hrApprovalSchema = z.object({ decision: z.enum(['Approved', 'Rejected']), comment: z.string().trim().max(500).optional().default('') });

function permissionForModule(moduleKey: string) {
  const key = moduleKey.toLowerCase();
  if (/branch/.test(key)) return 'users:view';
  if (/employee|human resources|attendance|payroll|leave|performance|duty assignment/.test(key)) return 'jobs:view';
  if (/client|importer|exporter/.test(key)) return 'clients:view';
  if (/custom|document|bill of entry|bill of export|hs code|exp form|shipping bill/.test(key)) return 'customs:view';
  if (/account|ledger|cash|bank|receivable|payable|collection|advance|money receipt|voucher|reconciliation|profit|balance sheet/.test(key)) return 'accounting:view';
  if (/cost|duty|tax|charge/.test(key)) return 'jobs:view';
  if (/billing|invoice|expense|vendor|supplier|shipping line|freight forwarder/.test(key)) return 'billing:view';
  if (/report|analytics|business overview|summary|outstanding|recent transactions/.test(key)) return 'reports:view';
  if (/settings|configuration|financial year|currency|branding|backup|database|company profile|office information/.test(key)) return 'company:view';
  if (/user|role|permission|login history|audit log/.test(key)) return 'users:view';
  return 'jobs:view';
}

function canAccessModule(req: AuthRequest, moduleKey: string, action: 'view' | 'create' | 'edit' | 'delete' = 'view') {
  const viewPermission = permissionForModule(moduleKey);
  const requiredPermission = viewPermission.replace(/:view$/, `:${action}`);
  return !!req.authUser && hasPermission(req.userPermissions || new Set(), req.authUser.isSuperAdmin, requiredPermission);
}

async function validateHrRecord(tenantId: number, moduleKey: string, data: Record<string, unknown>, excludeId?: number) {
  const isHr = ['Employee Information', 'Employee Attendance', 'Duty Assignment', 'Salary & Payroll', 'Employee Advances', 'Leave Management', 'Performance & Task Tracking'].includes(moduleKey);
  if (!isHr) return null;
  const number = (key: string) => Number(data[key] ?? 0);
  const validDate = (value: unknown) => {
    const date = String(value || '');
    return /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(new Date(`${date}T00:00:00Z`).getTime()) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
  };

  if (moduleKey === 'Employee Information' && (!String(data.title || '').trim() || !String(data.employeeCode || '').trim())) return { status: 400, error: 'Employee name and employee ID are required.' };
  if (['Employee Attendance', 'Duty Assignment', 'Salary & Payroll', 'Employee Advances', 'Leave Management', 'Performance & Task Tracking'].includes(moduleKey)) {
    const employeeId = Number(data.employeeRef);
    if (!Number.isInteger(employeeId) || employeeId < 1) return { status: 400, error: 'Select a valid employee for this HR record.' };
    const [employee] = await db.select({ id: workflowRecords.id }).from(workflowRecords).where(and(eq(workflowRecords.id, employeeId), eq(workflowRecords.tenantId, tenantId), eq(workflowRecords.moduleKey, 'Employee Information'))).limit(1);
    if (!employee) return { status: 400, error: 'The selected employee does not exist in this company workspace.' };
  }

  if (moduleKey === 'Employee Attendance') {
    if (!validDate(data.date)) return { status: 400, error: 'Attendance requires a valid date.' };
    if ((data.checkIn && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(data.checkIn))) || (data.checkOut && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(data.checkOut)))) return { status: 400, error: 'Attendance times must use valid 24-hour HH:MM values.' };
    if (data.checkIn && data.checkOut && String(data.checkOut) <= String(data.checkIn)) return { status: 400, error: 'Check-out time must be later than check-in time.' };
  }
  if (moduleKey === 'Salary & Payroll') {
    const expectedNet = Math.max(0, number('basicBdt') + number('allowanceBdt') - number('deductionBdt'));
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(data.period || '')) || number('basicBdt') <= 0 || number('allowanceBdt') < 0 || number('deductionBdt') < 0 || number('netBdt') <= 0 || Math.abs(number('netBdt') - expectedNet) > 0.01) return { status: 400, error: 'Payroll requires a valid month and non-negative salary components with a matching positive net pay.' };
  }
  if (moduleKey === 'Employee Advances' && (number('amountBdt') <= 0 || !['Requested', 'Rejected'].includes(String(data.status)))) return { status: 400, error: 'An employee advance request requires a positive amount and Requested status.' };
  if (moduleKey === 'Leave Management' && (!validDate(data.startDate) || !validDate(data.endDate) || String(data.endDate) < String(data.startDate) || number('days') <= 0 || data.approvalStatus !== 'Pending')) return { status: 400, error: 'Leave requests require a valid date range, positive working days and Pending approval status.' };
  if (moduleKey === 'Duty Assignment' && (!String(data.title || '').trim() || !validDate(data.assignedDate) || (data.deadline && (!validDate(data.deadline) || String(data.deadline) < String(data.assignedDate))))) return { status: 400, error: 'Duty assignments require a title and valid assignment date; the due date cannot precede assignment.' };
  if (moduleKey === 'Performance & Task Tracking' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(data.period || ''))) return { status: 400, error: 'Performance records require a valid review month.' };

  const rows = await db.select({ id: workflowRecords.id, data: workflowRecords.data }).from(workflowRecords).where(and(eq(workflowRecords.tenantId, tenantId), eq(workflowRecords.moduleKey, moduleKey)));
  const duplicate = rows.find((row) => row.id !== excludeId && (moduleKey === 'Employee Information'
    ? String(row.data.employeeCode || '').toLowerCase() === String(data.employeeCode || '').trim().toLowerCase()
    : moduleKey === 'Employee Attendance'
      ? String(row.data.employeeRef) === String(data.employeeRef) && row.data.date === data.date
      : moduleKey === 'Salary & Payroll'
        ? String(row.data.employeeRef) === String(data.employeeRef) && row.data.period === data.period
        : false));
  if (duplicate) return { status: 409, error: moduleKey === 'Employee Information' ? 'Employee ID already exists in this company.' : moduleKey === 'Employee Attendance' ? 'Attendance has already been recorded for this employee and date.' : 'Payroll for this employee and month already exists.' };
  return null;
}

router.get('/', async (req: AuthRequest, res) => {
  const key = keySchema.safeParse(req.query.module);
  if (!key.success) return res.status(400).json({ error: 'A valid module key is required.' });
  if (!canAccessModule(req, key.data)) return res.status(403).json({ error: 'You do not have access to this module.' });
  const records = await db.select().from(workflowRecords).where(and(eq(workflowRecords.tenantId, req.activeTenantId!), eq(workflowRecords.moduleKey, key.data))).orderBy(desc(workflowRecords.createdAt));
  res.json({ records });
});

router.post('/', async (req: AuthRequest, res) => {
  const parsed = z.object({ moduleKey: keySchema, data: dataSchema }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Valid module data is required.' });
  if (!canAccessModule(req, parsed.data.moduleKey, 'create')) return res.status(403).json({ error: 'You do not have permission to create records in this module.' });
  const hrError = await validateHrRecord(req.activeTenantId!, parsed.data.moduleKey, parsed.data.data as Record<string, unknown>);
  if (hrError) return res.status(hrError.status).json({ error: hrError.error });
  if (parsed.data.moduleKey === 'Employee Advances' && (parsed.data.data.status !== 'Requested' || Number(parsed.data.data.amountBdt) <= 0 || !parsed.data.data.employeeRef)) return res.status(400).json({ error: 'New employee advance requests must include an employee, a positive amount and Requested status.' });
  if (parsed.data.moduleKey === 'Salary & Payroll' && (parsed.data.data.paymentStatus !== 'Draft' || !parsed.data.data.employeeRef || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(parsed.data.data.period || '')) || Number(parsed.data.data.netBdt) <= 0)) return res.status(400).json({ error: 'New payroll records require an employee, valid month, positive net pay and Draft status. Use the payroll approval action before payment.' });
  if (parsed.data.moduleKey === 'Leave Management' && (parsed.data.data.approvalStatus !== 'Pending' || !parsed.data.data.employeeRef || !parsed.data.data.startDate || !parsed.data.data.endDate)) return res.status(400).json({ error: 'New leave requests require an employee, dates and Pending status.' });
  if (parsed.data.moduleKey === 'Task & Workflow Management' && parsed.data.data.approvalRequired === 'Yes' && parsed.data.data.approvalStatus !== 'Pending') return res.status(400).json({ error: 'A task requiring approval must start in Pending approval status.' });
  if (parsed.data.moduleKey === 'Task & Workflow Management' && parsed.data.data.approvalRequired === 'Yes' && parsed.data.data.status === 'Completed') return res.status(400).json({ error: 'A task requiring approval cannot start as completed.' });
  if (parsed.data.moduleKey === 'Salary & Payroll') {
    const existingPayroll = await db.select({ data: workflowRecords.data }).from(workflowRecords).where(and(eq(workflowRecords.tenantId, req.activeTenantId!), eq(workflowRecords.moduleKey, 'Salary & Payroll')));
    if (existingPayroll.some((row) => row.data.employeeRef === parsed.data.data.employeeRef && row.data.period === parsed.data.data.period)) return res.status(409).json({ error: 'Payroll for this employee and month already exists.' });
  }
  const [record] = await insertAndFetch(db, workflowRecords, { tenantId: req.activeTenantId!, moduleKey: parsed.data.moduleKey, data: parsed.data.data, createdBy: req.authUser!.id });
  await writeAuditLog({ tenantId: req.activeTenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'CREATE', module: 'workspace', resourceType: parsed.data.moduleKey, resourceId: record.id, ipAddress: req.ip || '' });
  res.status(201).json({ record });
});

router.patch('/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = dataSchema.safeParse(req.body?.data);
  if (!Number.isInteger(id) || id < 1 || !parsed.success) return res.status(400).json({ error: 'Valid record data is required.' });
  const [recordType] = await db.select({ moduleKey: workflowRecords.moduleKey }).from(workflowRecords).where(and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, req.activeTenantId!))).limit(1);
  if (!recordType) return res.status(404).json({ error: 'Record not found.' });
  const hrError = await validateHrRecord(req.activeTenantId!, recordType.moduleKey, parsed.data as Record<string, unknown>, id);
  if (hrError) return res.status(hrError.status).json({ error: hrError.error });
  let record;
  try {
    record = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(workflowRecords).where(and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, req.activeTenantId!))).for('update').limit(1);
      if (!existing) return null;
      if (!canAccessModule(req, existing.moduleKey, 'edit')) throw Object.assign(new Error('You do not have permission to edit records in this module.'), { status: 403 });
      const priorData = existing.data as Record<string, unknown>;
      if (existing.moduleKey === 'Salary & Payroll' && ['Approved', 'Paid'].includes(String(priorData.paymentStatus))) throw Object.assign(new Error('Approved or paid payroll records are locked. Use the payment workflow to post them.'), { status: 409 });
      if (existing.moduleKey === 'Salary & Payroll' && parsed.data.paymentStatus !== 'Draft') throw Object.assign(new Error('Payroll approval state can only be changed with the dedicated approval action.'), { status: 409 });
      if (existing.moduleKey === 'Leave Management' && priorData.approvalStatus !== 'Pending') throw Object.assign(new Error('Decided leave requests are locked.'), { status: 409 });
      if (existing.moduleKey === 'Leave Management' && parsed.data.approvalStatus !== priorData.approvalStatus) throw Object.assign(new Error('Leave approval state can only be changed with the dedicated decision action.'), { status: 409 });
      if (existing.moduleKey === 'Employee Advances') {
        if (['Approved', 'Disbursed', 'Partially Recovered', 'Recovered'].includes(String(priorData.status))) throw Object.assign(new Error('Approved or disbursed advance records are locked. Use the approval, disbursement and recovery actions.'), { status: 409 });
        if (parsed.data.status === 'Approved') throw Object.assign(new Error('Approve an employee advance using the dedicated approval action.'), { status: 409 });
      }
      if (existing.moduleKey === 'Task & Workflow Management' && (parsed.data.approvalRequired !== priorData.approvalRequired || parsed.data.approvalStatus !== priorData.approvalStatus)) throw Object.assign(new Error('Task approval state can only be changed with the approval action.'), { status: 409 });
      if (existing.moduleKey === 'Task & Workflow Management' && priorData.approvalRequired === 'Yes' && priorData.approvalStatus !== 'Approved' && parsed.data.status === 'Completed') throw Object.assign(new Error('A task requiring approval cannot be completed until an approver records approval.'), { status: 409 });
      const [updated] = await updateAndFetch(tx, workflowRecords, and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, req.activeTenantId!)), { data: parsed.data, updatedAt: new Date() });
      return updated;
    });
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status) return res.status(status).json({ error: error instanceof Error ? error.message : 'Unable to update record.' });
    throw error;
  }
  if (!record) return res.status(404).json({ error: 'Record not found.' });
  await writeAuditLog({ tenantId: req.activeTenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'UPDATE', module: 'workspace', resourceType: record.moduleKey, resourceId: record.id, ipAddress: req.ip || '' });
  res.json({ record });
});

router.patch('/:id/task-approval', async (req: AuthRequest, res) => {
  const id = Number(req.params.id); const parsed = taskApprovalSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id < 1 || !parsed.success) return res.status(400).json({ error: 'Choose an approval decision and provide a valid task ID.' });
  if (!canAccessModule(req, 'Task & Workflow Management', 'edit')) return res.status(403).json({ error: 'You do not have permission to approve tasks.' });
  let record;
  try {
    record = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(workflowRecords).where(and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, req.activeTenantId!), eq(workflowRecords.moduleKey, 'Task & Workflow Management'))).for('update').limit(1);
      if (!existing) return null;
      const prior = existing.data as Record<string, unknown>;
      if (prior.approvalRequired !== 'Yes' || prior.approvalStatus !== 'Pending') throw Object.assign(new Error('Only tasks awaiting approval can receive a decision.'), { status: 409 });
      const actor = req.authUser!.fullName || req.authUser!.email;
      const at = new Date().toISOString();
      const history = Array.isArray(prior.activityHistory) ? prior.activityHistory : [];
      const nextData = { ...prior, approvalStatus: parsed.data.decision, approvalDecisionBy: actor, approvalDecisionAt: at, approvalComment: parsed.data.comment, activityHistory: [...history, { action: `Approval ${parsed.data.decision.toLowerCase()}`, actor, at, detail: parsed.data.comment }] };
      const [updated] = await updateAndFetch(tx, workflowRecords, and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, req.activeTenantId!)), { data: nextData, updatedAt: new Date() });
      return updated;
    });
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status) return res.status(status).json({ error: error instanceof Error ? error.message : 'Unable to record task approval.' });
    throw error;
  }
  if (!record) return res.status(404).json({ error: 'Task not found.' });
  await writeAuditLog({ tenantId: req.activeTenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: `TASK_${parsed.data.decision.toUpperCase()}`, module: 'tasks', resourceType: 'task', resourceId: id, ipAddress: req.ip || '', details: { comment: parsed.data.comment } });
  return res.json({ record });
});

router.patch('/:id/hr-approval', async (req: AuthRequest, res) => {
  const id = Number(req.params.id); const parsed = hrApprovalSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id < 1 || !parsed.success) return res.status(400).json({ error: 'Choose a valid HR approval decision.' });
  let record;
  try {
    record = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(workflowRecords).where(and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, req.activeTenantId!))).for('update').limit(1);
      if (!existing) return null;
      if (!['Salary & Payroll', 'Leave Management'].includes(existing.moduleKey)) throw Object.assign(new Error('This HR record does not support approval decisions.'), { status: 400 });
      if (!canAccessModule(req, existing.moduleKey, 'edit')) throw Object.assign(new Error('You do not have permission to approve this HR record.'), { status: 403 });
      const prior = existing.data as Record<string, unknown>;
      const statusKey = existing.moduleKey === 'Salary & Payroll' ? 'paymentStatus' : 'approvalStatus';
      const waitingStatus = existing.moduleKey === 'Salary & Payroll' ? 'Draft' : 'Pending';
      if (prior[statusKey] !== waitingStatus) throw Object.assign(new Error('Only pending HR records can receive an approval decision.'), { status: 409 });
      const actor = req.authUser!.fullName || req.authUser!.email; const at = new Date().toISOString();
      const nextData = { ...prior, [statusKey]: parsed.data.decision, approvalDecisionBy: actor, approvalDecisionAt: at, approvalComment: parsed.data.comment };
      const [updated] = await updateAndFetch(tx, workflowRecords, and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, req.activeTenantId!)), { data: nextData, updatedAt: new Date() });
      return updated;
    });
  } catch (error) { const status = (error as { status?: number }).status; if (status) return res.status(status).json({ error: error instanceof Error ? error.message : 'Unable to record HR approval.' }); throw error; }
  if (!record) return res.status(404).json({ error: 'HR record not found.' });
  await writeAuditLog({ tenantId: req.activeTenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: `${record.moduleKey === 'Salary & Payroll' ? 'PAYROLL' : 'LEAVE'}_${parsed.data.decision.toUpperCase()}`, module: 'hr', resourceType: record.moduleKey, resourceId: id, ipAddress: req.ip || '', details: { comment: parsed.data.comment } });
  return res.json({ record });
});

router.delete('/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Valid record ID is required.' });
  let record;
  try {
    record = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(workflowRecords).where(and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, req.activeTenantId!))).for('update').limit(1);
      if (!existing) return null;
      if (!canAccessModule(req, existing.moduleKey, 'delete')) throw Object.assign(new Error('You do not have permission to delete records in this module.'), { status: 403 });
      if (existing.moduleKey === 'Salary & Payroll' && ['Approved', 'Paid'].includes(String(existing.data.paymentStatus))) throw Object.assign(new Error('Approved or paid payroll records cannot be deleted.'), { status: 409 });
      if (existing.moduleKey === 'Leave Management' && existing.data.approvalStatus !== 'Pending') throw Object.assign(new Error('Decided leave requests cannot be deleted.'), { status: 409 });
      if (existing.moduleKey === 'Employee Advances' && ['Approved', 'Disbursed', 'Partially Recovered', 'Recovered'].includes(String(existing.data.status))) throw Object.assign(new Error('Approved or disbursed advance records cannot be deleted.'), { status: 409 });
      if (existing.moduleKey === 'Employee Information') {
        const linked = await tx.select({ id: workflowRecords.id, moduleKey: workflowRecords.moduleKey, data: workflowRecords.data }).from(workflowRecords).where(eq(workflowRecords.tenantId, req.activeTenantId!));
        if (linked.some((row) => row.id !== id && (String(row.data.employeeRef || '') === String(id) || String(row.data.employeeRecordId || '') === String(id)))) throw Object.assign(new Error('This employee is referenced by HR or task records. Mark the employee Inactive to preserve their history.'), { status: 409 });
      }
      const [deleted] = await deleteAndFetch(tx, workflowRecords, and(eq(workflowRecords.id, id), eq(workflowRecords.tenantId, req.activeTenantId!)));
      return deleted;
    });
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status) return res.status(status).json({ error: error instanceof Error ? error.message : 'Unable to delete record.' });
    throw error;
  }
  if (!record) return res.status(404).json({ error: 'Record not found.' });
  await writeAuditLog({ tenantId: req.activeTenantId, userId: req.authUser!.id, userEmail: req.authUser!.email, action: 'DELETE', module: 'workspace', resourceType: record.moduleKey, resourceId: record.id, ipAddress: req.ip || '' });
  res.json({ success: true });
});

export default router;
