import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Bell, CalendarClock, Check, Clock3, RefreshCw, Search } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import type { NavPage } from '../../layouts/ErpLayout';

type AlertItem = { key: string; category: string; title: string; detail: string; date: string; severity: 'Urgent' | 'High' | 'Normal'; destination: NavPage; feature: string };
type Job = { id: number; jobNumber: string; jobType: string; clientName: string; status: string; etaDate: string };
type Customs = { id: number; jobNumber: string; clientName: string; declarationType: string; beNumber: string; assessmentStatus: string; beDate: string };
type Container = { id: number; jobNumber: string; clientName: string; containerNumber: string; movementStatus: string; demurrageBdt: string; detentionBdt: string; emptyReturnDate: string };
type Invoice = { id: number; invoiceNumber: string; clientName: string; dueDate: string; dueAmountBdt: string; status: string; invoiceType: string };
type Workflow = { id: number; moduleKey: string; data: Record<string, string>; createdAt: string };
type UploadedDocument = { id: number; title: string; documentType: string; reference: string; jobNumber: string; clientName: string; expiryDate: string; fileName: string };
const docModules = ['Document Expiry Alerts', 'Document Checklist', 'Customs Document Archive', 'Document Verification'];
const dhakaToday = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = (name: string) => parts.find((entry) => entry.type === name)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};
const daysUntil = (date: string) => { if (!date) return Infinity; const target = new Date(`${date}T00:00:00+06:00`).getTime(); const today = new Date(`${dhakaToday()}T00:00:00+06:00`).getTime(); return Math.ceil((target - today) / 86400000); };

