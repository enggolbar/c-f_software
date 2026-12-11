import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Search } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { downloadCsv, formatBdt, t } from '../lib/i18n';

type ReportName = 'Import & Export Summary' | 'Import Report' | 'Export Report' | 'Shipment Report' | 'Client-wise Business Report' | 'Bill of Entry Report' | 'Customs Duty Report' | 'Daily Collection Report' | 'Income & Expense Report' | 'Client Due Report' | 'Employee Performance Report' | 'Profitability Report' | 'Monthly / Yearly Business Report' | 'Profit & Loss' | 'Balance Sheet';
type DataRow = Record<string, unknown>;
type ReportData = { jobs: DataRow[]; invoices: DataRow[]; collections: DataRow[]; customs: DataRow[]; supplierBills: DataRow[]; ledger: DataRow[]; clients: DataRow[]; hrRecords: { moduleKey: string; data: Record<string, unknown> }[]; financialYearStart: string };
type OutputRow = Record<string, string | number> & { _date?: string };
const reports: ReportName[] = ['Import & Export Summary', 'Import Report', 'Export Report', 'Shipment Report', 'Client-wise Business Report', 'Bill of Entry Report', 'Customs Duty Report', 'Daily Collection Report', 'Income & Expense Report', 'Client Due Report', 'Employee Performance Report', 'Profitability Report', 'Monthly / Yearly Business Report', 'Profit & Loss', 'Balance Sheet'];
const emptyData: ReportData = { jobs: [], invoices: [], collections: [], customs: [], supplierBills: [], ledger: [], clients: [], hrRecords: [], financialYearStart: '07-01' };
const num = (value: unknown) => Number(value || 0);
const str = (value: unknown) => String(value ?? '');
const amount = (value: unknown) => Number(num(value).toFixed(2));

