import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Database, Pencil, Plus, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';

type Setting = { id: number; moduleKey: string; data: Record<string, string>; createdAt: string };
type Field = { key: string; label: string; type?: string; required?: boolean; options?: string[] };
const SETTINGS_MODULE = 'System Settings';
const categories: Record<string, { type: string; description: string; fields: Field[] }> = {
  'Port & Customs House Setup': { type: 'port-customs', description: 'Maintain the ports, customs houses and terminals used in customs and port records.', fields: [
    { key: 'name', label: 'Name', required: true }, { key: 'kind', label: 'Reference type', type: 'select', options: ['Port', 'Customs House', 'Terminal'], required: true }, { key: 'code', label: 'Short code / AIN reference' }, { key: 'location', label: 'Location' }, { key: 'notes', label: 'Operational note' },
  ] },
  'HS Code Settings': { type: 'hs-code', description: 'Maintain a searchable HS code reference catalogue for customs declarations.', fields: [
    { key: 'code', label: 'HS code', required: true }, { key: 'name', label: 'Goods description', required: true }, { key: 'unit', label: 'Supplementary unit' }, { key: 'effectiveFrom', label: 'Reference date', type: 'date' }, { key: 'source', label: 'Tariff / source reference' },
  ] },
  'HS Code Database': { type: 'hs-code', description: 'Maintain a searchable HS code reference catalogue for customs declarations.', fields: [
    { key: 'code', label: 'HS code', required: true }, { key: 'name', label: 'Goods description', required: true }, { key: 'unit', label: 'Supplementary unit' }, { key: 'effectiveFrom', label: 'Reference date', type: 'date' }, { key: 'source', label: 'Tariff / source reference' },
  ] },
  'Tax Configuration': { type: 'tax', description: 'Store company reference tax profiles. Customs assessments remain manually entered and must be verified against the current official tariff.', fields: [
    { key: 'code', label: 'Tax code', required: true }, { key: 'name', label: 'Tax / duty name', required: true }, { key: 'ratePct', label: 'Reference rate (%)', type: 'number', required: true }, { key: 'calculationBase', label: 'Reference calculation base', type: 'select', options: ['Assessable Value', 'Customs Duty', 'CIF Value', 'Fixed Amount'], required: true }, { key: 'effectiveFrom', label: 'Effective from', type: 'date' }, { key: 'effectiveTo', label: 'Effective to', type: 'date' },
  ] },
  'Branch Management': { type: 'branch', description: 'Maintain a branch directory. Current shipment and finance records remain company-wide; this register does not enforce branch-level data visibility.', fields: [
    { key: 'code', label: 'Branch code', required: true }, { key: 'name', label: 'Branch name', required: true }, { key: 'location', label: 'City / location', required: true }, { key: 'manager', label: 'Branch manager' }, { key: 'phone', label: 'Contact phone' }, { key: 'notes', label: 'Office note' },
  ] },
};
const statusValues = ['Active', 'Inactive'];
const blank = (fields: Field[]) => Object.fromEntries(fields.map((field) => [field.key, field.key === 'kind' ? 'Port' : field.key === 'calculationBase' ? 'Assessable Value' : ''])) as Record<string, string>;