export const AlertsPage: React.FC<{ feature: string; onOpenModule: (feature: string, page: NavPage) => void }> = ({ feature, onOpenModule }) => {
  const { session, can, notify } = useAuth();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [acknowledged, setAcknowledged] = useState<Set<string>>(new Set());
  const [acknowledgementHistory, setAcknowledgementHistory] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [error, setError] = useState('');
  useEffect(() => {
    const categoryByMenu: Record<string, string> = { 'Pending Shipment Alerts': 'Pending shipment', 'Customs Clearance Alerts': 'Customs clearance', 'Document Expiry Alerts': 'Document expiry', 'Payment Due Alerts': 'Payment due', 'Container Demurrage Alerts': 'Demurrage / detention', 'Task Deadline Alerts': 'Task deadline' };
    setCategory(categoryByMenu[feature] || 'All');
  }, [feature]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const work: Promise<unknown>[] = [apiRequest<{ records: Workflow[] }>('/workspace-records?module=System%20Notifications')];
    const ackIndex = 0;
    const jobsIndex = can('jobs:view') ? work.push(apiRequest<{ jobs: Job[] }>('/jobs')) - 1 : -1;
    const customsIndex = can('customs:view') ? work.push(apiRequest<{ declarations: Customs[] }>('/customs')) - 1 : -1;
    const containersIndex = can('jobs:view') ? work.push(apiRequest<{ containers: Container[] }>('/port')) - 1 : -1;
    const invoiceIndex = can('billing:view') ? work.push(apiRequest<{ invoices: Invoice[] }>('/invoices')) - 1 : -1;
    const taskIndex = can('jobs:view') ? work.push(apiRequest<{ records: Workflow[] }>(`/workspace-records?module=${encodeURIComponent('Task & Workflow Management')}`)) - 1 : -1;
    const documentIndexes = can('customs:view') ? docModules.map((module) => { work.push(apiRequest<{ records: Workflow[] }>(`/workspace-records?module=${encodeURIComponent(module)}`)); return work.length - 1; }) : [];
    const uploadedDocumentsIndex = can('customs:view') || can('clients:view') ? work.push(apiRequest<{ documents: UploadedDocument[] }>('/documents')) - 1 : -1;
    try {
      const results = await Promise.all(work);
      const records = (results[ackIndex] as { records: Workflow[] }).records;
      setAcknowledgementHistory(records);
      setAcknowledged(new Set(records.map((row) => row.data.alertKey).filter(Boolean)));
      const generated: AlertItem[] = [];
      const today = dhakaToday();
      if (jobsIndex >= 0) {
        const jobs = (results[jobsIndex] as { jobs: Job[] }).jobs;
        jobs.filter((job) => !['Delivered', 'Closed'].includes(job.status) && job.etaDate && daysUntil(job.etaDate) <= 7).forEach((job) => {
          const remaining = daysUntil(job.etaDate);
          generated.push({ key: `shipment:${job.id}`, category: 'Pending shipment', title: `${job.jobType} ${job.jobNumber} needs attention`, detail: `${job.clientName} · ${job.status} · ETA ${job.etaDate}${remaining < 0 ? ` · ${Math.abs(remaining)} days overdue` : ` · ${remaining} days`}`, date: job.etaDate, severity: remaining < 0 ? 'Urgent' : remaining <= 2 ? 'High' : 'Normal', destination: 'jobs', feature: 'Shipment Tracking' });
        });
      }
      if (customsIndex >= 0) {
        const declarations = (results[customsIndex] as { declarations: Customs[] }).declarations;
        declarations.filter((row) => !['Released', 'Duty Paid'].includes(row.assessmentStatus)).forEach((row) => generated.push({ key: `customs:${row.id}`, category: 'Customs clearance', title: `${row.declarationType} ${row.beNumber} is ${row.assessmentStatus}`, detail: `${row.jobNumber} · ${row.clientName} · customs work remains open`, date: row.beDate, severity: ['Queried', 'Prepared'].includes(row.assessmentStatus) ? 'High' : 'Normal', destination: 'customs', feature: 'Customs Examination' }));
      }
      if (containersIndex >= 0) {
        const containers = (results[containersIndex] as { containers: Container[] }).containers;
        containers.filter((row) => !['Empty Returned', 'Delivered'].includes(row.movementStatus) && (Number(row.demurrageBdt) > 0 || Number(row.detentionBdt) > 0)).forEach((row) => generated.push({ key: `container:${row.id}`, category: 'Demurrage / detention', title: `Charges recorded for ${row.containerNumber}`, detail: `${row.jobNumber} · ${row.movementStatus} · BDT ${(Number(row.demurrageBdt) + Number(row.detentionBdt)).toLocaleString('en-BD')}`, date: row.emptyReturnDate, severity: 'Urgent', destination: 'port', feature: 'Container Demurrage / Detention' }));
      }
      if (invoiceIndex >= 0) {
        const invoices = (results[invoiceIndex] as { invoices: Invoice[] }).invoices;
        invoices.filter((invoice) => invoice.invoiceType !== 'Proforma Invoice' && invoice.status !== 'Cancelled' && Number(invoice.dueAmountBdt) > 0 && invoice.dueDate && daysUntil(invoice.dueDate) <= 14).forEach((invoice) => {
          const remaining = daysUntil(invoice.dueDate);
          generated.push({ key: `invoice:${invoice.id}`, category: 'Payment due', title: `${invoice.invoiceNumber} payment ${remaining < 0 ? 'overdue' : 'due soon'}`, detail: `${invoice.clientName} · BDT ${Number(invoice.dueAmountBdt).toLocaleString('en-BD')} outstanding · due ${invoice.dueDate}`, date: invoice.dueDate, severity: remaining < 0 ? 'Urgent' : remaining <= 3 ? 'High' : 'Normal', destination: 'billing', feature: 'Due Invoice List' });
        });
      }
      if (taskIndex >= 0) {
        const tasks = (results[taskIndex] as { records: Workflow[] }).records;
        tasks.filter((task) => task.data.deadline && task.data.deadline <= today && !['Completed', 'Cancelled'].includes(task.data.status)).forEach((task) => generated.push({ key: `task:${task.id}`, category: 'Task deadline', title: `${task.data.title || 'Task'} ${task.data.deadline < today ? 'is overdue' : 'is due today'}`, detail: `${task.data.assignedTo || 'Unassigned'} · ${task.data.status} · ${task.data.jobNumber || 'No shipment link'}`, date: task.data.deadline, severity: task.data.deadline < today ? 'Urgent' : 'High', destination: 'tasks', feature: 'Task Deadline' }));
      }
      for (const index of documentIndexes) {
        const documents = (results[index] as { records: Workflow[] }).records;
        documents.filter((document) => document.data.expiryDate && daysUntil(document.data.expiryDate) <= 30).forEach((document) => {
          const remaining = daysUntil(document.data.expiryDate);
          generated.push({ key: `document:${document.moduleKey}:${document.id}`, category: 'Document expiry', title: `${document.data.documentType || document.data.title || 'Document'} ${remaining < 0 ? 'has expired' : 'expires soon'}`, detail: `${document.data.client || document.data.jobNumber || document.data.documentNumber || 'Document record'} · expiry ${document.data.expiryDate}`, date: document.data.expiryDate, severity: remaining < 0 ? 'Urgent' : remaining <= 7 ? 'High' : 'Normal', destination: 'feature', feature: document.moduleKey });
        });
      }
      if (uploadedDocumentsIndex >= 0) {
        const documents = (results[uploadedDocumentsIndex] as { documents: UploadedDocument[] }).documents;
        documents.filter((document) => document.expiryDate && daysUntil(document.expiryDate) <= 30).forEach((document) => {
          const remaining = daysUntil(document.expiryDate);
          generated.push({ key: `uploaded-document:${document.id}`, category: 'Document expiry', title: `${document.title} ${remaining < 0 ? 'has expired' : 'expires soon'}`, detail: `${document.clientName || document.jobNumber || document.reference || document.fileName} · expiry ${document.expiryDate}`, date: document.expiryDate, severity: remaining < 0 ? 'Urgent' : remaining <= 7 ? 'High' : 'Normal', destination: 'documentArchive', feature: 'Document Expiry Alerts' });
        });
      }
      const severityRank = { Urgent: 0, High: 1, Normal: 2 };
      setAlerts(generated.sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || a.date.localeCompare(b.date)));
    } catch (reason) { const message = reason instanceof Error ? reason.message : 'Unable to load operational alerts.'; setError(message); notify('error', message); }
    finally { setLoading(false); }
  }, [can, notify]);
  useEffect(() => { void load(); }, [load, session?.tenant.id]);

  const visible = useMemo(() => alerts.filter((item) => (feature === 'System Notifications' || !acknowledged.has(item.key)) && (category === 'All' || item.category === category) && `${item.title} ${item.detail} ${item.category}`.toLowerCase().includes(search.toLowerCase())), [alerts, acknowledged, category, feature, search]);
  const counts = useMemo(() => ({ urgent: alerts.filter((item) => item.severity === 'Urgent' && !acknowledged.has(item.key)).length, total: alerts.filter((item) => !acknowledged.has(item.key)).length, due: alerts.filter((item) => ['Payment due', 'Task deadline', 'Document expiry', 'Pending shipment'].includes(item.category) && !acknowledged.has(item.key)).length }), [alerts, acknowledged]);
  const acknowledge = async (item: AlertItem) => {
    if (!can('jobs:create')) return;
    try { await apiRequest('/workspace-records', { method: 'POST', body: { moduleKey: 'System Notifications', data: { alertKey: item.key, title: item.title, category: item.category, acknowledgedAt: new Date().toISOString() } } }); setAcknowledged((current) => new Set(current).add(item.key)); notify('success', 'Alert acknowledged.'); }
    catch (reason) { notify('error', reason instanceof Error ? reason.message : 'Unable to acknowledge alert.'); }
  };
  const categories = ['All', ...Array.from(new Set(alerts.map((item) => item.category)))];

  return <div className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Live operations</p><h1 className="mt-1 flex items-center gap-2 text-2xl font-bold"><Bell className="h-6 w-6 text-blue-700"/>Notifications & Alerts</h1><p className="mt-1 max-w-3xl text-sm text-slate-500">Alerts are generated from active shipments, customs records, documents, invoices, containers and task deadlines for {session?.tenant.name}.</p></div><button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"><RefreshCw className="h-4 w-4"/>Refresh alerts</button></header>
    <div className="grid gap-3 sm:grid-cols-3">{[{ label: 'Open alerts', value: counts.total, icon: Bell }, { label: 'Urgent', value: counts.urgent, icon: AlertTriangle }, { label: 'Upcoming actions', value: counts.due, icon: CalendarClock }].map((item) => <div key={item.label} className="rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><div className="flex items-center justify-between text-xs text-slate-500">{item.label}<item.icon className="h-4 w-4 text-blue-700"/></div><p className="mt-1 text-2xl font-bold">{item.value}</p></div>)}</div>
    <div className="flex flex-wrap gap-2 rounded-xl border bg-white p-3 dark:border-slate-800 dark:bg-slate-900"><div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search alert, shipment, client or invoice" className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950"/></div><select value={category} onChange={(event) => setCategory(event.target.value)} className="rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">{categories.map((item) => <option key={item}>{item}</option>)}</select><span className="self-center text-xs text-slate-500">Dhaka date: {dhakaToday()}</span></div>
    {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    {feature === 'System Notifications' && <section className="overflow-hidden rounded-xl border bg-white dark:border-slate-800 dark:bg-slate-900"><div className="border-b px-4 py-3 dark:border-slate-800"><h2 className="font-semibold">Acknowledgement history</h2><p className="text-xs text-slate-500">Previously acknowledged alerts for this company workspace.</p></div>{acknowledgementHistory.length ? <div className="divide-y dark:divide-slate-800">{[...acknowledgementHistory].sort((a,b) => String(b.data.acknowledgedAt || b.createdAt).localeCompare(String(a.data.acknowledgedAt || a.createdAt))).slice(0,50).map((record) => <div key={record.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"><div><p className="font-medium">{record.data.title || 'System alert'}</p><p className="text-xs text-slate-500">{record.data.category || 'Notification'} · {record.data.alertKey || ''}</p></div><span className="text-xs text-slate-500">{new Date(String(record.data.acknowledgedAt || record.createdAt)).toLocaleString('en-BD', { timeZone: 'Asia/Dhaka' })}</span></div>)}</div> : <p className="p-8 text-center text-sm text-slate-500">No alerts have been acknowledged yet.</p>}</section>}
    <section className="space-y-2">{loading ? <div className="rounded-xl border bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">Loading operational alerts…</div> : visible.length ? visible.map((item) => <article key={item.key} className="flex flex-wrap items-start justify-between gap-4 rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><div className="flex min-w-0 flex-1 gap-3"><div className={`mt-0.5 rounded-lg p-2 ${item.severity === 'Urgent' ? 'bg-red-100 text-red-700 dark:bg-red-950/50' : item.severity === 'High' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50' : 'bg-blue-100 text-blue-700 dark:bg-blue-950/50'}`}><AlertTriangle className="h-4 w-4"/></div><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{item.title}</h2><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium dark:bg-slate-800">{item.category}</span><span className={`text-[10px] font-bold uppercase ${item.severity === 'Urgent' ? 'text-red-700' : item.severity === 'High' ? 'text-amber-700' : 'text-slate-500'}`}>{item.severity}</span>{acknowledged.has(item.key) && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800">Acknowledged</span>}</div><p className="mt-1 text-sm text-slate-500">{item.detail}</p><p className="mt-2 flex items-center gap-1 text-xs text-slate-400"><Clock3 className="h-3 w-3"/>{item.date || 'No date recorded'}</p></div></div><div className="flex shrink-0 gap-2"><button type="button" onClick={() => onOpenModule(item.feature, item.destination)} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-medium dark:border-slate-700">Open record<ArrowUpRight className="h-3.5 w-3.5"/></button>{can('jobs:create') && !acknowledged.has(item.key) && <button type="button" onClick={() => void acknowledge(item)} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white dark:bg-slate-700"><Check className="h-3.5 w-3.5"/>Acknowledge</button>}</div></article>) : <div className="rounded-xl border bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900"><Check className="mx-auto h-8 w-8 text-emerald-700"/><h2 className="mt-2 font-semibold">No open alerts</h2><p className="mt-1 text-sm text-slate-500">No operational alerts match this filter. Refresh after updating shipment or workflow records.</p></div>}</section>
  </div>;
};