function rowsFor(report: ReportName, data: ReportData, fromDate: string, toDate: string, periodMode: 'month' | 'year'): OutputRow[] {
  const inRange = (value: unknown) => { const date = str(value).slice(0, 10); return (!fromDate || !date || date >= fromDate) && (!toDate || !date || date <= toDate); };
  const scopedJobs = data.jobs.filter((job) => inRange(job.createdAt));
  const scopedInvoices = data.invoices.filter((invoice) => inRange(invoice.invoiceDate));
  const scopedCollections = data.collections.filter((payment) => inRange(payment.paymentDate));
  const scopedCustoms = data.customs.filter((declaration) => inRange(declaration.beDate));
  const scopedBills = data.supplierBills.filter((bill) => inRange(bill.billDate));
  const scopedLedger = data.ledger.filter((entry) => report === 'Balance Sheet' ? (!toDate || str(entry.voucherDate) <= toDate) : inRange(entry.voucherDate));
  if (report === 'Import & Export Summary') return ['Import', 'Export'].map((type) => { const rows = scopedJobs.filter((job) => job.jobType === type); return { Type: type, Shipments: rows.length, Active: rows.filter((job) => !['Delivered', 'Closed'].includes(str(job.status))).length, 'Service Revenue (BDT)': amount(rows.reduce((sum, job) => sum + num(job.serviceRevenueBdt), 0)), 'Direct Cost (BDT)': amount(rows.reduce((sum, job) => sum + num(job.directCostsBdt), 0)), 'Recoverable Cost (BDT)': amount(rows.reduce((sum, job) => sum + num(job.recoverableExpensesBdt), 0)) }; });
  if (report === 'Profit & Loss' || report === 'Balance Sheet') {
    const relevant = scopedLedger.filter((row) => report === 'Profit & Loss' ? /^[45]/.test(str(row.accountCode)) : /^[12]/.test(str(row.accountCode)));
    const accounts = new Map<string, { code: string; name: string; debit: number; credit: number }>();
    relevant.forEach((row) => { const code = str(row.accountCode); const account = accounts.get(code) || { code, name: str(row.accountName), debit: 0, credit: 0 }; account.debit += num(row.debitBdt); account.credit += num(row.creditBdt); accounts.set(code, account); });
    const detail = Array.from(accounts.values()).sort((a, b) => a.code.localeCompare(b.code)).map((account) => ({ 'Account Code': account.code, Account: account.name, 'Debit (BDT)': amount(account.debit), 'Credit (BDT)': amount(account.credit), 'Net Balance (BDT)': amount(report === 'Profit & Loss' ? account.code.startsWith('4') ? account.credit - account.debit : account.debit - account.credit : account.code.startsWith('1') ? account.debit - account.credit : account.credit - account.debit) }));
    const income = relevant.filter((row) => str(row.accountCode).startsWith('4')).reduce((sum, row) => sum + num(row.creditBdt) - num(row.debitBdt), 0);
    const expense = relevant.filter((row) => str(row.accountCode).startsWith('5')).reduce((sum, row) => sum + num(row.debitBdt) - num(row.creditBdt), 0);
    return report === 'Profit & Loss' ? [...detail, { 'Account Code': '', Account: 'Net Profit / (Loss)', 'Debit (BDT)': amount(expense), 'Credit (BDT)': amount(income), 'Net Balance (BDT)': amount(income - expense) }] : detail;
  }
  if (['Import Report', 'Export Report', 'Shipment Report', 'Profitability Report'].includes(report)) {
    return scopedJobs.filter((job) => report === 'Import Report' ? job.jobType === 'Import' : report === 'Export Report' ? job.jobType === 'Export' : true).map((job) => ({
      'Job Number': str(job.jobNumber), Type: str(job.jobType), Client: str(job.clientName), Port: str(job.portName), Status: str(job.status),
      'Service Revenue (BDT)': amount(job.serviceRevenueBdt), 'Recoverable Cost (BDT)': amount(job.recoverableExpensesBdt), 'Direct Cost (BDT)': amount(job.directCostsBdt),
      'Job Profit (BDT)': amount(num(job.serviceRevenueBdt) - num(job.directCostsBdt)), ETA: str(job.etaDate), _date: str(job.createdAt).slice(0, 10),
    }));
  }
  if (report === 'Bill of Entry Report' || report === 'Customs Duty Report') return scopedCustoms.filter((row) => report !== 'Bill of Entry Report' || row.declarationType === 'Bill of Entry').map((row) => ({
    'Declaration Type': str(row.declarationType), 'Declaration / BE No.': str(row.beNumber), 'BE Date': str(row.beDate), Shipment: str(row.jobNumber), Client: str(row.clientName), 'Customs House': str(row.customsOffice), 'HS Code': str(row.hsCode), 'Duty & Tax (BDT)': amount(row.totalDutyTaxBdt), Assessment: str(row.assessmentStatus), Challan: str(row.paymentChallanRef), _date: str(row.beDate),
  }));
  if (report === 'Daily Collection Report') return scopedCollections.map((row) => ({ Date: str(row.paymentDate), Receipt: str(row.referenceNo || row.invoiceNumber), Client: str(row.clientName), Invoice: str(row.invoiceNumber), Account: str(row.paymentAccountName), 'Collected (BDT)': amount(row.amountBdt), _date: str(row.paymentDate) }));
  if (report === 'Income & Expense Report') return scopedLedger.filter((row) => str(row.accountCode).startsWith('4') || str(row.accountCode).startsWith('5')).map((row) => ({ Date: str(row.voucherDate), Voucher: str(row.voucherNumber), Type: str(row.accountCode).startsWith('4') ? 'Income' : 'Expense', Account: str(row.accountName), Reference: str(row.lineMemo), 'Debit (BDT)': amount(row.debitBdt), 'Credit (BDT)': amount(row.creditBdt), _date: str(row.voucherDate) }));
  if (report === 'Client Due Report') return data.clients.map((client) => ({ Client: str(client.companyName), Status: str(client.status), 'Outstanding (BDT)': amount(client.outstandingBalanceBdt), 'Advance (BDT)': amount(client.advanceBalanceBdt), 'Net Receivable (BDT)': amount(num(client.outstandingBalanceBdt) - num(client.advanceBalanceBdt)) }));
  if (report === 'Employee Performance Report') return data.hrRecords.filter((row) => row.moduleKey === 'Performance & Task Tracking').map(({ data: row }) => { const period = str(row.period); const date = period.length === 4 ? `${period}-01-01` : period.length === 7 ? `${period}-01` : period; return { Employee: str(row.employeeName), 'Employee ID': str(row.employeeCode), Period: period, Rating: str(row.rating), Goals: str(row.goals), Achievements: str(row.achievements), 'Next Steps': str(row.nextSteps), _date: date }; });
  if (report === 'Client-wise Business Report') {
    const map = new Map<number, OutputRow>();
    scopedJobs.forEach((job) => { const id = num(job.clientId); const row = map.get(id) || { Client: str(job.clientName), Shipments: 0, Imports: 0, Exports: 0, 'Service Revenue (BDT)': 0, 'Direct Cost (BDT)': 0, 'Job Profit (BDT)': 0, 'Invoice Due (BDT)': 0 }; row.Shipments = num(row.Shipments) + 1; row.Imports = num(row.Imports) + (job.jobType === 'Import' ? 1 : 0); row.Exports = num(row.Exports) + (job.jobType === 'Export' ? 1 : 0); row['Service Revenue (BDT)'] = amount(num(row['Service Revenue (BDT)']) + num(job.serviceRevenueBdt)); row['Direct Cost (BDT)'] = amount(num(row['Direct Cost (BDT)']) + num(job.directCostsBdt)); row['Job Profit (BDT)'] = amount(num(row['Job Profit (BDT)']) + num(job.serviceRevenueBdt) - num(job.directCostsBdt)); map.set(id, row); });
    scopedInvoices.filter((invoice) => invoice.invoiceType !== 'Proforma Invoice' && invoice.status !== 'Cancelled').forEach((invoice) => { const id = num(invoice.clientId); const row = map.get(id) || { Client: str(invoice.clientName), Shipments: 0, Imports: 0, Exports: 0, 'Service Revenue (BDT)': 0, 'Direct Cost (BDT)': 0, 'Job Profit (BDT)': 0, 'Invoice Due (BDT)': 0 }; row['Invoice Due (BDT)'] = amount(num(row['Invoice Due (BDT)']) + num(invoice.dueAmountBdt ?? Math.max(0, num(invoice.totalAmountBdt) - num(invoice.paidAmountBdt)))); map.set(id, row); });
    return Array.from(map.values());
  }
  if (report === 'Monthly / Yearly Business Report') {
    const periodFor = (value: unknown) => {
      const date = str(value).slice(0, 10);
      if (periodMode !== 'year') return date.slice(0, 7) || 'Undated';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'Undated';
      const year = Number(date.slice(0, 4));
      const start = data.financialYearStart || '07-01';
      const startYear = date.slice(5, 10) >= start ? year : year - 1;
      return `FY ${startYear}/${String(startYear + 1).slice(-2)}`;
    };
    const monthly = new Map<string, OutputRow>();
    const ensure = (period: string) => { const row = monthly.get(period) || { Period: period, Shipments: 0, Invoices: 0, 'Service Revenue (BDT)': 0, 'Supplier Bills (BDT)': 0, 'Net Job Profit (BDT)': 0 }; monthly.set(period, row); return row; };
    scopedJobs.forEach((job) => { const row = ensure(periodFor(job.createdAt)); row.Shipments = num(row.Shipments) + 1; row['Service Revenue (BDT)'] = amount(num(row['Service Revenue (BDT)']) + num(job.serviceRevenueBdt)); row['Net Job Profit (BDT)'] = amount(num(row['Net Job Profit (BDT)']) + num(job.serviceRevenueBdt) - num(job.directCostsBdt)); });
    scopedInvoices.filter((invoice) => invoice.invoiceType !== 'Proforma Invoice' && invoice.status !== 'Cancelled').forEach((invoice) => { const row = ensure(periodFor(invoice.invoiceDate)); row.Invoices = num(row.Invoices) + 1; });
    scopedBills.forEach((bill) => { const row = ensure(periodFor(bill.billDate)); row['Supplier Bills (BDT)'] = amount(num(row['Supplier Bills (BDT)']) + num(bill.totalAmountBdt)); });
    return Array.from(monthly.values()).sort((a, b) => str(b.Period).localeCompare(str(a.Period)));
  }
  return [];
}

