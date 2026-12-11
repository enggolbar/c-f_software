import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Clock3, MessageSquare, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';

type TaskEvent = { action: string; actor: string; at: string; detail?: string };
type TaskData = { title: string; reference: string; description: string; assignedTo: string; employeeRecordId: string; jobId: string; jobNumber: string; priority: string; deadline: string; status: string; approvalStatus: string; approvalRequired: string; approvalDecisionBy?: string; approvalDecisionAt?: string; approvalComment?: string; notes: string; internalNotes: string[]; activityHistory: TaskEvent[] };
type Row = { id: number; data: TaskData; createdAt: string; updatedAt?: string };
type Employee = { id: number; data: { employeeCode?: string; title?: string; status?: string } };
type Job = { id: number; jobNumber: string; clientName: string; jobType: string; status: string };
const moduleKey = 'Task & Workflow Management';
const blank: TaskData = { title: '', reference: '', description: '', assignedTo: '', employeeRecordId: '', jobId: '', jobNumber: '', priority: 'Normal', deadline: '', status: 'Open', approvalStatus: 'Not Required', approvalRequired: 'No', notes: '', internalNotes: [], activityHistory: [] };
const priorities = ['Low', 'Normal', 'High', 'Urgent'];
const statuses = ['Open', 'In Progress', 'Blocked', 'Completed', 'Cancelled'];
const dhakaDate = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value || '';
  return `${value('year')}-${value('month')}-${value('day')}`;
};

