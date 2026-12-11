import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileCheck2, FileText, Plus, Search, Trash2, Upload } from 'lucide-react';
import { apiRequest } from '../../../../src/lib/api';
import { PrintRecordButton } from '../../../../src/components/PrintRecordButton';
import { useAuth } from '../../hooks/useAuth';

type DocumentRow = { id: number; clientId: number | null; jobId: number | null; title: string; documentType: string; reference: string; jobNumber: string; clientName: string; expiryDate: string; verificationStatus: string; verifiedAt: string | null; verificationRemarks: string; fileName: string; mimeType: string; sizeBytes: number; createdAt: string };
type ClientOption = { id: number; companyName: string; clientCode: string };
type JobOption = { id: number; clientId: number; jobNumber: string; clientName: string; jobType: string; status?: string };
const documentRequirements: Record<string, string[]> = {
  Import: ['Bill of Lading', 'Commercial Invoice', 'Packing List', 'Proforma Invoice', 'LC / TT Information', 'Import General Manifest (IGM)', 'Bill of Entry', 'Delivery Order'],
  Export: ['Export Invoice', 'Packing List', 'EXP Form', 'Bill of Export', 'Let Export Order (LEO)'],
};
const blank = { title: '', documentType: 'Bill of Lading', reference: '', clientId: '', jobId: '', expiryDate: '' };
const readableSize = (size: number) => size < 1024 ? `${size} B` : `${(size / 1024).toFixed(0)} KB`;
const aliases: Record<string, string[]> = {
  'Export Invoice': ['Export Invoice', 'Commercial Invoice'],
  'Bill of Export': ['Bill of Export', 'Shipping Bill'],
  'Delivery Order': ['Delivery Order'],
  'Let Export Order (LEO)': ['Let Export Order', 'LEO'],
  'Import General Manifest (IGM)': ['Import General Manifest', 'IGM'],
  'LC / TT Information': ['LC / TT'],
};
const matchesRequirement = (documentType: string, requirement: string) => {
  const type = documentType.toLowerCase();
  return (aliases[requirement] || [requirement]).some((alias) => type.includes(alias.toLowerCase()));
};

