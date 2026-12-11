import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Banknote, Plus, X } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { formatBdt, t } from '../../services/i18n';
import { useAuth } from '../../hooks/useAuth';
import { PrintRecordButton } from '../../../../src/components/PrintRecordButton';

interface PaymentRow {
  paymentDate: string;
  amountBdt: string;
  paymentAccountName: string;
  referenceNo: string;
}
interface SupplierBill {
  id: number;
  billNumber: string;
  supplierInvoiceNumber: string;
  supplierName: string;
  supplierPhone: string;
  billDate: string;
  dueDate: string;
  description: string;
  jobId: number | null;
  expenseAccountCode: string;
  expenseAccountName: string;
  netAmountBdt: string;
  vatAmountBdt: string;
  totalAmountBdt: string;
  paidAmountBdt: string;
  dueAmountBdt: string;
  status: string;
  payments: PaymentRow[];
}
interface VendorOption { id: number; companyName: string; phone: string; status: string }

const EXPENSE_ACCOUNTS = [
  ['5010', 'Direct Job & Documentation Expense'], ['5020', 'Staff Salary & Allowance Expense'],
  ['5030', 'Office & Administration Expense'], ['5040', 'Transport & Delivery Expense'],
] as const;
const emptyBill = {
  billNumber: '', supplierInvoiceNumber: '', vendorId: '' as number | '', supplierName: '', supplierPhone: '',
  billDate: new Date().toISOString().slice(0, 10), dueDate: '', description: '', jobId: '' as number | '' ,
  expenseAccountCode: '5030', netAmountBdt: '', vatAmountBdt: '0',
};

