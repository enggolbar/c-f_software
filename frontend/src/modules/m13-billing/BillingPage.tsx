import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, Plus, Search, X } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { formatBdt, t } from '../../services/i18n';
import { useAuth } from '../../hooks/useAuth';
import { PrintRecordButton } from '../../../../src/components/PrintRecordButton';

interface InvoiceRow {
  id: number;
  invoiceNumber: string;
  invoiceType: 'Service Invoice' | 'Expense Reimbursement' | 'Proforma Invoice';
  clientId: number;
  clientName: string;
  jobId: number | null;
  jobNumber: string | null;
  invoiceDate: string;
  dueDate: string;
  serviceAmountBdt: string;
  recoverableAmountBdt: string;
  vatAmountBdt: string;
  totalAmountBdt: string;
  paidAmountBdt: string;
  dueAmountBdt: string;
  status: 'Draft' | 'Issued' | 'Partially Paid' | 'Paid';
  notes: string;
}

interface ClientOption {
  id: number;
  clientCode: string;
  companyName: string;
}

interface JobOption {
  id: number;
  jobNumber: string;
  clientId: number;
}
interface InvoiceAdjustment { id: number; invoiceId: number; invoiceNumber: string; clientName: string; noteNumber: string; noteType: 'Credit Note' | 'Debit Note'; noteDate: string; amountBdt: string; reason: string; voucherId: number; }

const emptyForm = {
  invoiceNumber: '',
  invoiceType: 'Service Invoice' as InvoiceRow['invoiceType'],
  clientId: 0,
  jobId: null as number | null,
  invoiceDate: new Date().toISOString().slice(0, 10),
  dueDate: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
  serviceAmountBdt: '0',
  recoverableAmountBdt: '0',
  vatAmountBdt: '0',
  notes: '',
};

