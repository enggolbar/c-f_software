import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Banknote, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { formatBdt, t } from '../../services/i18n';
import { useAuth } from '../../hooks/useAuth';

type HrRecord = { id: number; data: Record<string, string>; createdAt: string };
type Field = { key: string; label: string; type?: string; options?: string[]; required?: boolean };
const EMPLOYEES = 'Employee Information';
const choice: Record<string, string[]> = {
  department: ['Operations', 'Customs Documentation', 'Accounts & Finance', 'Transport & Logistics', 'Administration'],
  status: ['Active', 'Inactive'], attendanceStatus: ['Present', 'Late', 'Half Day', 'Absent', 'On Leave'],
  leaveType: ['Annual', 'Casual', 'Medical', 'Maternity / Paternity', 'Unpaid'], approvalStatus: ['Pending', 'Approved', 'Rejected'],
  paymentStatus: ['Draft'], rating: ['Needs Improvement', 'Meets Expectations', 'Exceeds Expectations', 'Outstanding'],
};
function fieldsFor(module: string, employees: HrRecord[]): Field[] {
  const employeeField: Field = { key: 'employeeRef', label: 'Employee', type: 'employee', required: true };
  if (module === EMPLOYEES) return [
    { key: 'title', label: 'Employee full name', required: true }, { key: 'employeeCode', label: 'Employee ID', required: true },
    { key: 'designation', label: 'Designation', required: true }, { key: 'department', label: 'Department', type: 'select', options: choice.department, required: true },
    { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email', type: 'email' }, { key: 'joiningDate', label: 'Joining date', type: 'date', required: true },
    { key: 'salaryBdt', label: 'Monthly base salary (BDT)', type: 'number' }, { key: 'status', label: 'Employment status', type: 'select', options: choice.status, required: true },
  ];
  const employee = employees.map((row) => `${row.data.employeeCode || `EMP-${row.id}`} Â· ${row.data.title}`);
  if (module === 'Employee Attendance') return [employeeField, { key: 'date', label: 'Attendance date', type: 'date', required: true }, { key: 'attendanceStatus', label: 'Attendance status', type: 'select', options: choice.attendanceStatus, required: true }, { key: 'checkIn', label: 'Check-in time', type: 'time' }, { key: 'checkOut', label: 'Check-out time', type: 'time' }, { key: 'notes', label: 'Supervisor note' }];
  if (module === 'Duty Assignment') return [employeeField, { key: 'title', label: 'Duty / assignment', required: true }, { key: 'shipment', label: 'Related shipment / job number' }, { key: 'assignedDate', label: 'Assignment date', type: 'date', required: true }, { key: 'deadline', label: 'Due date', type: 'date' }, { key: 'status', label: 'Status', type: 'select', options: ['Assigned', 'In Progress', 'Completed', 'Cancelled'], required: true }, { key: 'notes', label: 'Instructions' }];
  if (module === 'Salary & Payroll') return [employeeField, { key: 'period', label: 'Payroll month (YYYY-MM)', type: 'month', required: true }, { key: 'basicBdt', label: 'Basic salary (BDT)', type: 'number', required: true }, { key: 'allowanceBdt', label: 'Allowances (BDT)', type: 'number' }, { key: 'deductionBdt', label: 'Deductions (BDT)', type: 'number' }, { key: 'netBdt', label: 'Calculated net pay (BDT)', type: 'computed' }, { key: 'paymentStatus', label: 'Payroll status', type: 'select', options: choice.paymentStatus, required: true }, { key: 'paidDate', label: 'Paid date', type: 'date' }];
  if (module === 'Employee Advances') return [employeeField, { key: 'date', label: 'Request date', type: 'date', required: true }, { key: 'amountBdt', label: 'Advance amount (BDT)', type: 'number', required: true }, { key: 'purpose', label: 'Purpose', required: true }, { key: 'recoveryPlan', label: 'Recovery plan' }, { key: 'status', label: 'Request status', type: 'select', options: ['Requested', 'Rejected'], required: true }];
  if (module === 'Leave Management') return [employeeField, { key: 'leaveType', label: 'Leave type', type: 'select', options: choice.leaveType, required: true }, { key: 'startDate', label: 'From', type: 'date', required: true }, { key: 'endDate', label: 'To', type: 'date', required: true }, { key: 'days', label: 'Working days', type: 'number', required: true }, { key: 'approvalStatus', label: 'Approval', type: 'select', options: ['Pending'], required: true }, { key: 'reason', label: 'Reason' }];
  return [employeeField, { key: 'period', label: 'Review period', type: 'month', required: true }, { key: 'rating', label: 'Performance rating', type: 'select', options: choice.rating, required: true }, { key: 'goals', label: 'Goals / KPI' }, { key: 'achievements', label: 'Achievements' }, { key: 'nextSteps', label: 'Development actions' }];
}

export const HrManagementPage: React.FC<{ feature: string }> = ({ feature }) => {
  const { session, notify, can } = useAuth();
  const [employees, setEmployees] = useState<HrRecord[]>([]);
  const [rows, setRows] = useState<HrRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [payrollAccountCode, setPayrollAccountCode] = useState<'1010' | '1020'>('1020');
  const [advanceRecoveryTarget, setAdvanceRecoveryTarget] = useState<HrRecord | null>(null);
  const [advanceRecoveryAmount, setAdvanceRecoveryAmount] = useState('');
  const [advanceRecoveryDate, setAdvanceRecoveryDate] = useState(new Date().toISOString().slice(0, 10));
  const fields = useMemo(() => fieldsFor(feature, employees), [feature, employees]);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const current = await apiRequest<{ records: HrRecord[] }>(`/workspace-records?module=${encodeURIComponent(feature)}`);
      setRows(current.records);
      if (feature !== EMPLOYEES) {
        const directory = await apiRequest<{ records: HrRecord[] }>(`/workspace-records?module=${encodeURIComponent(EMPLOYEES)}`);
        setEmployees(directory.records.filter((row) => row.data.status !== 'Inactive'));
      } else setEmployees(current.records.filter((row) => row.data.status !== 'Inactive'));
    } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to load HR records.'); }
    finally { setLoading(false); }
  }, [feature, notify]);
  useEffect(() => { void load(); }, [load, session?.tenant.id]);
  const blank = () => Object.fromEntries(fields.map((field) => [field.key, field.key === 'status' ? (feature === 'Duty Assignment' ? 'Assigned' : feature === 'Employee Advances' ? 'Requested' : 'Active') : field.key === 'paymentStatus' ? 'Draft' : field.key === 'approvalStatus' ? 'Pending' : '']));
  const startNew = () => { setEditing(null); setForm(blank()); setFormOpen(true); };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (feature === 'Salary & Payroll' && editing && rows.some((row) => row.id === editing && row.data.paymentStatus === 'Paid')) {
      notify('error', 'Paid payroll records are locked to protect the posted ledger voucher.'); return;
    }
    if (feature === 'Employee Advances' && editing && rows.some((row) => row.id === editing && ['Approved', 'Disbursed', 'Partially Recovered', 'Recovered'].includes(row.data.status))) {
      notify('error', 'Approved or disbursed advances are locked so their approval and accounting history cannot be changed.'); return;
    }
    if (feature === EMPLOYEES && rows.some((row) => row.id !== editing && row.data.employeeCode?.toLowerCase() === form.employeeCode?.trim().toLowerCase())) {
      notify('error', 'Employee ID already exists in this company.'); return;
    }
    if (feature === 'Salary & Payroll' && rows.some((row) => row.id !== editing && row.data.employeeRef === form.employeeRef && row.data.period === form.period)) {
      notify('error', 'Payroll for this employee and month already exists.'); return;
    }
    if (feature === 'Employee Attendance' && rows.some((row) => row.id !== editing && row.data.employeeRef === form.employeeRef && row.data.date === form.date)) {
      notify('error', 'Attendance has already been recorded for this employee and date.'); return;
    }
    if (feature === 'Leave Management' && form.endDate < form.startDate) {
      notify('error', 'Leave end date must be on or after the start date.'); return;
    }
    if (feature === 'Leave Management' && Number(form.days) <= 0) { notify('error', 'Leave working days must be greater than zero.'); return; }
    if (feature === 'Employee Attendance' && form.checkIn && form.checkOut && form.checkOut <= form.checkIn) { notify('error', 'Check-out time must be later than check-in time.'); return; }
    const employee = employees.find((row) => String(row.id) === form.employeeRef);
    const data: Record<string, string> = { ...form, ...(employee ? { employeeName: employee.data.title, employeeCode: employee.data.employeeCode } : {}) };
    if (feature === 'Salary & Payroll') data.netBdt = String(Math.max(0, Number(form.basicBdt || 0) + Number(form.allowanceBdt || 0) - Number(form.deductionBdt || 0)));
    try {
      if (editing) await apiRequest(`/workspace-records/${editing}`, { method: 'PATCH', body: { data } });
      else await apiRequest('/workspace-records', { method: 'POST', body: { moduleKey: feature, data } });
      notify('success', editing ? 'HR record updated.' : 'HR record saved.'); setFormOpen(false); await load();
    } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to save HR record.'); }
  };
  const filtered = useMemo(() => rows.filter((row) => Object.values(row.data).join(' ').toLowerCase().includes(search.toLowerCase())), [rows, search]);
  const remove = async (id: number) => { try { await apiRequest(`/workspace-records/${id}`, { method: 'DELETE' }); setRows((current) => current.filter((row) => row.id !== id)); notify('success', 'HR record deleted.'); } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to delete HR record.'); } };
  const payPayroll = async (row: HrRecord) => {
    try {
      const result = await apiRequest<{ voucher: { voucherNumber: string } }>(`/accounting/payroll/${row.id}/pay`, { method: 'POST', body: { paymentAccountCode: payrollAccountCode } });
      notify('success', `Payroll paid and posted as ${result.voucher.voucherNumber}.`);
      await load();
    } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to post payroll payment.'); }
  };
  const decideHrRecord = async (row: HrRecord, decision: 'Approved' | 'Rejected') => {
    try { await apiRequest(`/workspace-records/${row.id}/hr-approval`, { method: 'PATCH', body: { decision } }); notify('success', `${feature} ${decision.toLowerCase()}.`); await load(); }
    catch (error) { notify('error', error instanceof Error ? error.message : `Unable to ${decision.toLowerCase()} HR record.`); }
  };
  const disburseAdvance = async (row: HrRecord) => {
    try {
      const result = await apiRequest<{ voucher: { voucherNumber: string } }>(`/accounting/employee-advances/${row.id}/disburse`, { method: 'POST', body: { paymentAccountCode: payrollAccountCode } });
      notify('success', `Advance disbursed and posted as ${result.voucher.voucherNumber}.`); await load();
    } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to disburse employee advance.'); }
  };
  const approveAdvance = async (row: HrRecord) => {
    try {
      await apiRequest(`/accounting/employee-advances/${row.id}/approve`, { method: 'POST', body: {} });
      notify('success', 'Employee advance approved. It is ready for cash/bank disbursement.'); await load();
    } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to approve employee advance.'); }
  };
  const recordAdvanceRecovery = async (event: React.FormEvent) => {
    event.preventDefault(); if (!advanceRecoveryTarget) return;
    try {
      const result = await apiRequest<{ voucher: { voucherNumber: string } }>(`/accounting/employee-advances/${advanceRecoveryTarget.id}/recover`, { method: 'POST', body: { amountBdt: Number(advanceRecoveryAmount), paymentAccountCode: payrollAccountCode, transactionDate: advanceRecoveryDate } });
      notify('success', `Recovery posted as ${result.voucher.voucherNumber}.`); setAdvanceRecoveryTarget(null); await load();
    } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to record advance recovery.'); }
  };
  const amountKey = feature === 'Salary & Payroll' ? 'netBdt' : 'Employee Advances' === feature ? 'amountBdt' : '';
  const periodKey = feature === 'Employee Information' ? 'joiningDate' : feature === 'Leave Management' ? 'startDate' : feature === 'Duty Assignment' ? 'assignedDate' : 'date';
  const metrics = feature === 'Employee Attendance'
    ? [{ label: 'Attendance entries', value: String(rows.length) }, { label: 'Present / Late', value: String(rows.filter((row) => ['Present', 'Late'].includes(row.data.attendanceStatus)).length) }, { label: 'Absent / On leave', value: String(rows.filter((row) => ['Absent', 'On Leave'].includes(row.data.attendanceStatus)).length) }]
    : feature === 'Salary & Payroll'
      ? [{ label: 'Payroll records', value: String(rows.length) }, { label: 'Net payroll', value: formatBdt(rows.reduce((sum, row) => sum + Number(row.data.netBdt || 0), 0)) }, { label: 'Unpaid payroll', value: formatBdt(rows.filter((row) => row.data.paymentStatus !== 'Paid').reduce((sum, row) => sum + Number(row.data.netBdt || 0), 0)) }]
      : feature === 'Leave Management'
        ? [{ label: 'Leave requests', value: String(rows.length) }, { label: 'Pending approval', value: String(rows.filter((row) => row.data.approvalStatus === 'Pending').length) }, { label: 'Approved days', value: String(rows.filter((row) => row.data.approvalStatus === 'Approved').reduce((sum, row) => sum + Number(row.data.days || 0), 0)) }]
        : feature === 'Employee Advances'
          ? [{ label: 'Advance requests', value: String(rows.length) }, { label: 'Total disbursed', value: formatBdt(rows.reduce((sum, row) => sum + Number(row.data.disbursedBdt || 0), 0)) }, { label: 'Outstanding recovery', value: formatBdt(rows.reduce((sum, row) => sum + Number(row.data.outstandingBdt || 0), 0)) }]
          : feature === 'Duty Assignment'
            ? [{ label: 'Assignments', value: String(rows.length) }, { label: 'In progress', value: String(rows.filter((row) => row.data.status === 'In Progress').length) }, { label: 'Completed', value: String(rows.filter((row) => row.data.status === 'Completed').length) }]
            : [{ label: 'Records in this module', value: String(rows.length) }, { label: 'Active employee directory', value: String(employees.length) }, { label: 'Current workflow', value: feature }];

  return <div className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-blue-700">People operations</p><h1 className="mt-1 text-2xl font-bold">{feature}</h1><p className="mt-1 max-w-2xl text-sm text-slate-500">Employee records are the shared directory for attendance, assignments, leave, advances, payroll and reviews.</p>{feature === 'Salary & Payroll' && <p className="mt-1 text-xs text-slate-500">Approved payroll can be paid through a balanced voucher; the payroll record and general ledger update in one transaction.</p>}{feature === 'Employee Advances' && <p className="mt-1 text-xs text-slate-500">Approval, cash/bank disbursement and partial recovery are linked to employee advance receivable in the general ledger.</p>}</div><div className="flex flex-wrap items-center gap-2">{['Salary & Payroll','Employee Advances'].includes(feature) && <label className="text-xs text-slate-500">Cash / bank <select value={payrollAccountCode} onChange={event=>setPayrollAccountCode(event.target.value as '1010'|'1020')} className="ml-1 rounded-lg border p-2 text-slate-800 dark:bg-slate-950 dark:text-slate-100"><option value="1020">Bank</option><option value="1010">Cash</option></select></label>}{can('jobs:create') && <button type="button" onClick={startNew} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white"><Plus className="h-4 w-4"/>{feature === EMPLOYEES ? 'Add employee' : 'New record'}</button>}</div></header>
    {feature !== EMPLOYEES && employees.length === 0 && <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Add an active employee in Employee Information before recording this HR activity.</div>}
    <div className="grid gap-3 sm:grid-cols-3">{metrics.map((item) => <div key={item.label} className="rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><span className="text-xs text-slate-500">{item.label}</span><p className="mt-1 text-2xl font-bold">{item.value}</p></div>)}</div>
    {formOpen && <form onSubmit={save} className="grid gap-3 rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-3"><div className="sm:col-span-2 lg:col-span-3"><h2 className="font-semibold">{editing ? 'Update record' : 'Create record'}</h2><p className="text-xs text-slate-500">{feature} Â· Changes are recorded in this company workspace.</p></div>{fields.map((field) => <label key={field.key} className="text-xs font-medium text-slate-600 dark:text-slate-300">{field.label}{field.required ? ' *' : ''}{field.type === 'employee' ? <select required value={form.employeeRef || ''} onChange={(event) => setForm({ ...form, employeeRef: event.target.value })} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-slate-950"><option value="">Select active employee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.data.employeeCode} Â· {employee.data.title}</option>)}</select> : field.type === 'select' ? <select required={field.required} value={form[field.key] || ''} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-slate-950"><option value="">Selectâ€¦</option>{field.options?.map((option) => <option key={option}>{option}</option>)}</select> : field.type === 'computed' ? <input readOnly value={Math.max(0, Number(form.basicBdt || 0) + Number(form.allowanceBdt || 0) - Number(form.deductionBdt || 0))} className="mt-1 w-full rounded-lg border bg-slate-100 p-2 text-sm dark:border-slate-700 dark:bg-slate-800"/> : <input required={field.required} type={field.type || 'text'} min={field.type === 'number' ? '0' : undefined} step={field.type === 'number' ? '0.01' : undefined} value={form[field.key] || ''} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-slate-950"/>}</label>)}<div className="flex gap-2 sm:col-span-2 lg:col-span-3">{can(editing ? 'jobs:edit' : 'jobs:create') && <button disabled={feature !== EMPLOYEES && employees.length === 0} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{editing ? 'Save changes' : 'Save record'}</button>}<button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border px-4 py-2 text-sm dark:border-slate-700">Cancel</button></div></form>}
    <div className="flex items-center gap-2 rounded-lg border bg-white px-3 dark:border-slate-800 dark:bg-slate-900"><Search className="h-4 w-4 text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search employee, reference, date or status" className="w-full bg-transparent py-2 text-sm outline-none"/></div>
    <div className="overflow-x-auto rounded-xl border bg-white dark:border-slate-800 dark:bg-slate-900"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800"><tr>{['Employee / record','Reference','Date / period','Status','Amount','Actions'].map((label) => <th key={label} className="p-3">{label}</th>)}</tr></thead><tbody className="divide-y dark:divide-slate-800">{loading ? <tr><td colSpan={6} className="p-10 text-center text-slate-500">{t(session?.user.preferredLanguage === 'bn' ? 'bn' : 'en', 'loading')}</td></tr> : filtered.length ? filtered.map((row) => <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40"><td className="p-3 font-medium">{row.data.title || row.data.employeeName || 'â€”'}<span className="block text-xs font-normal text-slate-500">{row.data.designation || row.data.department || row.data.purpose || row.data.leaveType || row.data.rating || ''}</span></td><td className="p-3 font-mono-num text-xs">{row.data.employeeCode || row.data.reference || 'â€”'}</td><td className="p-3 text-xs">{row.data[periodKey] || row.data.period || 'â€”'}{row.data.deadline && <span className="block text-slate-500">Due {row.data.deadline}</span>}</td><td className="p-3"><span className="rounded-full bg-slate-100 px-2 py-1 text-xs dark:bg-slate-800">{row.data.status || row.data.approvalStatus || row.data.paymentStatus || row.data.attendanceStatus || 'Recorded'}</span></td><td className="p-3 text-right font-mono-num">{amountKey && row.data[amountKey] ? formatBdt(row.data[amountKey]) : row.data.days ? `${row.data.days} days` : 'â€”'}</td><td className="p-3 text-right">{feature === 'Salary & Payroll' && row.data.paymentStatus === 'Approved' && can('accounting:create') && can('jobs:edit') && <button type="button" onClick={() => void payPayroll(row)} title="Post payroll payment to ledger" className="inline-flex items-center gap-1 rounded border border-emerald-300 px-2 py-1 text-xs font-medium text-emerald-800"><Banknote className="h-3.5 w-3.5"/>Pay</button>}{feature === 'Salary & Payroll' && row.data.paymentStatus === 'Draft' && can('jobs:edit') && <><button type="button" onClick={() => void decideHrRecord(row, 'Approved')} className="rounded border border-blue-300 px-2 py-1 text-xs font-medium text-blue-800">Approve payroll</button><button type="button" onClick={() => void decideHrRecord(row, 'Rejected')} className="rounded border border-red-300 px-2 py-1 text-xs font-medium text-red-800">Reject</button></>}{feature === 'Leave Management' && row.data.approvalStatus === 'Pending' && can('jobs:edit') && <><button type="button" onClick={() => void decideHrRecord(row, 'Approved')} className="rounded border border-emerald-300 px-2 py-1 text-xs font-medium text-emerald-800">Approve leave</button><button type="button" onClick={() => void decideHrRecord(row, 'Rejected')} className="rounded border border-red-300 px-2 py-1 text-xs font-medium text-red-800">Reject</button></>}{feature === 'Employee Advances' && row.data.status === 'Requested' && can('jobs:edit') && <button type="button" onClick={() => void approveAdvance(row)} title="Approve employee advance request" className="rounded border border-blue-300 px-2 py-1 text-xs font-medium text-blue-800">Approve</button>}{feature === 'Employee Advances' && row.data.status === 'Approved' && can('accounting:create') && can('jobs:edit') && <button type="button" onClick={() => void disburseAdvance(row)} title="Disburse approved employee advance" className="inline-flex items-center gap-1 rounded border border-emerald-300 px-2 py-1 text-xs font-medium text-emerald-800"><Banknote className="h-3.5 w-3.5"/>Disburse</button>}{feature === 'Employee Advances' && ['Disbursed','Partially Recovered'].includes(row.data.status) && can('accounting:create') && can('jobs:edit') && <button type="button" onClick={() => { setAdvanceRecoveryTarget(row); setAdvanceRecoveryAmount(String(row.data.outstandingBdt || '')); setAdvanceRecoveryDate(new Date().toISOString().slice(0,10)); }} title="Record employee advance recovery" className="inline-flex items-center gap-1 rounded border border-blue-300 px-2 py-1 text-xs font-medium text-blue-800"><Banknote className="h-3.5 w-3.5"/>Recover</button>}{can('jobs:edit') && !(feature === 'Salary & Payroll' && ['Approved','Paid'].includes(row.data.paymentStatus)) && !(feature === 'Leave Management' && row.data.approvalStatus !== 'Pending') && !(feature === 'Employee Advances' && ['Approved','Disbursed','Partially Recovered','Recovered'].includes(row.data.status)) && <button type="button" aria-label="Edit HR record" onClick={() => { setEditing(row.id); setForm({ ...blank(), ...row.data, ...(feature === 'Salary & Payroll' ? { paymentStatus: 'Draft' } : {}) }); setFormOpen(true); }} className="rounded p-2 text-blue-700"><Pencil className="h-4 w-4"/></button>}{can('jobs:delete') && !(feature === 'Salary & Payroll' && ['Approved','Paid'].includes(row.data.paymentStatus)) && !(feature === 'Leave Management' && row.data.approvalStatus !== 'Pending') && !(feature === 'Employee Advances' && ['Approved','Disbursed','Partially Recovered','Recovered'].includes(row.data.status)) && <button type="button" aria-label="Delete HR record" onClick={() => void remove(row.id)} className="rounded p-2 text-red-700"><Trash2 className="h-4 w-4"/></button>}</td></tr>) : <tr><td colSpan={6} className="p-10 text-center text-sm text-slate-500">No {feature.toLowerCase()} records found. Use â€œ{feature === EMPLOYEES ? 'Add employee' : 'New record'}â€ to begin.</td></tr>}</tbody></table></div>
    {advanceRecoveryTarget && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><form onSubmit={recordAdvanceRecovery} className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl dark:bg-slate-900"><div><h2 className="font-semibold">Recover Employee Advance</h2><p className="text-xs text-slate-500">{advanceRecoveryTarget.data.employeeName} Â· Outstanding {formatBdt(advanceRecoveryTarget.data.outstandingBdt || 0)}</p></div><label className="block text-xs">Recovery amount (BDT)<input type="number" min="0.01" max={Number(advanceRecoveryTarget.data.outstandingBdt || 0)} step="0.01" required value={advanceRecoveryAmount} onChange={event=>setAdvanceRecoveryAmount(event.target.value)} className="mt-1 w-full rounded-lg border p-2 dark:bg-slate-950"/></label><label className="block text-xs">Receipt date<input type="date" required value={advanceRecoveryDate} onChange={event=>setAdvanceRecoveryDate(event.target.value)} className="mt-1 w-full rounded-lg border p-2 dark:bg-slate-950"/></label><div className="flex justify-end gap-2"><button type="button" onClick={()=>setAdvanceRecoveryTarget(null)} className="rounded-lg border px-3 py-2 text-sm dark:border-slate-700">Cancel</button><button className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white">Post recovery voucher</button></div></form></div>}
  </div>;
};