export const SystemSettingsPage: React.FC<{ feature: string }> = ({ feature }) => {
  const { session, can, notify } = useAuth();
  const [rows, setRows] = useState<Setting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const category = categories[feature];
  const fields = category?.fields || [];
  const storageModule = feature === 'Branch Management' ? 'Branch Management' : SETTINGS_MODULE;
  const modulePermission = feature === 'Branch Management' ? 'users' : 'company';

  const load = useCallback(async () => {
    if (!category) { setLoading(false); return; }
    setLoading(true); setError('');
    try { const result = await apiRequest<{ records: Setting[] }>(`/workspace-records?module=${encodeURIComponent(storageModule)}`); setRows(result.records.filter((row) => row.data.settingType === category.type)); }
    catch (reason) { const message = reason instanceof Error ? reason.message : 'Unable to load settings records.'; setError(message); notify('error', message); }
    finally { setLoading(false); }
  }, [category, notify, storageModule]);
  useEffect(() => { void load(); }, [load, session?.tenant.id]);
  const visible = useMemo(() => rows.filter((row) => Object.values(row.data).join(' ').toLowerCase().includes(search.toLowerCase())), [rows, search]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!category) return;
    if (feature === 'Tax Configuration' && (Number(form.ratePct) < 0 || Number(form.ratePct) > 100)) { notify('error', 'Enter a reference rate between 0 and 100 percent.'); return; }
    const data = { ...form, settingType: category.type, status: form.status || 'Active' };
    try {
      if (editing) await apiRequest(`/workspace-records/${editing}`, { method: 'PATCH', body: { data } });
      else await apiRequest('/workspace-records', { method: 'POST', body: { moduleKey: storageModule, data } });
      notify('success', editing ? 'Setting record updated.' : 'Setting record saved.'); setFormOpen(false); setEditing(null); setForm(blank(fields)); await load();
    } catch (reason) { notify('error', reason instanceof Error ? reason.message : 'Unable to save settings record.'); }
  };
  const remove = async (id: number) => {
    try { await apiRequest(`/workspace-records/${id}`, { method: 'DELETE' }); setRows((current) => current.filter((row) => row.id !== id)); notify('success', 'Setting record deleted.'); }
    catch (reason) { notify('error', reason instanceof Error ? reason.message : 'Unable to delete setting record.'); }
  };

  if (!category) return <div className="space-y-5"><header><p className="text-xs font-semibold uppercase tracking-wide text-blue-700">{feature === 'Branch Management' ? 'User & access administration' : 'Company administration'}</p><h1 className="mt-1 text-2xl font-bold">{feature}</h1><p className="mt-1 text-sm text-slate-500">Database maintenance and backup operations are managed by the hosting environment.</p></header><div className="grid gap-4 lg:grid-cols-2"><section className="rounded-xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><div className="flex items-center gap-3"><Database className="h-5 w-5 text-blue-700"/><h2 className="font-semibold">{feature === 'Backup & Restore' ? 'Backup and restore service' : 'Database runtime'}</h2></div>{feature === 'Backup & Restore' ? <><p className="mt-3 text-sm text-slate-600 dark:text-slate-300">No application backup or restore job is configured for this workspace. Restore controls are unavailable until a verified backup provider and recovery procedure are connected.</p><span className="mt-4 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">Not configured</span></> : <><p className="mt-3 text-sm text-slate-600 dark:text-slate-300">The active API uses MySQL with tenant-scoped migrations. Database credentials and direct query controls are not exposed in this business workspace.</p><span className="mt-4 inline-flex rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-900">MySQL runtime · managed by server</span></>}</section><section className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"><ShieldAlert className="h-5 w-5"/><h2 className="mt-2 font-semibold">Controlled operation</h2><p className="mt-2 text-sm">No placeholder buttons are shown for operations that are not backed by a configured service. Contact the system administrator to configure and verify infrastructure-level backups.</p></section></div></div>;

  return <div className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-blue-700">{feature === 'Branch Management' ? 'User & access administration' : 'Company administration'}</p><h1 className="mt-1 text-2xl font-bold">{feature}</h1><p className="mt-1 max-w-3xl text-sm text-slate-500">{category.description} Records belong to {session?.tenant.name}.</p></div>{can(`${modulePermission}:create`) && <button type="button" onClick={() => { setEditing(null); setForm(blank(fields)); setFormOpen(true); }} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white"><Plus className="h-4 w-4"/>{feature === 'Branch Management' ? 'Add branch' : 'Add setting'}</button>}</header>
    {feature === 'Tax Configuration' && <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">Reference only: saved rates do not automatically calculate customs duty or replace the current Bangladesh Customs tariff.</div>}
    <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs text-slate-500">Reference records</p><p className="mt-1 text-2xl font-bold">{rows.length}</p></div><div className="rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs text-slate-500">Active</p><p className="mt-1 text-2xl font-bold">{rows.filter((row) => row.data.status !== 'Inactive').length}</p></div><div className="rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs text-slate-500">Scope</p><p className="mt-1 truncate text-sm font-semibold">{session?.tenant.companyCode}</p></div></div>
    {formOpen && <form onSubmit={save} className="grid gap-3 rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-3"><div className="sm:col-span-2 lg:col-span-3"><h2 className="font-semibold">{editing ? 'Edit setting record' : 'New setting record'}</h2><p className="text-xs text-slate-500">Changes are saved to the tenant configuration register and recorded in the audit log.</p></div>{fields.map((field) => <label key={field.key} className="text-xs font-medium text-slate-600 dark:text-slate-300">{field.label}{field.required && ' *'}{field.type === 'select' ? <select required={field.required} value={form[field.key] || ''} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} className="mt-1 w-full rounded-lg border p-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="">Select…</option>{field.options?.map((option) => <option key={option}>{option}</option>)}</select> : <input required={field.required} type={field.type || 'text'} min={field.type === 'number' ? '0' : undefined} max={field.type === 'number' ? '100' : undefined} step={field.type === 'number' ? '0.01' : undefined} value={form[field.key] || ''} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} className="mt-1 w-full rounded-lg border p-2 text-sm dark:border-slate-700 dark:bg-slate-950"/>}</label>)}<label className="text-xs font-medium text-slate-600 dark:text-slate-300">Record status<select value={form.status || 'Active'} onChange={(event) => setForm({ ...form, status: event.target.value })} className="mt-1 w-full rounded-lg border p-2 text-sm dark:border-slate-700 dark:bg-slate-950">{statusValues.map((value) => <option key={value}>{value}</option>)}</select></label><div className="flex gap-2 sm:col-span-2 lg:col-span-3"><button disabled={!can(`${modulePermission}:${editing ? 'edit' : 'create'}`)} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save setting</button><button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border px-4 py-2 text-sm dark:border-slate-700">Cancel</button></div></form>}
    <div className="flex items-center gap-2 rounded-lg border bg-white px-3 dark:border-slate-800 dark:bg-slate-900"><Search className="h-4 w-4 text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search configured values" className="w-full bg-transparent py-2 text-sm outline-none"/></div>
    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    <div className="overflow-x-auto rounded-xl border bg-white dark:border-slate-800 dark:bg-slate-900"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800"><tr>{['Code','Name / Description', 'Classification / Detail','Effective period','Status','Actions'].map((label) => <th key={label} className="p-3">{label}</th>)}</tr></thead><tbody className="divide-y dark:divide-slate-800">{loading ? <tr><td colSpan={6} className="p-9 text-center text-slate-500">Loading settings…</td></tr> : visible.length ? visible.map((row) => <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40"><td className="p-3 font-mono-num text-xs">{row.data.code || '—'}</td><td className="p-3 font-medium">{row.data.name}<span className="block text-xs font-normal text-slate-500">{row.data.description || row.data.notes || row.data.source || ''}</span></td><td className="p-3 text-xs">{row.data.kind || row.data.calculationBase || row.data.unit || row.data.location || '—'}{row.data.ratePct && <span className="ml-1">· {row.data.ratePct}%</span>}</td><td className="p-3 text-xs">{row.data.effectiveFrom || '—'}{row.data.effectiveTo && <span className="block text-slate-500">to {row.data.effectiveTo}</span>}</td><td className="p-3 text-xs">{row.data.status || 'Active'}</td><td className="p-3"><div className="flex gap-1">{can(`${modulePermission}:edit`) && <button type="button" aria-label="Edit setting" onClick={() => { setEditing(row.id); setForm({ ...blank(fields), ...row.data }); setFormOpen(true); }} className="rounded border p-1.5 dark:border-slate-700"><Pencil className="h-3.5 w-3.5"/></button>}{can(`${modulePermission}:delete`) && <button type="button" aria-label="Delete setting" onClick={() => void remove(row.id)} className="rounded border p-1.5 text-red-700 dark:border-slate-700"><Trash2 className="h-3.5 w-3.5"/></button>}</div></td></tr>) : <tr><td colSpan={6} className="p-9 text-center text-slate-500">No setting records configured.</td></tr>}</tbody></table></div>
  </div>;
};