export const ReportsPage: React.FC<{ initialReport?: string }> = ({ initialReport }) => {
  const { session, lang, notify } = useAuth();
  const [data, setData] = useState<ReportData>(emptyData);
  const [report, setReport] = useState<ReportName>(reports.includes(initialReport as ReportName) ? initialReport as ReportName : 'Shipment Report');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [periodMode, setPeriodMode] = useState<'month' | 'year'>('month');
  const [loading, setLoading] = useState(true);
  const isCurrentSnapshot = report === 'Client Due Report' || report === 'Balance Sheet';
  useEffect(() => { if (reports.includes(initialReport as ReportName)) setReport(initialReport as ReportName); }, [initialReport]);

  const load = useCallback(async () => {
    setLoading(true);
    try { setData(await apiRequest<ReportData>('/reports/operational')); }
    catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to load report data.'); }
    finally { setLoading(false); }
  }, [notify]);
  useEffect(() => { void load(); }, [load, session?.tenant.id]);

  const allRows = useMemo(() => rowsFor(report, data, fromDate, toDate, periodMode), [report, data, fromDate, toDate, periodMode]);
  const filtered = useMemo(() => allRows.filter((row) => {
    const day = row._date || '';
    const inRange = (!fromDate || !day || day >= fromDate) && (!toDate || !day || day <= toDate);
    const query = Object.entries(row).filter(([key]) => key !== '_date').map(([, value]) => String(value)).join(' ').toLowerCase();
    return inRange && query.includes(search.trim().toLowerCase());
  }), [allRows, fromDate, toDate, search]);
  const columns = useMemo(() => Array.from(new Set(filtered.flatMap((row) => Object.keys(row).filter((key) => key !== '_date')))), [filtered]);
  const totals = useMemo(() => columns.filter((column) => /\(BDT\)/i.test(column)).map((column) => ({ label: column, value: filtered.reduce((sum, row) => sum + num(row[column]), 0) })), [columns, filtered]);
  const reportCounts: Record<string, number> = { 'Import Report': data.jobs.filter((row) => row.jobType === 'Import').length, 'Export Report': data.jobs.filter((row) => row.jobType === 'Export').length, 'Shipment Report': data.jobs.length, 'Bill of Entry Report': data.customs.filter((row) => row.declarationType === 'Bill of Entry').length, 'Daily Collection Report': data.collections.length, 'Client Due Report': data.clients.length };
  const exportReport = () => downloadCsv(`anz-cnf-${report.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })}.csv`, columns, filtered.map((row) => columns.map((column) => row[column] ?? '')));

  return <div className="space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-xl font-bold text-slate-900 dark:text-white">{t(lang, 'navReports')}</h1><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Operational, finance, customs and client reports built from tenant records.</p></div><div className="flex gap-2"><button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium dark:border-slate-700"><RefreshCw className="h-4 w-4"/>Refresh</button><button type="button" onClick={exportReport} disabled={!filtered.length} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-xs font-medium text-white disabled:opacity-50"><Download className="h-4 w-4"/>{t(lang, 'exportCsv')}</button></div></header>
    <div className="grid gap-3 lg:grid-cols-[minmax(240px,1fr)_2fr]"><label className="text-xs font-semibold text-slate-500">Select report<select value={report} onChange={(event) => { const next = event.target.value as ReportName; setReport(next); if (next === 'Client Due Report' || next === 'Balance Sheet') { setFromDate(''); setToDate(''); } }} className="mt-1 w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white">{reports.map((name) => <option key={name}>{name}</option>)}</select></label><div className="flex flex-wrap items-end gap-2 rounded-xl border bg-white p-3 dark:border-slate-800 dark:bg-slate-900"><label className="relative min-w-[210px] flex-1 text-xs font-medium text-slate-500"><Search className="absolute left-3 top-8 h-4 w-4 text-slate-400"/>Search report rows<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Client, job, status, declaration..." className="mt-1 w-full rounded-lg border py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>{report === 'Monthly / Yearly Business Report' && <label className="text-xs font-medium text-slate-500">Period<select value={periodMode} onChange={(event) => setPeriodMode(event.target.value as 'month' | 'year')} className="mt-1 block rounded-lg border px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="month">Monthly</option><option value="year">Financial year (starts {data.financialYearStart})</option></select></label>}{!isCurrentSnapshot && <><label className="text-xs font-medium text-slate-500">From<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="mt-1 block rounded-lg border px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label><label className="text-xs font-medium text-slate-500">To<input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setToDate(event.target.value)} className="mt-1 block rounded-lg border px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label></>}</div></div>
    {report === 'Client Due Report' && <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-100">Current client outstanding and advance balances as of today. Date filters do not apply to this live balance snapshot.</div>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><div className="rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs text-slate-500">Rows in report</p><p className="mt-1 text-xl font-bold">{filtered.length}{reportCounts[report] !== undefined && <span className="ml-2 text-xs font-normal text-slate-400">of {reportCounts[report]}</span>}</p></div>{totals.slice(0, 3).map((item) => <div key={item.label} className="rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs text-slate-500">{item.label}</p><p className="mt-1 text-lg font-bold">{formatBdt(item.value)}</p></div>)}</div>
    {report === 'Balance Sheet' && <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">Operational snapshot of posted balances in the current limited chart of accounts. Equity accounts and statutory period-close adjustments are not configured.</div>}
    <section className="overflow-hidden rounded-xl border bg-white dark:border-slate-800 dark:bg-slate-900"><div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 dark:border-slate-800"><div><h2 className="font-semibold">{report}</h2><p className="text-xs text-slate-500">{filtered.length} matching records · Company workspace · BDT</p></div><span className="text-xs text-slate-500">{session?.tenant.name}</span></div><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-950">{columns.length > 0 && <tr>{columns.map((column) => <th key={column} className="whitespace-nowrap px-3 py-3">{column}</th>)}</tr>}</thead><tbody className="divide-y dark:divide-slate-800">{loading ? <tr><td colSpan={Math.max(columns.length, 1)} className="p-10 text-center text-slate-500">{t(lang, 'loading')}</td></tr> : filtered.length ? filtered.map((row, index) => <tr key={`${report}-${index}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">{columns.map((column) => <td key={column} className={`whitespace-nowrap px-3 py-2.5 ${/\(BDT\)/i.test(column) ? 'text-right font-mono-num' : ''}`}>{/\(BDT\)/i.test(column) ? formatBdt(num(row[column])) : str(row[column]) || '—'}</td>)}</tr>) : <tr><td colSpan={Math.max(columns.length, 1)} className="p-10 text-center text-slate-500">No records match this report and date range.</td></tr>}</tbody></table></div></section>
  </div>;
};