export const TaskManagementPage: React.FC<{ feature: string }> = ({ feature }) => {
  const { session, notify, can } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<TaskData>(blank);
  const [noteText, setNoteText] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [taskResult, employeeResult, jobResult] = await Promise.all([
        apiRequest<{ records: Row[] }>(`/workspace-records?module=${encodeURIComponent(moduleKey)}`),
        apiRequest<{ records: Employee[] }>(`/workspace-records?module=${encodeURIComponent('Employee Information')}`),
        apiRequest<{ jobs: Job[] }>('/jobs'),
      ]);
      setRows(taskResult.records);
      setEmployees(employeeResult.records.filter((employee) => employee.data.status !== 'Inactive'));
      setJobs(jobResult.jobs);
    } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to load task workspace.'); }
    finally { setLoading(false); }
  }, [notify]);
  useEffect(() => { void load(); }, [load, session?.tenant.id]);
  useEffect(() => { if (feature === 'New Task' && can('jobs:create')) { setEditing(null); setForm(blank); setFormOpen(true); } }, [feature, can]);

  const actor = session?.user.fullName || session?.user.email || 'Workspace user';
  const event = (action: string, detail?: string): TaskEvent => ({ action, detail, actor, at: new Date().toISOString() });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const dueDate = form.deadline;
    const linkedJob = jobs.find((job) => String(job.id) === form.jobId);
    const assignedEmployee = employees.find((employee) => String(employee.id) === form.employeeRecordId);
    const prior = rows.find((row) => row.id === editing);
    const history = [...(prior?.data.activityHistory || []), event(editing ? 'Task updated' : 'Task created', form.title)];
    if (prior && prior.data.status !== form.status) history.push(event('Status changed', `${prior.data.status} â†’ ${form.status}`));
    if (prior && prior.data.employeeRecordId !== form.employeeRecordId) history.push(event('Assignee changed', assignedEmployee?.data.title || 'Unassigned'));
    const data: TaskData = { ...form, ...(linkedJob ? { jobNumber: linkedJob.jobNumber } : { jobNumber: '' }), assignedTo: assignedEmployee?.data.title || '', activityHistory: history };
    if (dueDate && dueDate < dhakaDate() && !editing) {
      notify('error', 'A new task deadline cannot be in the past.'); return;
    }
    try {
      if (editing) await apiRequest(`/workspace-records/${editing}`, { method: 'PATCH', body: { data } });
      else await apiRequest('/workspace-records', { method: 'POST', body: { moduleKey, data } });
      notify('success', editing ? 'Task updated and activity recorded.' : 'Task created.'); setFormOpen(false); setEditing(null); setForm(blank); await load();
    } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to save task.'); }
  };
  const update = async (row: Row, patch: Partial<TaskData>, action: string) => {
    const data: TaskData = { ...row.data, ...patch, activityHistory: [...(row.data.activityHistory || []), event(action)] };
    try { await apiRequest(`/workspace-records/${row.id}`, { method: 'PATCH', body: { data } }); setRows((current) => current.map((item) => item.id === row.id ? { ...item, data } : item)); }
    catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to update task.'); }
  };
  const decideApproval = async (row: Row, decision: 'Approved' | 'Rejected') => {
    try {
      const result = await apiRequest<{ record: Row }>(`/workspace-records/${row.id}/task-approval`, { method: 'PATCH', body: { decision } });
      setRows(current => current.map(item => item.id === row.id ? result.record : item));
      notify('success', `Task ${decision.toLowerCase()} and recorded in activity history.`);
    } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to record task approval.'); }
  };
  const visible = useMemo(() => rows.filter((row) => {
    const queryHit = `${row.data.title} ${row.data.reference} ${row.data.assignedTo} ${row.data.jobNumber} ${row.data.description}`.toLowerCase().includes(search.toLowerCase());
    const statusHit = statusFilter === 'all' || row.data.status === statusFilter;
    const viewHit = feature === 'Pending Approval' ? row.data.approvalStatus === 'Pending' : feature === 'Assign Employee' ? !row.data.assignedTo : feature === 'Shipment-wise Task' ? !!row.data.jobId : feature === 'Task Deadline' ? !!row.data.deadline && !['Completed', 'Cancelled'].includes(row.data.status) : true;
    return queryHit && statusHit && viewHit;
  }).sort((a, b) => (a.data.deadline || '9999-12-31').localeCompare(b.data.deadline || '9999-12-31')), [rows, search, statusFilter, feature]);
  const totals = useMemo(() => ({ open: rows.filter((row) => !['Completed', 'Cancelled'].includes(row.data.status)).length, overdue: rows.filter((row) => row.data.deadline && row.data.deadline < dhakaDate() && !['Completed', 'Cancelled'].includes(row.data.status)).length, approvals: rows.filter((row) => row.data.approvalStatus === 'Pending').length }), [rows]);
  const remove = async (id: number) => { try { await apiRequest(`/workspace-records/${id}`, { method: 'DELETE' }); setRows((current) => current.filter((row) => row.id !== id)); notify('success', 'Task deleted.'); } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to delete task.'); } };
  const edit = (row: Row) => { setEditing(row.id); setForm({ ...blank, ...row.data }); setFormOpen(true); };
  const employeeTask = (employeeId: string, current: Row | null) => {
    const employee = employees.find((item) => String(item.id) === employeeId);
    setForm({ ...(current ? current.data : blank), employeeRecordId: employeeId, assignedTo: employee?.data.title || '' });
  };

  return <div className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Operations workflow</p><h1 className="mt-1 text-2xl font-bold">Task & Workflow Management</h1><p className="mt-1 max-w-3xl text-sm text-slate-500">Create shipment-linked tasks, assign an employee, track deadlines and approvals, and keep internal notes with an activity timeline.</p><p className="mt-2 text-xs font-medium text-blue-700 dark:text-blue-400">Current view: {feature}{feature === 'Assign Employee' ? ' Â· Tasks without an assignee; edit a row to assign an employee' : feature === 'Shipment-wise Task' ? ' Â· Tasks linked to a shipment' : feature === 'Task Deadline' ? ' Â· Tasks with a deadline, ordered by nearest due date' : feature === 'Pending Approval' ? ' Â· Tasks awaiting an approval decision' : feature === 'Internal Notes' || feature === 'Activity History' ? ' Â· Notes and event history are expanded on each task' : ''}</p></div>{can('jobs:create') && <button type="button" onClick={() => { setEditing(null); setForm(blank); setFormOpen(true); }} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white"><Plus className="h-4 w-4"/>New task</button>}</header>
    <div className="grid gap-3 sm:grid-cols-3">{[{ label: 'Active tasks', value: totals.open }, { label: 'Overdue tasks', value: totals.overdue }, { label: 'Pending approval', value: totals.approvals }].map((item) => <div key={item.label} className="rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs text-slate-500">{item.label}</p><p className="mt-1 text-2xl font-bold">{item.value}</p></div>)}</div>
    {formOpen && <form onSubmit={save} className="grid gap-3 rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-3"><div className="sm:col-span-2 lg:col-span-3"><div className="flex items-center justify-between"><div><h2 className="font-semibold">{editing ? 'Update task' : 'Create task'}</h2><p className="text-xs text-slate-500">Changes and status updates appear in the task activity history.</p></div><button type="button" onClick={() => setFormOpen(false)} aria-label="Close task form"><X className="h-4 w-4"/></button></div></div>
      <Field label="Task title" required><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}/></Field>
      <Field label="Reference"><input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })}/></Field>
      <Field label="Priority"><select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>{priorities.map((item) => <option key={item}>{item}</option>)}</select></Field>
      <Field label="Assign employee"><select value={form.employeeRecordId} onChange={(e) => employeeTask(e.target.value, editing ? rows.find((row) => row.id === editing) || null : null)}><option value="">Unassigned</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.data.employeeCode} Â· {employee.data.title}</option>)}</select></Field>
      <Field label="Linked shipment / job"><select value={form.jobId} onChange={(e) => { const job = jobs.find((item) => String(item.id) === e.target.value); setForm({ ...form, jobId: e.target.value, jobNumber: job?.jobNumber || '' }); }}><option value="">No shipment link</option>{jobs.map((job) => <option key={job.id} value={job.id}>{job.jobNumber} Â· {job.clientName} Â· {job.jobType}</option>)}</select></Field>
      <Field label="Deadline"><input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })}/></Field>
      <Field label="Status"><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{statuses.filter((item) => form.approvalRequired !== 'Yes' || form.approvalStatus === 'Approved' || item !== 'Completed').map((item) => <option key={item}>{item}</option>)}</select></Field>
      <Field label="Approval required"><select disabled={!!editing} value={form.approvalRequired} onChange={(e) => setForm({ ...form, approvalRequired: e.target.value, approvalStatus: e.target.value === 'Yes' ? 'Pending' : 'Not Required' })}><option>No</option><option>Yes</option></select></Field>
      {form.approvalRequired === 'Yes' && <Field label="Approval status"><div>{form.approvalStatus} Â· Use the approval action on the task row to record a decision.</div></Field>}
      <div className="sm:col-span-2 lg:col-span-3"><Field label="Description / internal instruction"><textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}/></Field></div>
      <div className="flex gap-2 sm:col-span-2 lg:col-span-3">{can(editing ? 'jobs:edit' : 'jobs:create') && <button className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white">{editing ? 'Save changes' : 'Create task'}</button>}<button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border px-4 py-2 text-sm dark:border-slate-700">Cancel</button></div></form>}
    <div className="flex flex-wrap gap-2 rounded-xl border bg-white p-3 dark:border-slate-800 dark:bg-slate-900"><div className="relative min-w-[230px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search task, assignee, reference or shipment" className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950"/></div><select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="all">All task statuses</option>{statuses.map((item) => <option key={item}>{item}</option>)}</select></div>
    <div className="overflow-x-auto rounded-xl border bg-white dark:border-slate-800 dark:bg-slate-900"><table className="w-full min-w-[1050px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800"><tr>{['Task / Reference','Assignee / Shipment','Priority / Deadline','Status','Approval','Internal notes / Activity','Actions'].map((label) => <th key={label} className="p-3">{label}</th>)}</tr></thead><tbody className="divide-y dark:divide-slate-800">{loading ? <tr><td colSpan={7} className="p-10 text-center text-slate-500">Loading tasksâ€¦</td></tr> : visible.length ? visible.map((row) => <tr key={row.id} className="align-top hover:bg-slate-50 dark:hover:bg-slate-800/40"><td className="p-3"><span className="font-semibold">{row.data.title}</span><span className="block text-xs text-slate-500">{row.data.reference || 'No reference'}</span><span className="block max-w-xs text-xs text-slate-500">{row.data.description}</span></td><td className="p-3 text-xs">{row.data.assignedTo || <span className="text-amber-700">Unassigned</span>}<span className="block text-slate-500">{row.data.jobNumber || 'No shipment link'}</span></td><td className="p-3 text-xs"><span className={`rounded-full px-2 py-1 ${row.data.priority === 'Urgent' ? 'bg-red-100 text-red-800' : row.data.priority === 'High' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 dark:bg-slate-800'}`}>{row.data.priority}</span><span className="mt-2 flex items-center gap-1 text-slate-500"><Clock3 className="h-3 w-3"/>{row.data.deadline || 'No deadline'}</span></td><td className="p-3">{can('jobs:edit') ? <select aria-label={`Task status ${row.data.title}`} value={row.data.status} onChange={(e) => void update(row, { status: e.target.value }, `Status changed to ${e.target.value}`)} className="rounded border px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950">{statuses.filter((item) => row.data.approvalRequired !== 'Yes' || row.data.approvalStatus === 'Approved' || item !== 'Completed').map((item) => <option key={item}>{item}</option>)}</select> : <span className="text-xs">{row.data.status}</span>}</td><td className="p-3 text-xs">{row.data.approvalStatus}{can('jobs:edit') && row.data.approvalStatus === 'Pending' && <div className="mt-2 flex gap-1"><button type="button" onClick={() => void decideApproval(row, 'Approved')} aria-label="Approve task" className="rounded bg-emerald-700 p-1 text-white"><Check className="h-3.5 w-3.5"/></button><button type="button" onClick={() => void decideApproval(row, 'Rejected')} aria-label="Reject task" className="rounded bg-red-700 px-2 py-1 text-white">Reject</button></div>}</td><td className="p-3 text-xs"><details open={feature === 'Internal Notes' || feature === 'Activity History'}><summary className="cursor-pointer"><MessageSquare className="mr-1 inline h-3.5 w-3.5"/>{row.data.internalNotes?.length || 0} notes Â· {row.data.activityHistory?.length || 0} events</summary><div className="mt-2 max-h-36 space-y-2 overflow-y-auto">{row.data.internalNotes?.map((note, index) => <p key={`n-${index}`} className="rounded bg-slate-50 p-2 dark:bg-slate-800">{note}</p>)}{row.data.activityHistory?.map((item, index) => <p key={`a-${index}`} className="border-l-2 border-blue-400 pl-2">{item.action}<span className="block text-slate-500">{item.actor} Â· {new Date(item.at).toLocaleString('en-BD', { timeZone: 'Asia/Dhaka' })}</span></p>)}</div>{can('jobs:edit') && <div className="mt-2 flex gap-1"><input value={noteText[row.id] || ''} onChange={(e) => setNoteText({ ...noteText, [row.id]: e.target.value })} placeholder="Add internal note" className="min-w-0 flex-1 rounded border px-2 py-1 dark:border-slate-700 dark:bg-slate-950"/><button type="button" onClick={() => { const note = noteText[row.id]?.trim(); if (note) { void update(row, { internalNotes: [...(row.data.internalNotes || []), `${actor} Â· ${new Date().toLocaleString('en-BD', { timeZone: 'Asia/Dhaka' })}: ${note}`] }, 'Internal note added'); setNoteText({ ...noteText, [row.id]: '' }); } }} className="rounded bg-blue-700 px-2 text-white">Add</button></div>}</details></td><td className="p-3"><div className="flex gap-1">{can('jobs:edit') && <button type="button" onClick={() => edit(row)} aria-label={feature === 'Assign Employee' ? 'Assign employee to task' : 'Edit task'} className="rounded border p-1.5 dark:border-slate-700"><Pencil className="h-3.5 w-3.5"/></button>}{can('jobs:delete') && <button type="button" onClick={() => void remove(row.id)} aria-label="Delete task" className="rounded border p-1.5 text-red-700 dark:border-slate-700"><Trash2 className="h-3.5 w-3.5"/></button>}</div></td></tr>) : <tr><td colSpan={7} className="p-10 text-center text-slate-500">No matching tasks. Create a task to start the workflow.</td></tr>}</tbody></table></div>
  </div>;
};

const Field: React.FC<{ label: string; required?: boolean; children: React.ReactNode }> = ({ label, required, children }) => <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">{label}{required ? ' *' : ''}{React.cloneElement(children as React.ReactElement<{ className?: string }>, { className: 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950' })}</label>;