export const BillingPage: React.FC<{ initialDueOnly?: boolean; initialFeature?: string }> = ({ initialDueOnly = false, initialFeature }) => {
  const { session, lang, can, notify } = useAuth();
  const [invoicesList, setInvoicesList] = useState<InvoiceRow[]>([]);
  const [clientsList, setClientsList] = useState<ClientOption[]>([]);
  const [jobsList, setJobsList] = useState<JobOption[]>([]);
  const [invoicePrefix, setInvoicePrefix] = useState('INV-');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [invoiceFilter, setInvoiceFilter] = useState(initialDueOnly ? 'due' : 'all');
  const [modalOpen, setModalOpen] = useState(false);
  const [paymentModalInv, setPaymentModalInv] = useState<InvoiceRow | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentAccountCode, setPaymentAccountCode] = useState('1020');
  const [paymentReference, setPaymentReference] = useState('');
  const [advanceModalOpen, setAdvanceModalOpen] = useState(false);
  const [advanceForm, setAdvanceForm] = useState({ clientId: 0, amountBdt: '', transactionDate: new Date().toISOString().slice(0, 10), paymentAccountCode: '1020', referenceNo: '' });
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [adjustments, setAdjustments] = useState<InvoiceAdjustment[]>([]);
  const [adjustmentOpen, setAdjustmentOpen] = useState(false);
  const [adjustmentForm, setAdjustmentForm] = useState({ invoiceId: 0, noteType: 'Credit Note' as InvoiceAdjustment['noteType'], noteNumber: '', noteDate: new Date().toISOString().slice(0, 10), amountBdt: '', reason: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, clientRes, jobsRes, companyRes, adjustmentRes] = await Promise.all([
        apiRequest<{ invoices: InvoiceRow[] }>('/invoices'),
        apiRequest<{ clients: ClientOption[] }>('/clients'),
        apiRequest<{ jobs: JobOption[] }>('/jobs'),
        apiRequest<{ company: { invoicePrefix: string } }>('/company').catch(() => ({ company: { invoicePrefix: 'INV-' } })),
        apiRequest<{ adjustments: InvoiceAdjustment[] }>('/invoices/adjustments').catch(() => ({ adjustments: [] })),
      ]);
      setInvoicesList(invRes.invoices);
      setClientsList(clientRes.clients);
      setJobsList(jobsRes.jobs);
      setInvoicePrefix(companyRes.company.invoicePrefix || 'INV-');
      setAdjustments(adjustmentRes.adjustments);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to load invoices.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const handleAdjustment = async (event: React.FormEvent) => {
    event.preventDefault();
    const invoice = invoicesList.find(row => row.id === Number(adjustmentForm.invoiceId));
    if (!invoice) return;
    setSaving(true);
    try {
      await apiRequest(`/invoices/${invoice.id}/adjustments`, { method: 'POST', body: { ...adjustmentForm, amountBdt: Number(adjustmentForm.amountBdt) } });
      notify('success', `${adjustmentForm.noteType} ${adjustmentForm.noteNumber} posted to invoice and ledger`);
      setAdjustmentOpen(false);
      await loadData();
    } catch (err: unknown) { notify('error', err instanceof Error ? err.message : 'Unable to post adjustment note.'); }
    finally { setSaving(false); }
  };

  useEffect(() => {
    loadData();
  }, [loadData, session?.tenant.id]);

  useEffect(() => {
    if (!initialFeature) return;
    if (initialFeature === 'Proforma Invoice') setInvoiceFilter('proforma');
    else if (['Due Invoice List', 'Money Receipt', 'Accounts Receivable', 'Client Payment Collection'].includes(initialFeature)) setInvoiceFilter('due');
    else if (initialFeature === 'Advance Payment') setInvoiceFilter('all');
    else if (initialFeature === 'Invoice Payment Status') setInvoiceFilter('all');
    if (['Create Client Invoice', 'Final Invoice', 'Service Charge Invoice', 'Proforma Invoice'].includes(initialFeature)) {
      setInvoiceFilter('all');
      const seq = String(invoicesList.length + 101).padStart(4, '0');
      const year = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric' }).format(new Date());
      setForm({ ...emptyForm, invoiceNumber: `${invoicePrefix}${year}-${seq}`, invoiceType: initialFeature === 'Proforma Invoice' ? 'Proforma Invoice' : 'Service Invoice', clientId: clientsList[0]?.id || 0 });
      setModalOpen(true);
    }
  }, [initialFeature]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/invoices', { method: 'POST', body: form });
      notify('success', `Issued invoice ${form.invoiceNumber.toUpperCase()}`);
      setModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to issue invoice.');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalInv) return;
    setSaving(true);
    try {
      await apiRequest(`/invoices/${paymentModalInv.id}/payment`, {
        method: 'POST',
        body: { amountBdt: Number(paymentAmount), paymentDate, paymentAccountCode, referenceNo: paymentReference },
      });
      notify('success', `Recorded payment of ${formatBdt(paymentAmount)} on ${paymentModalInv.invoiceNumber}`);
      setPaymentModalInv(null);
      setPaymentAmount('');
      await loadData();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setSaving(false);
    }
  };

  const handleClientAdvance = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/accounting/client-advances', { method: 'POST', body: { ...advanceForm, amountBdt: Number(advanceForm.amountBdt) } });
      notify('success', 'Client advance received and posted to the ledger.');
      setAdvanceModalOpen(false);
      setAdvanceForm({ clientId: 0, amountBdt: '', transactionDate: new Date().toISOString().slice(0, 10), paymentAccountCode: '1020', referenceNo: '' });
      await loadData();
    } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to record client advance.'); }
    finally { setSaving(false); }
  };

  const issuedInvoices = invoicesList.filter((invoice) => invoice.invoiceType !== 'Proforma Invoice');
  const todayDhaka = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const overdueInvoices = issuedInvoices.filter((invoice) => Number(invoice.dueAmountBdt) > 0 && invoice.dueDate && invoice.dueDate < todayDhaka);
  const totalBilled = issuedInvoices.reduce((s, i) => s + Number(i.totalAmountBdt || 0), 0);
  const totalCollected = issuedInvoices.reduce((s, i) => s + Number(i.paidAmountBdt || 0), 0);
  const totalDue = issuedInvoices.reduce((s, i) => s + Number(i.dueAmountBdt || 0), 0);
  const visibleInvoices = invoicesList.filter((invoice) => {
    const query = search.trim().toLowerCase();
    const matches = !query || `${invoice.invoiceNumber} ${invoice.clientName} ${invoice.jobNumber || ''} ${invoice.status}`.toLowerCase().includes(query);
    const due = Number(invoice.dueAmountBdt || 0);
    const matchesFilter = invoiceFilter === 'all' || (invoiceFilter === 'due' && due > 0 && invoice.invoiceType !== 'Proforma Invoice') || (invoiceFilter === 'overdue' && overdueInvoices.some((item) => item.id === invoice.id)) || (invoiceFilter === 'paid' && invoice.status === 'Paid') || (invoiceFilter === 'proforma' && invoice.invoiceType === 'Proforma Invoice');
    return matches && matchesFilter;
  });

  const previewTotal =
    (Number(form.serviceAmountBdt) || 0) +
    (Number(form.recoverableAmountBdt) || 0) +
    (Number(form.vatAmountBdt) || 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t(lang, 'navBilling')}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            C&F Agency Commission separated from Recoverable Customs/Port Disbursements · Partial & Full Payment Collection
          </p>
          {initialFeature && <p className="mt-1 text-xs font-medium text-blue-700 dark:text-blue-400">{initialFeature}{initialFeature === 'Money Receipt' ? ' · Select an outstanding invoice to record a client receipt' : initialFeature === 'Invoice Payment Status' ? ' · Invoice rows show billed, collected and remaining due with settlement status' : initialFeature === 'Advance Payment' ? ' · Record a client-linked receipt that updates the advance liability ledger and client balance' : ''}</p>}
        </div>
          {initialFeature === 'Credit Note / Debit Note' && can('billing:edit') && <button type="button" onClick={() => { const seq = adjustments.length + 1; setAdjustmentForm({ invoiceId: issuedInvoices[0]?.id || 0, noteType: 'Credit Note', noteNumber: `CN-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`, noteDate: new Date().toISOString().slice(0, 10), amountBdt: '', reason: '' }); setAdjustmentOpen(true); }} className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white">Create Credit / Debit Note</button>}
          {initialFeature === 'Advance Payment' && can('accounting:create') && <button type="button" onClick={() => { setAdvanceForm({ ...advanceForm, clientId: clientsList[0]?.id || 0 }); setAdvanceModalOpen(true); }} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"><Banknote className="h-4 w-4"/>Record Client Advance</button>}
          {can('billing:create') && (
          <button
            type="button"
            onClick={() => {
              const seq = String(invoicesList.length + 101).padStart(4, '0');
              const year = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric' }).format(new Date());
              setForm({
                ...emptyForm,
                invoiceNumber: `${invoicePrefix}${year}-${seq}`,
                clientId: clientsList[0]?.id || 0,
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Issue Client Invoice</span>
          </button>
        )}
      </div>

      {initialFeature === 'Credit Note / Debit Note' && <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><div><h2 className="font-semibold">Posted Credit & Debit Notes</h2><p className="text-xs text-slate-500">Notes adjust the invoice balance and post a balanced journal voucher. This workflow adjusts agency service fees only; recoverable duty, port costs and VAT are excluded.</p></div><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b text-slate-500"><th className="p-2">Note</th><th className="p-2">Invoice / Client</th><th className="p-2">Date</th><th className="p-2">Reason</th><th className="p-2 text-right">Amount</th></tr></thead><tbody className="divide-y">{adjustments.map(note => <tr key={note.id}><td className="p-2"><strong>{note.noteNumber}</strong><div>{note.noteType}</div></td><td className="p-2">{note.invoiceNumber}<div>{note.clientName}</div></td><td className="p-2">{note.noteDate}</td><td className="p-2">{note.reason}</td><td className="p-2 text-right">{formatBdt(note.amountBdt)}</td></tr>)}{!adjustments.length && <tr><td colSpan={5} className="p-6 text-center text-slate-500">No adjustment notes posted yet.</td></tr>}</tbody></table></div></section>}

      {advanceModalOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><form onSubmit={handleClientAdvance} className="w-full max-w-lg space-y-4 rounded-xl bg-white p-6 shadow-xl dark:bg-slate-900"><div className="flex items-start justify-between"><div><h2 className="font-semibold">Receive Client Advance</h2><p className="mt-1 text-xs text-slate-500">Posts cash/bank debit against client advance liability and updates the client advance balance.</p></div><button type="button" onClick={() => setAdvanceModalOpen(false)} aria-label="Close"><X className="h-4 w-4"/></button></div><label className="block text-xs">Client<select required value={advanceForm.clientId} onChange={event=>setAdvanceForm({...advanceForm,clientId:Number(event.target.value)})} className="mt-1 w-full rounded border p-2 dark:bg-slate-950"><option value={0} disabled>Select client</option>{clientsList.map(client=><option key={client.id} value={client.id}>{client.clientCode} · {client.companyName}</option>)}</select></label><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="text-xs">Amount (BDT)<input type="number" required min="0.01" max="1000000000" step="0.01" value={advanceForm.amountBdt} onChange={event=>setAdvanceForm({...advanceForm,amountBdt:event.target.value})} className="mt-1 w-full rounded border p-2 dark:bg-slate-950"/></label><label className="text-xs">Receipt Date<input type="date" required value={advanceForm.transactionDate} onChange={event=>setAdvanceForm({...advanceForm,transactionDate:event.target.value})} className="mt-1 w-full rounded border p-2 dark:bg-slate-950"/></label></div><label className="block text-xs">Deposit To<select value={advanceForm.paymentAccountCode} onChange={event=>setAdvanceForm({...advanceForm,paymentAccountCode:event.target.value})} className="mt-1 w-full rounded border p-2 dark:bg-slate-950"><option value="1020">1020 · Bank Operating Account</option><option value="1010">1010 · Cash in Hand</option></select></label><label className="block text-xs">Bank / Receipt Reference<input maxLength={80} value={advanceForm.referenceNo} onChange={event=>setAdvanceForm({...advanceForm,referenceNo:event.target.value})} className="mt-1 w-full rounded border p-2 dark:bg-slate-950"/></label><button disabled={saving||!clientsList.length} className="w-full rounded-lg bg-emerald-700 p-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Posting…' : 'Record Advance & Post Receipt'}</button></form></div>}

      {adjustmentOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><form onSubmit={handleAdjustment} className="w-full max-w-lg space-y-4 rounded-xl bg-white p-6 shadow-xl dark:bg-slate-900"><div className="flex justify-between"><h2 className="font-semibold">Post Credit / Debit Note</h2><button type="button" onClick={() => setAdjustmentOpen(false)}><X className="h-4 w-4"/></button></div><label className="block text-xs">Issued Invoice<select required value={adjustmentForm.invoiceId} onChange={e=>setAdjustmentForm({...adjustmentForm,invoiceId:Number(e.target.value)})} className="mt-1 w-full rounded border p-2 dark:bg-slate-950">{issuedInvoices.map(i=><option key={i.id} value={i.id}>{i.invoiceNumber} · {i.clientName} · Due {formatBdt(i.dueAmountBdt)}</option>)}</select></label><div className="grid grid-cols-2 gap-3"><label className="text-xs">Note Type<select value={adjustmentForm.noteType} onChange={e=>setAdjustmentForm({...adjustmentForm,noteType:e.target.value as InvoiceAdjustment['noteType'],noteNumber:e.target.value==='Credit Note'?adjustmentForm.noteNumber.replace(/^DN/,'CN'):adjustmentForm.noteNumber.replace(/^CN/,'DN')})} className="mt-1 w-full rounded border p-2 dark:bg-slate-950"><option>Credit Note</option><option>Debit Note</option></select></label><label className="text-xs">Note Number<input required value={adjustmentForm.noteNumber} onChange={e=>setAdjustmentForm({...adjustmentForm,noteNumber:e.target.value})} className="mt-1 w-full rounded border p-2 dark:bg-slate-950"/></label></div><div className="grid grid-cols-2 gap-3"><label className="text-xs">Date<input type="date" required value={adjustmentForm.noteDate} onChange={e=>setAdjustmentForm({...adjustmentForm,noteDate:e.target.value})} className="mt-1 w-full rounded border p-2 dark:bg-slate-950"/></label><label className="text-xs">Amount (BDT)<input type="number" min="0.01" step="0.01" required value={adjustmentForm.amountBdt} onChange={e=>setAdjustmentForm({...adjustmentForm,amountBdt:e.target.value})} className="mt-1 w-full rounded border p-2 dark:bg-slate-950"/></label></div><label className="block text-xs">Reason<textarea required minLength={3} maxLength={500} value={adjustmentForm.reason} onChange={e=>setAdjustmentForm({...adjustmentForm,reason:e.target.value})} className="mt-1 w-full rounded border p-2 dark:bg-slate-950"/></label><button disabled={saving||!issuedInvoices.length} className="w-full rounded-lg bg-blue-700 p-2 text-sm font-semibold text-white disabled:opacity-50">{saving?'Posting…':'Post Note & Journal'}</button></form></div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Billed</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {formatBdt(totalBilled)}
          </div>
          <div className="mt-1 text-xs text-slate-500">{issuedInvoices.length} issued · proformas excluded</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Collected</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400">
            {formatBdt(totalCollected)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Cleared client receipts</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Outstanding Receivables</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-amber-700 dark:text-amber-400">
            {formatBdt(totalDue)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Open issued invoice balances</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Overdue Receivables</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-red-700 dark:text-red-400">{formatBdt(overdueInvoices.reduce((sum, invoice) => sum + Number(invoice.dueAmountBdt), 0))}</div>
          <div className="mt-1 text-xs text-slate-500">{overdueInvoices.length} invoices past due date</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search invoice, client, job or status" className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950"/></div>
        <select aria-label="Filter invoices" value={invoiceFilter} onChange={event=>setInvoiceFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"><option value="all">All invoices</option><option value="due">Outstanding</option><option value="overdue">Overdue</option><option value="paid">Paid</option><option value="proforma">Proforma</option></select>
        <span className="text-xs text-slate-500">Showing {visibleInvoices.length} of {invoicesList.length}</span>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                <th className="py-3 px-4">Invoice & Type</th>
                <th className="py-3 px-4">Client & Job</th>
                <th className="py-3 px-4 text-right">Service Fee</th>
                <th className="py-3 px-4 text-right">Recoverable Disb.</th>
                <th className="py-3 px-4 text-right">Total / Paid</th>
                <th className="py-3 px-4 text-right">Due Balance</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">{t(lang, 'loading')}</td>
                </tr>
              ) : visibleInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">{t(lang, 'noRecords')}</td>
                </tr>
              ) : (
                visibleInvoices.map((inv) => {
                  const due = Number(inv.dueAmountBdt || 0);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-mono-num font-semibold text-slate-900 dark:text-white">
                          {inv.invoiceNumber}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {inv.invoiceType} · {inv.invoiceDate}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-medium text-slate-800 dark:text-slate-200">{inv.clientName}</div>
                        <div className="font-mono-num text-slate-500 mt-0.5">
                          {inv.jobNumber ? `Job: ${inv.jobNumber}` : 'General Account'} · {inv.status}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-900 dark:text-white whitespace-nowrap">
                        {formatBdt(inv.serviceAmountBdt)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatBdt(inv.recoverableAmountBdt)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-white">{formatBdt(inv.totalAmountBdt)}</div>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          Paid: {formatBdt(inv.paidAmountBdt)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold whitespace-nowrap">
                        <span className={due > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}>
                          {formatBdt(due)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <PrintRecordButton title="Client Invoice" reference={inv.invoiceNumber} fields={[
                            { label: 'Invoice Type / Date', value: `${inv.invoiceType} / ${inv.invoiceDate}` },
                            { label: 'Client', value: inv.clientName }, { label: 'Job', value: inv.jobNumber || 'General Account' },
                            { label: 'Due Date', value: inv.dueDate }, { label: 'Service Fee', value: formatBdt(inv.serviceAmountBdt) },
                            { label: 'Recoverable Disbursements', value: formatBdt(inv.recoverableAmountBdt) },
                            { label: 'VAT', value: formatBdt(inv.vatAmountBdt) }, { label: 'Invoice Total', value: formatBdt(inv.totalAmountBdt) },
                            { label: 'Paid', value: formatBdt(inv.paidAmountBdt) }, { label: 'Due Balance', value: formatBdt(inv.dueAmountBdt) },
                            { label: 'Status', value: inv.status }, { label: 'Notes', value: inv.notes },
                          ]} />
                          {due > 0 && can('billing:edit') && inv.invoiceType !== 'Proforma Invoice' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentModalInv(inv);
                                setPaymentAmount(String(due));
                              setPaymentDate(new Date().toISOString().slice(0, 10));
                              setPaymentAccountCode('1020');
                              setPaymentReference('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              <span>Collect</span>
                            </button>
                          ) : (
                            <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Settled</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Invoice Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Issue Client Invoice</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Invoice No. *</label>
                  <input
                    required
                    value={form.invoiceNumber}
                    onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Invoice Type *</label>
                  <select
                    value={form.invoiceType}
                    onChange={(e) =>
                      setForm({ ...form, invoiceType: e.target.value as InvoiceRow['invoiceType'] })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Service Invoice">Service Invoice (Agency Commission)</option>
                    <option value="Expense Reimbursement">Expense Reimbursement (Duty/Port)</option>
                    <option value="Proforma Invoice">Proforma Invoice</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Client *</label>
                  <select
                    required
                    value={form.clientId}
                    onChange={(e) => setForm({ ...form, clientId: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value={0} disabled>Select Client</option>
                    {clientsList.map((c) => (
                      <option key={c.id} value={c.id}>{c.clientCode} — {c.companyName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Linked Job (Optional)</label>
                  <select
                    value={form.jobId ?? ''}
                    onChange={(e) => setForm({ ...form, jobId: e.target.value ? Number(e.target.value) : null })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="">No Specific Job</option>
                    {jobsList.map((j) => (
                      <option key={j.id} value={j.id}>{j.jobNumber}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">C&F Service Fee (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.serviceAmountBdt}
                    onChange={(e) => setForm({ ...form, serviceAmountBdt: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Recoverable Disb. (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.recoverableAmountBdt}
                    onChange={(e) => setForm({ ...form, recoverableAmountBdt: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">VAT on Service (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.vatAmountBdt}
                    onChange={(e) => setForm({ ...form, vatAmountBdt: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="px-4 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-400">Total Payable Invoice Amount:</span>
                <span className="font-mono-num font-bold text-slate-900 dark:text-white">{formatBdt(previewTotal)}</span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700">
                  {t(lang, 'cancel')}
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60">
                  {saving ? 'Issuing...' : 'Issue Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Collection Modal */}
      {paymentModalInv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Record Client Receipt — {paymentModalInv.invoiceNumber}
              </h2>
              <button type="button" onClick={() => setPaymentModalInv(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="p-6 space-y-4">
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Client: <strong className="text-slate-900 dark:text-white">{paymentModalInv.clientName}</strong> · Remaining Due:{' '}
                <strong className="font-mono-num text-amber-700 dark:text-amber-400">
                  {formatBdt(paymentModalInv.dueAmountBdt)}
                </strong>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Received Amount (৳) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  max={Number(paymentModalInv.dueAmountBdt)}
                  step="0.01"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Receipt Date *</label>
                <input type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Deposit To *</label>
                <select value={paymentAccountCode} onChange={(e) => setPaymentAccountCode(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="1020">1020 · Bank Operating Account</option><option value="1010">1010 · Cash in Hand</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Bank / Receipt Reference</label>
                <input value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setPaymentModalInv(null)} className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700">
                  {t(lang, 'cancel')}
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-60">
                  {saving ? 'Recording...' : 'Confirm Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