export const BillProcessingPage: React.FC<{ initialFeature?: string }> = ({ initialFeature }) => {
  const { session, lang, can, notify } = useAuth();
  const [bills, setBills] = useState<SupplierBill[]>([]);
  const [jobs, setJobs] = useState<Array<{ id: number; jobNumber: string; clientName: string }>>([]);
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [paymentBill, setPaymentBill] = useState<SupplierBill | null>(null);
  const [form, setForm] = useState(emptyBill);
  const [payment, setPayment] = useState({ amountBdt: '', paymentDate: new Date().toISOString().slice(0, 10), paymentAccountCode: '1020', referenceNo: '' });
  const [saving, setSaving] = useState(false);

  const loadBills = useCallback(async () => {
    setLoading(true);
    try {
      const [result, jobsResult, vendorResult] = await Promise.all([
        apiRequest<{ bills: SupplierBill[] }>('/bills'),
        apiRequest<{ jobs: Array<{ id: number; jobNumber: string; clientName: string }> }>('/jobs'),
        apiRequest<{ vendors: VendorOption[] }>('/vendors'),
      ]);
      setBills(result.bills);
      setJobs(jobsResult.jobs);
      setVendors(vendorResult.vendors.filter((vendor) => vendor.status === 'active'));
    } catch (error) {
      notify('error', error instanceof Error ? error.message : 'Unable to load supplier bills.');
    } finally {
      setLoading(false);
    }
  }, [notify]);
  useEffect(() => { void loadBills(); }, [loadBills, session?.tenant.id]);

  useEffect(() => {
    if (initialFeature !== 'Expense Bill') return;
    const serial = String(bills.length + 101).padStart(4, '0');
    setForm({ ...emptyBill, billNumber: `APB-${new Date().getFullYear()}-${serial}` });
    setModalOpen(true);
  }, [initialFeature]);

  const totals = useMemo(() => bills.reduce((acc, bill) => ({
    billCount: acc.billCount + 1,
    total: acc.total + Number(bill.totalAmountBdt),
    paid: acc.paid + Number(bill.paidAmountBdt),
    due: acc.due + Number(bill.dueAmountBdt),
  }), { billCount: 0, total: 0, paid: 0, due: 0 }), [bills]);
  const previewTotal = (Number(form.netAmountBdt) || 0) + (Number(form.vatAmountBdt) || 0);
  const visibleBills = ['Vendor Payments', 'Vendor Outstanding', 'Accounts Payable'].includes(initialFeature || '')
    ? bills.filter((bill) => Number(bill.dueAmountBdt) > 0)
    : bills;

  const openNewBill = () => {
    const serial = String(bills.length + 101).padStart(4, '0');
    setForm({ ...emptyBill, billNumber: `APB-${new Date().getFullYear()}-${serial}` });
    setModalOpen(true);
  };

  const saveBill = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/bills', { method: 'POST', body: { ...form, vendorId: form.vendorId || null, jobId: form.jobId ? Number(form.jobId) : null, netAmountBdt: Number(form.netAmountBdt), vatAmountBdt: Number(form.vatAmountBdt) } });
      notify('success', `Bill ${form.billNumber} posted to the accounts ledger.`);
      setModalOpen(false);
      await loadBills();
    } catch (error) {
      notify('error', error instanceof Error ? error.message : 'Unable to process supplier bill.');
    } finally { setSaving(false); }
  };

  const recordPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!paymentBill) return;
    setSaving(true);
    try {
      await apiRequest(`/bills/${paymentBill.id}/payment`, { method: 'POST', body: { ...payment, amountBdt: Number(payment.amountBdt) } });
      notify('success', `Payment posted against ${paymentBill.billNumber}.`);
      setPaymentBill(null);
      await loadBills();
    } catch (error) {
      notify('error', error instanceof Error ? error.message : 'Unable to record supplier payment.');
    } finally { setSaving(false); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-xl font-bold text-slate-900 dark:text-white">{t(lang, 'navBillProcessing')}</h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Record supplier bills, post expenses and VAT to the ledger, then track partial or full payments.</p>{initialFeature && <p className="mt-1 text-xs font-medium text-blue-700 dark:text-blue-400">{initialFeature}{['Vendor Payments','Vendor Outstanding','Accounts Payable'].includes(initialFeature) ? ' · Showing unpaid/partially paid supplier bills; use Pay to post a balanced payment' : ''}</p>}</div>
        {can('billing:create') && <button type="button" onClick={openNewBill} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white"><Plus className="w-3.5 h-3.5" />Process Supplier Bill</button>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        {[
          ['Bills Processed', totals.billCount, ''], ['Total Payables', totals.total, 'money'],
          ['Paid to Suppliers', totals.paid, 'money'], ['Outstanding Payables', totals.due, 'money'],
        ].map(([label, value, kind]) => <div key={String(label)} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">{label}</div><div className="mt-1.5 text-xl font-bold font-mono-num text-slate-900 dark:text-white">{kind ? formatBdt(Number(value)) : value}</div>
        </div>)}
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto"><table className="w-full text-left border-collapse">
          <thead><tr className="bg-slate-50 dark:bg-slate-800 text-xs text-slate-500">
            <th className="py-3 px-4">Bill / Supplier</th><th className="py-3 px-4">Expense Account</th><th className="py-3 px-4">Bill / Due Date</th>
            <th className="py-3 px-4 text-right">Net + VAT</th><th className="py-3 px-4 text-right">Total / Paid</th><th className="py-3 px-4 text-right">Due</th><th className="py-3 px-4">Status / Actions</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {loading ? <tr><td colSpan={7} className="p-8 text-center text-slate-500">{t(lang, 'loading')}</td></tr> : visibleBills.length === 0 ? <tr><td colSpan={7} className="p-8 text-center text-slate-500">{initialFeature ? 'No supplier bills match this view.' : 'No supplier bills recorded.'}</td></tr> : visibleBills.map((bill) => (
              <tr key={bill.id}>
                <td className="py-3 px-4"><div className="font-mono-num font-semibold">{bill.billNumber}</div><div className="text-xs text-slate-500">{bill.supplierName} · Supplier Inv: {bill.supplierInvoiceNumber || '—'}</div></td>
                <td className="py-3 px-4 text-xs">{bill.expenseAccountCode} · {bill.expenseAccountName}<div className="text-slate-500">{bill.description}</div><div className="text-slate-500">Job: {jobs.find((job) => job.id === bill.jobId)?.jobNumber || 'Overhead'}</div></td>
                <td className="py-3 px-4 text-xs whitespace-nowrap">{bill.billDate}<div className="text-slate-500">Due: {bill.dueDate || '—'}</div></td>
                <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap">{formatBdt(bill.netAmountBdt)}<div className="text-xs text-slate-500">VAT: {formatBdt(bill.vatAmountBdt)}</div></td>
                <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap">{formatBdt(bill.totalAmountBdt)}<div className="text-xs text-emerald-700">Paid: {formatBdt(bill.paidAmountBdt)}</div></td>
                <td className="py-3 px-4 text-right font-mono-num font-semibold">{formatBdt(bill.dueAmountBdt)}</td>
                <td className="py-3 px-4"><div className="inline-flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium">{bill.status}</span>
                  <PrintRecordButton title="Supplier Bill" reference={bill.billNumber} fields={[
                    { label: 'Company', value: session?.tenant.name || '' }, { label: 'Supplier', value: bill.supplierName },
                    { label: 'Related Job', value: jobs.find((job) => job.id === bill.jobId)?.jobNumber || 'Overhead' },
                    { label: 'Supplier Invoice Number', value: bill.supplierInvoiceNumber }, { label: 'Supplier Phone', value: bill.supplierPhone },
                    { label: 'Bill Date / Due Date', value: `${bill.billDate} / ${bill.dueDate}` }, { label: 'Description', value: bill.description },
                    { label: 'Expense Account', value: `${bill.expenseAccountCode} · ${bill.expenseAccountName}` },
                    { label: 'Net Amount', value: formatBdt(bill.netAmountBdt) }, { label: 'VAT Input', value: formatBdt(bill.vatAmountBdt) },
                    { label: 'Total / Paid / Due', value: `${formatBdt(bill.totalAmountBdt)} / ${formatBdt(bill.paidAmountBdt)} / ${formatBdt(bill.dueAmountBdt)}` },
                    { label: 'Payments', value: bill.payments.map((p) => `${p.paymentDate} · ${formatBdt(p.amountBdt)} · ${p.paymentAccountName} · ${p.referenceNo}`).join('\n') || 'No payments recorded.' },
                    { label: 'Status', value: bill.status },
                  ]} />
                  {Number(bill.dueAmountBdt) > 0 && can('billing:edit') && <button type="button" onClick={() => { setPaymentBill(bill); setPayment({ ...payment, amountBdt: bill.dueAmountBdt, referenceNo: '' }); }} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700"><Banknote className="w-3.5 h-3.5" />Pay</button>}
                </div></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      {modalOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto"><div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800"><h2 className="font-semibold">Process Supplier Bill</h2><button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button></div>
        <form onSubmit={saveBill} className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Internal Bill Number" required><input required value={form.billNumber} onChange={(e) => setForm({ ...form, billNumber: e.target.value })} /></Field>
            <Field label="Supplier Invoice Number"><input value={form.supplierInvoiceNumber} onChange={(e) => setForm({ ...form, supplierInvoiceNumber: e.target.value })} /></Field>
            <Field label="Vendor master"><select value={form.vendorId} onChange={(e) => { const vendor = vendors.find((item) => item.id === Number(e.target.value)); setForm({ ...form, vendorId: vendor?.id || '', supplierName: vendor?.companyName || '', supplierPhone: vendor?.phone || '' }); }}><option value="">Manual / unregistered supplier</option>{vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.companyName}</option>)}</select></Field>
            <Field label="Supplier / Vendor" required><input required value={form.supplierName} onChange={(e) => setForm({ ...form, vendorId: '', supplierName: e.target.value })} /></Field>
            <Field label="Supplier Phone"><input value={form.supplierPhone} onChange={(e) => setForm({ ...form, supplierPhone: e.target.value })} /></Field>
            <Field label="Bill Date" required><input required type="date" value={form.billDate} onChange={(e) => setForm({ ...form, billDate: e.target.value })} /></Field>
            <Field label="Due Date"><input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
            <Field label="Expense Account" required><select value={form.expenseAccountCode} onChange={(e) => setForm({ ...form, expenseAccountCode: e.target.value })}>{EXPENSE_ACCOUNTS.map(([code, name]) => <option key={code} value={code}>{code} · {name}</option>)}</select></Field>
            <Field label="Related C&F Job (Optional)"><select value={form.jobId} onChange={(e) => setForm({ ...form, jobId: e.target.value ? Number(e.target.value) : '' })}><option value="">Company overhead / no job</option>{jobs.map((job) => <option key={job.id} value={job.id}>{job.jobNumber} · {job.clientName}</option>)}</select></Field>
            <Field label="Net Amount (BDT)" required><input required type="number" min="0.01" step="0.01" value={form.netAmountBdt} onChange={(e) => setForm({ ...form, netAmountBdt: e.target.value })} /></Field>
            <Field label="VAT Amount (BDT)"><input type="number" min="0" step="0.01" value={form.vatAmountBdt} onChange={(e) => setForm({ ...form, vatAmountBdt: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Field label="Bill Description" required><textarea required rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field></div>
          </div>
          <div className="rounded-lg bg-blue-50 dark:bg-blue-950/30 p-3 text-sm">On posting, the system creates a balanced journal: Dr Expense {formatBdt(form.netAmountBdt)}{Number(form.vatAmountBdt) > 0 ? ` + Dr Input VAT ${formatBdt(form.vatAmountBdt)}` : ''} / Cr Supplier Payable {formatBdt(previewTotal)}.</div>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm rounded-lg border">Cancel</button><button disabled={saving} className="px-4 py-2 text-sm rounded-lg bg-blue-700 text-white disabled:opacity-50">{saving ? 'Posting…' : 'Post Bill & Journal'}</button></div>
        </form>
      </div></div>}

      {paymentBill && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b"><h2 className="font-semibold">Pay Supplier Bill · {paymentBill.billNumber}</h2><button type="button" onClick={() => setPaymentBill(null)}><X className="w-4 h-4" /></button></div>
        <form onSubmit={recordPayment} className="p-6 space-y-4">
          <p className="text-sm">Payable to <strong>{paymentBill.supplierName}</strong> · Remaining {formatBdt(paymentBill.dueAmountBdt)}</p>
          <Field label="Payment Date" required><input required type="date" value={payment.paymentDate} onChange={(e) => setPayment({ ...payment, paymentDate: e.target.value })} /></Field>
          <Field label="Pay From" required><select value={payment.paymentAccountCode} onChange={(e) => setPayment({ ...payment, paymentAccountCode: e.target.value })}><option value="1020">1020 · Bank Operating Account</option><option value="1010">1010 · Cash in Hand</option></select></Field>
          <Field label="Amount (BDT)" required><input required type="number" min="0.01" max={paymentBill.dueAmountBdt} step="0.01" value={payment.amountBdt} onChange={(e) => setPayment({ ...payment, amountBdt: e.target.value })} /></Field>
          <Field label="Bank / Cash Reference"><input value={payment.referenceNo} onChange={(e) => setPayment({ ...payment, referenceNo: e.target.value })} /></Field>
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 p-3 text-sm">Payment journal: Dr Supplier Payable / Cr {payment.paymentAccountCode === '1010' ? 'Cash' : 'Bank'}.</div>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setPaymentBill(null)} className="px-4 py-2 text-sm rounded-lg border">Cancel</button><button disabled={saving} className="px-4 py-2 text-sm rounded-lg bg-blue-700 text-white">{saving ? 'Posting…' : 'Post Payment'}</button></div>
        </form>
      </div></div>}
    </div>
  );
};

const Field: React.FC<{ label: string; required?: boolean; children: React.ReactNode }> = ({ label, required, children }) => (
  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{label}{required ? ' *' : ''}
    {React.cloneElement(children as React.ReactElement<{ className?: string }>, { className: 'mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950' })}
  </label>
);