export const DocumentArchivePage: React.FC<{ initialFeature?: string }> = ({ initialFeature }) => {
  const { can } = useAuth();
  const canCreateDocuments = can('customs:create') || can('clients:create');
  const canDeleteDocuments = can('customs:delete') || can('clients:delete');
  const canVerifyDocuments = can('customs:edit') || can('clients:edit');
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [jobs, setJobs] = useState<JobOption[]>([]);
  const [form, setForm] = useState(blank);
  const [file, setFile] = useState<File | null>(null);
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  const refresh = async () => {
    try { const data = await apiRequest<{ documents: DocumentRow[] }>('/documents'); setDocuments(data.documents); setError(''); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load archive.'); }
  };
  useEffect(() => { void refresh(); }, []);
  useEffect(() => {
    Promise.all([
      can('clients:view') ? apiRequest<{ clients: ClientOption[] }>('/clients').then((result) => result.clients).catch(() => []) : Promise.resolve([]),
      can('jobs:view') ? apiRequest<{ jobs: JobOption[] }>('/jobs').then((result) => result.jobs).catch(() => []) : Promise.resolve([]),
    ]).then(([clientRows, jobRows]) => { setClients(clientRows); setJobs(jobRows); });
  }, [can]);

  const visible = useMemo(() => documents.filter((doc) => {
    const queryMatch = `${doc.title} ${doc.documentType} ${doc.reference} ${doc.jobNumber} ${doc.clientName} ${doc.fileName}`.toLowerCase().includes(search.toLowerCase());
    const expiryMatch = initialFeature !== 'Document Expiry Alerts' || Boolean(doc.expiryDate && Math.ceil((new Date(`${doc.expiryDate}T00:00:00+06:00`).getTime() - Date.now()) / 86400000) <= 30);
    const clientMatch = initialFeature !== 'Client Documents' || !clientFilter || String(doc.clientId) === clientFilter;
    const verificationMatch = initialFeature !== 'Document Verification' || doc.verificationStatus === 'Pending Verification';
    const documentTypeMatch = initialFeature !== 'Proforma Invoice' || matchesRequirement(doc.documentType, 'Proforma Invoice');
    return queryMatch && expiryMatch && clientMatch && verificationMatch && documentTypeMatch;
  }), [documents, search, initialFeature, clientFilter]);

  const upload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file) { setError('Choose a PDF, JPEG or PNG file first.'); return; }
    if (file.size > 1_000_000) { setError('File must be smaller than 1 MB.'); return; }
    setBusy(true); setError('');
    try {
      const fileDataBase64 = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onerror = () => reject(new Error('Could not read file.')); reader.onload = () => resolve(String(reader.result)); reader.readAsDataURL(file); });
      await apiRequest('/documents', { method: 'POST', body: { ...form, clientId: form.clientId ? Number(form.clientId) : null, jobId: form.jobId ? Number(form.jobId) : null, fileName: file.name, mimeType: file.type, fileDataBase64 } });
      setForm(blank); setFile(null); setOpen(false); await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Upload failed.'); }
    finally { setBusy(false); }
  };
  const uploadForJob = (job: JobOption) => { setForm({ ...blank, documentType: job.jobType === 'Export' ? 'Export Invoice' : 'Bill of Lading', clientId: String(job.clientId), jobId: String(job.id) }); setFile(null); setOpen(true); };
  const openUpload = () => { setForm({ ...blank, documentType: initialFeature === 'Proforma Invoice' ? 'Proforma Invoice' : blank.documentType }); setFile(null); setOpen((value) => !value); };
  const download = async (doc: DocumentRow) => {
    try { const result = await apiRequest<{ fileName: string; mimeType: string; fileDataBase64: string }>(`/documents/${doc.id}/download`); const raw = atob(result.fileDataBase64); const bytes = Uint8Array.from(raw, (char) => char.charCodeAt(0)); const url = URL.createObjectURL(new Blob([bytes], { type: result.mimeType })); const link = document.createElement('a'); link.href = url; link.download = result.fileName; link.click(); URL.revokeObjectURL(url); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Download failed.'); }
  };
  const remove = async (doc: DocumentRow) => { try { await apiRequest(`/documents/${doc.id}`, { method: 'DELETE' }); setDocuments((current) => current.filter((row) => row.id !== doc.id)); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Delete failed.'); } };
  const decideVerification = async (doc: DocumentRow, status: 'Verified' | 'Rejected') => {
    try { await apiRequest(`/documents/${doc.id}/verification`, { method: 'PATCH', body: { status } }); await refresh(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not record document verification.'); }
  };

  const checklist = jobs.map((job) => {
    const requirements = documentRequirements[job.jobType] || [];
    const linked = documents.filter((doc) => doc.jobId === job.id);
    const items = requirements.map((requirement) => ({ requirement, documents: linked.filter((doc) => matchesRequirement(doc.documentType, requirement)) }));
    return { job, items, completed: items.filter((item) => item.documents.length > 0).length };
  }).filter((item) => item.items.length > 0);
  const checklistJobs = checklist.filter(({ job }) => `${job.jobNumber} ${job.clientName} ${job.jobType}`.toLowerCase().includes(search.toLowerCase()));

  return <main className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Customs Documentation</p>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold"><FileText className="h-6 w-6 text-blue-700"/>{initialFeature === 'Document Checklist' ? 'Shipment Document Checklist' : initialFeature === 'Document Verification' ? 'Document Verification Queue' : initialFeature === 'Document Expiry Alerts' ? 'Documents Expiring Soon' : initialFeature === 'Proforma Invoice' ? 'Import Proforma Invoices' : 'Customs Document Archive'}</h1>
        <p className="mt-1 text-sm text-slate-500">Store shipment-linked PDFs and images in your company workspace. Maximum file size: 1 MB.{initialFeature === 'Document Expiry Alerts' ? ' Showing documents expiring within 30 days or already expired.' : ''}{initialFeature === 'Document Checklist' ? ' Required documents are checked against actual files uploaded to each shipment.' : ''}{initialFeature === 'Document Verification' ? ' Uploaded documents awaiting a recorded verification decision.' : ''}</p>
      </div>
      {canCreateDocuments && <button type="button" onClick={openUpload} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"><Plus className="h-4 w-4"/>Upload document</button>}
    </header>
    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
    {open && <form onSubmit={upload} className="grid gap-3 rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-3">
      <label className="text-sm">Document title<input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className="mt-1 w-full rounded-lg border p-2 dark:bg-slate-950"/></label>
      <label className="text-sm">Document type<select value={form.documentType} onChange={(event) => setForm({ ...form, documentType: event.target.value })} className="mt-1 w-full rounded-lg border p-2 dark:bg-slate-950">{['Bill of Lading', 'Commercial Invoice', 'Export Invoice', 'Packing List', 'Proforma Invoice', 'LC / TT Information', 'Import General Manifest (IGM)', 'Bill of Entry', 'Bill of Export', 'EXP Form', 'Customs Assessment', 'Delivery Order', 'Let Export Order (LEO)', 'Other'].map((type) => <option key={type}>{type}</option>)}</select></label>
      <label className="text-sm">Document / declaration reference<input value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} className="mt-1 w-full rounded-lg border p-2 dark:bg-slate-950"/></label>
      <label className="text-sm">Client / importer / exporter<select value={form.clientId} onChange={(event) => setForm({ ...form, clientId: event.target.value, jobId: '' })} className="mt-1 w-full rounded-lg border p-2 dark:bg-slate-950"><option value="">No client link</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.clientCode} · {client.companyName}</option>)}</select></label>
      <label className="text-sm">Linked shipment / job<select value={form.jobId} onChange={(event) => { const job = jobs.find((item) => String(item.id) === event.target.value); setForm({ ...form, jobId: event.target.value, clientId: job ? String(job.clientId) : form.clientId }); }} className="mt-1 w-full rounded-lg border p-2 dark:bg-slate-950"><option value="">No shipment link</option>{jobs.filter((job) => !form.clientId || String(job.clientId) === form.clientId).map((job) => <option key={job.id} value={job.id}>{job.jobNumber} · {job.clientName} · {job.jobType}</option>)}</select></label>
      <label className="text-sm">Expiry date (optional)<input type="date" value={form.expiryDate} onChange={(event) => setForm({ ...form, expiryDate: event.target.value })} className="mt-1 w-full rounded-lg border p-2 dark:bg-slate-950"/></label>
      <label className="text-sm">File (PDF, JPEG or PNG)<input required type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => setFile(event.target.files?.[0] || null)} className="mt-1 block w-full text-sm"/></label>
      <div className="sm:col-span-2 lg:col-span-3"><button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"><Upload className="h-4 w-4"/>{busy ? 'Uploading…' : 'Save to archive'}</button></div>
    </form>}
    <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-white px-3 dark:border-slate-800 dark:bg-slate-900"><Search className="h-4 w-4 text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={initialFeature === 'Document Checklist' ? 'Search shipment or client' : 'Search title, shipment, client, or reference'} className="min-w-40 flex-1 bg-transparent py-2 text-sm outline-none"/>{initialFeature === 'Client Documents' && <select aria-label="Filter documents by client" value={clientFilter} onChange={(event) => setClientFilter(event.target.value)} className="rounded-lg border p-2 text-sm dark:bg-slate-950"><option value="">All clients</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.clientCode} · {client.companyName}</option>)}</select>}</div>
    {initialFeature === 'Document Checklist' ? <section className="space-y-3">{checklistJobs.length ? checklistJobs.map(({ job, items, completed }) => <article key={job.id} className="overflow-hidden rounded-xl border bg-white dark:border-slate-800 dark:bg-slate-900"><header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 dark:border-slate-800"><div><h2 className="font-semibold">{job.jobNumber} <span className="ml-1 rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">{job.jobType}</span></h2><p className="text-xs text-slate-500">{job.clientName}{job.status ? ` · ${job.status}` : ''}</p></div><div className="flex items-center gap-3"><span className={`text-sm font-semibold ${completed === items.length ? 'text-emerald-700' : 'text-amber-700'}`}>{completed}/{items.length} uploaded</span>{canCreateDocuments && <button type="button" onClick={() => uploadForJob(job)} className="rounded-lg border px-3 py-1.5 text-xs font-medium dark:border-slate-700">Upload for shipment</button>}</div></header><div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3">{items.map(({ requirement, documents: matched }) => <div key={requirement} className={`rounded-lg border p-3 ${matched.length ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/20' : 'border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/20'}`}><p className="flex items-center gap-2 text-sm font-medium">{matched.length ? <FileCheck2 className="h-4 w-4 text-emerald-700"/> : <FileText className="h-4 w-4 text-amber-700"/>}{requirement}</p>{matched.length ? <p className="mt-1 truncate text-xs text-slate-500">{matched.map((doc) => doc.title).join(', ')}</p> : <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">Missing from shipment archive</p>}</div>)}</div></article>) : <div className="rounded-xl border bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">No import/export shipments found for this checklist view.</div>}</section> : <section className="overflow-hidden rounded-xl border bg-white dark:border-slate-800 dark:bg-slate-900">{visible.length ? visible.map((doc) => <article key={doc.id} className="flex flex-wrap items-start justify-between gap-3 border-b p-4 last:border-0"><div className="flex min-w-0 items-start gap-3"><div className="rounded-lg bg-blue-50 p-2 text-blue-700 dark:bg-blue-950"><FileText className="h-5 w-5"/></div><div className="min-w-0"><h2 className="truncate font-semibold">{doc.title}</h2><p className="text-xs text-slate-500">{doc.documentType} · {doc.fileName} · {readableSize(doc.sizeBytes)}</p><p className="mt-1 text-xs text-slate-500">{[doc.clientName, doc.jobNumber && `Job ${doc.jobNumber}`, doc.reference && `Ref ${doc.reference}`].filter(Boolean).join(' · ') || 'No shipment link provided'} · {new Date(doc.createdAt).toLocaleDateString()}{doc.expiryDate ? ` · Expires ${doc.expiryDate}` : ''}</p>{initialFeature === 'Document Verification' && doc.verificationRemarks && <p className="mt-1 text-xs text-slate-500">Decision note: {doc.verificationRemarks}</p>}{initialFeature === 'Document Verification' && doc.verifiedAt && <p className="text-xs text-slate-500">Decision recorded {new Date(doc.verifiedAt).toLocaleString('en-BD', { timeZone: 'Asia/Dhaka' })}</p>}</div></div><div className="flex flex-wrap gap-2">{initialFeature === 'Document Verification' && canVerifyDocuments && doc.verificationStatus === 'Pending Verification' && <><button type="button" onClick={() => void decideVerification(doc, 'Verified')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium text-white">Verify</button><button type="button" onClick={() => void decideVerification(doc, 'Rejected')} className="rounded-lg border border-red-300 px-3 py-2 text-xs font-medium text-red-700">Reject</button></>}<PrintRecordButton title="Customs document record" reference={doc.reference || doc.fileName} fields={[{ label: 'Document title', value: doc.title }, { label: 'Document type', value: doc.documentType }, { label: 'Client', value: doc.clientName }, { label: 'Shipment', value: doc.jobNumber }, { label: 'Reference', value: doc.reference }, { label: 'File name', value: doc.fileName }, { label: 'File size', value: readableSize(doc.sizeBytes) }, { label: 'Expiry date', value: doc.expiryDate || 'Not specified' }, { label: 'Verification status', value: doc.verificationStatus || 'Pending Verification' }, { label: 'Uploaded', value: new Date(doc.createdAt).toLocaleString('en-BD', { timeZone: 'Asia/Dhaka' }) }]} /><button type="button" onClick={() => void download(doc)} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-medium dark:border-slate-700"><Download className="h-4 w-4"/>Download</button>{canDeleteDocuments && <button type="button" aria-label={`Delete ${doc.title}`} onClick={() => void remove(doc)} className="rounded-lg border p-2 text-red-600 dark:border-slate-700"><Trash2 className="h-4 w-4"/></button>}</div></article>) : <div className="p-12 text-center"><FileText className="mx-auto h-8 w-8 text-slate-300"/><p className="mt-2 font-medium">{initialFeature === 'Document Verification' ? 'No documents await verification' : 'No matching documents'}</p><p className="text-sm text-slate-500">Upload a shipment document to start your archive.</p></div>}</section>}
  </main>;
};
