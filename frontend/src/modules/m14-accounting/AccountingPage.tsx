import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { formatBdt, t } from '../../services/i18n';
import { useAuth } from '../../hooks/useAuth';
import { PrintRecordButton } from '../../../../src/components/PrintRecordButton';
import { validateDoubleEntryVoucher } from '../../../../backend/src/services/workflow-and-finance';

interface JournalLine {
  id?: number;
  accountCode: string;
  accountName: string;
  debitBdt: string;
  creditBdt: string;
  lineMemo: string;
}

interface VoucherRow {
  id: number;
  voucherNumber: string;
  voucherType: 'Journal' | 'Payment' | 'Receipt' | 'Contra';
  voucherDate: string;
  referenceNo: string;
  narration: string;
  totalDebitBdt: string;
  totalCreditBdt: string;
  status: string;
  lines: JournalLine[];
}

interface TrialBalanceRow {
  accountCode: string;
  accountName: string;
  debitBdt: number;
  creditBdt: number;
}
interface StatementLine { date: string; description: string; reference: string; amount: number; direction: 'credit' | 'debit'; matchedVoucherId?: number; }
function parseCsvRecords(input: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let value = ''; let quoted = false;
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (char === '"') {
      if (quoted && input[index + 1] === '"') { value += '"'; index += 1; }
      else if (quoted) quoted = false;
      else if (!value.length) quoted = true;
      else value += char;
    } else if (char === ',' && !quoted) { row.push(value.trim()); value = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && input[index + 1] === '\n') index += 1;
      row.push(value.trim());
      if (row.some((cell) => cell.length)) rows.push(row);
      row = []; value = '';
    } else value += char;
  }
  if (quoted) throw new Error('CSV contains an unclosed quoted field.');
  row.push(value.trim());
  if (row.some((cell) => cell.length)) rows.push(row);
  return rows;
}

const CHART_OF_ACCOUNTS = [
  { code: '1010', name: 'Cash in Hand — Chattogram Office' },
  { code: '1020', name: 'Dutch-Bangla Bank — C&F Operating A/C' },
  { code: '1110', name: 'Accounts Receivable — Clients' },
  { code: '1120', name: 'Recoverable Customs & Port Disbursements' },
  { code: '1130', name: 'Employee Advances Receivable' },
  { code: '2010', name: 'Accounts Payable - Suppliers & Vendors' },
  { code: '2020', name: 'Client Advance Deposits Liability' },
  { code: '2100', name: 'VAT Output Payable (NBR)' },
  { code: '2110', name: 'Input VAT Recoverable' },
  { code: '4010', name: 'C&F Agency Commission Revenue' },
  { code: '5010', name: 'Direct Job Documentation & Port Expenses' },
  { code: '5020', name: 'Staff Salary & Allowance Expense' },
  { code: '5030', name: 'Office & Administration Expense' },
  { code: '5040', name: 'Transport & Delivery Expense' },
];

export const AccountingPage: React.FC<{ initialVoucherType?: VoucherRow['voucherType']; initialFeature?: string }> = ({ initialVoucherType, initialFeature }) => {
  const { session, lang, can, notify } = useAuth();
  const [vouchers, setVouchers] = useState<VoucherRow[]>([]);
  const [trialBalance, setTrialBalance] = useState<TrialBalanceRow[]>([]);
  const [totals, setTotals] = useState({ debitBdt: 0, creditBdt: 0, balanced: true });
  const [activeTab, setActiveTab] = useState<'vouchers' | 'trial' | 'accounts'>('vouchers');
  const [loading, setLoading] = useState(true);
  const [statementLines, setStatementLines] = useState<StatementLine[]>([]);
  const [statementBalance, setStatementBalance] = useState('');
  const [statementFileName, setStatementFileName] = useState('');
  const [reconciliationHistory, setReconciliationHistory] = useState<{id:number;data:Record<string,unknown>}[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [voucherNumber, setVoucherNumber] = useState('');
  const [voucherType, setVoucherType] = useState<VoucherRow['voucherType']>('Journal');
  const [voucherDate, setVoucherDate] = useState(new Date().toISOString().slice(0, 10));
  const [referenceNo, setReferenceNo] = useState('');
  const [narration, setNarration] = useState('');
  const [lines, setLines] = useState<JournalLine[]>([
    { accountCode: '1020', accountName: 'Dutch-Bangla Bank — C&F Operating A/C', debitBdt: '0', creditBdt: '0', lineMemo: '' },
    { accountCode: '4010', accountName: 'C&F Agency Commission Revenue', debitBdt: '0', creditBdt: '0', lineMemo: '' },
  ]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        vouchers: VoucherRow[];
        trialBalance: TrialBalanceRow[];
        totals: { debitBdt: number; creditBdt: number; balanced: boolean };
      }>('/accounting/vouchers');
      setVouchers(res.vouchers);
      setTrialBalance(res.trialBalance);
      setTotals(res.totals);
      if (initialFeature === 'Bank Reconciliation') {
        const saved = await apiRequest<{records:{id:number;data:Record<string,unknown>}[]}>('/workspace-records?module=Bank%20Reconciliation').catch(() => ({records:[]}));
        setReconciliationHistory(saved.records);
      }
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to load accounting ledger.');
    } finally {
      setLoading(false);
    }
  }, [notify, initialFeature]);

  useEffect(() => {
    loadData();
  }, [loadData, session?.tenant.id]);

  useEffect(() => {
    if (initialFeature === 'Chart of Accounts') setActiveTab('accounts');
    else if (initialFeature === 'Bank Reconciliation' || initialFeature === 'General Ledger' || initialFeature === 'Cash & Bank Management') setActiveTab('trial');
    if (!initialVoucherType) return;
    setActiveTab('vouchers');
    const seq = String(vouchers.length + 101).padStart(4, '0');
    setVoucherNumber(`${initialVoucherType === 'Payment' ? 'PV' : initialVoucherType === 'Receipt' ? 'RV' : 'JV'}-${new Date().getFullYear()}-${seq}`);
    setVoucherType(initialVoucherType);
    setVoucherDate(new Date().toISOString().slice(0, 10));
    setReferenceNo(''); setNarration('');
    setLines(initialFeature === 'Advance Payment'
      ? [{ accountCode: '1020', accountName: 'Dutch-Bangla Bank — C&F Operating A/C', debitBdt: '0', creditBdt: '0', lineMemo: '' }, { accountCode: '2020', accountName: 'Client Advance Deposits Liability', debitBdt: '0', creditBdt: '0', lineMemo: '' }]
      : initialVoucherType === 'Payment'
      ? [{ accountCode: '5010', accountName: 'Direct Job Documentation & Port Expenses', debitBdt: '0', creditBdt: '0', lineMemo: '' }, { accountCode: '1020', accountName: 'Dutch-Bangla Bank — C&F Operating A/C', debitBdt: '0', creditBdt: '0', lineMemo: '' }]
      : initialVoucherType === 'Receipt'
        ? [{ accountCode: '1020', accountName: 'Dutch-Bangla Bank — C&F Operating A/C', debitBdt: '0', creditBdt: '0', lineMemo: '' }, { accountCode: '4010', accountName: 'C&F Agency Commission Revenue', debitBdt: '0', creditBdt: '0', lineMemo: '' }]
        : [{ accountCode: '1020', accountName: 'Dutch-Bangla Bank — C&F Operating A/C', debitBdt: '0', creditBdt: '0', lineMemo: '' }, { accountCode: '4010', accountName: 'C&F Agency Commission Revenue', debitBdt: '0', creditBdt: '0', lineMemo: '' }]);
    setModalOpen(true);
  }, [initialVoucherType, initialFeature]);

  const liveValidation = validateDoubleEntryVoucher(
    lines.map((l) => ({
      accountCode: l.accountCode,
      accountName: l.accountName,
      debitBdt: Number(l.debitBdt) || 0,
      creditBdt: Number(l.creditBdt) || 0,
      lineMemo: l.lineMemo,
    }))
  );

  const handleOpenModal = () => {
    const seq = String(vouchers.length + 101).padStart(4, '0');
    setVoucherNumber(`JV-2026-${seq}`);
    setVoucherType('Journal');
    setVoucherDate(new Date().toISOString().slice(0, 10));
    setReferenceNo('');
    setNarration('');
    setLines([
      { accountCode: '1020', accountName: 'Dutch-Bangla Bank — C&F Operating A/C', debitBdt: '0', creditBdt: '0', lineMemo: '' },
      { accountCode: '4010', accountName: 'C&F Agency Commission Revenue', debitBdt: '0', creditBdt: '0', lineMemo: '' },
    ]);
    setModalOpen(true);
  };

  const updateLine = (idx: number, patch: Partial<JournalLine>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const handlePostVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveValidation.balanced) {
      notify('error', liveValidation.error || 'Voucher must balance (Total Debit = Total Credit).');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/accounting/vouchers', {
        method: 'POST',
        body: {
          voucherNumber,
          voucherType,
          voucherDate,
          referenceNo,
          narration,
          lines: lines.map((l) => ({
            accountCode: l.accountCode,
            accountName: l.accountName,
            debitBdt: Number(l.debitBdt) || 0,
            creditBdt: Number(l.creditBdt) || 0,
            lineMemo: l.lineMemo,
          })),
        },
      });
      notify('success', `Posted balanced double-entry voucher ${voucherNumber}`);
      setModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to post voucher.');
    } finally {
      setSaving(false);
    }
  };

  const importStatement = async (file?: File) => {
    if (!file) return;
    let parsed: StatementLine[];
    try {
      const records = parseCsvRecords(await file.text());
      if (records.length < 2) throw new Error('CSV must include a header row and at least one transaction.');
      const headers = records[0].map((header) => header.replace(/^\uFEFF/, '').trim().toLowerCase());
      const column = (...names: string[]) => headers.findIndex((header) => names.includes(header));
      const dateIndex = column('date', 'transaction date', 'value date');
      const descriptionIndex = column('description', 'details', 'narration');
      const referenceIndex = column('reference', 'ref', 'transaction reference', 'transaction id');
      const debitIndex = column('debit', 'withdrawal', 'withdrawal amount');
      const creditIndex = column('credit', 'deposit', 'deposit amount');
      if ([dateIndex, debitIndex, creditIndex].some((index) => index < 0)) throw new Error('CSV headers must include Date, Debit and Credit; Description and Reference columns are recommended.');
      const money = (raw: string, rowNumber: number) => {
        const text = raw.replace(/[\s,৳$]/g, '');
        if (!text) return 0;
        if (!/^-?\d+(\.\d{1,2})?$/.test(text) || Number(text) < 0) throw new Error(`Row ${rowNumber}: debit and credit values must be non-negative amounts.`);
        return Number(text);
      };
      parsed = records.slice(1).map((cells, index) => {
        const rowNumber = index + 2;
        const date = cells[dateIndex] || '';
        const debit = money(cells[debitIndex] || '', rowNumber);
        const credit = money(cells[creditIndex] || '', rowNumber);
        const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
        if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) throw new Error(`Row ${rowNumber}: date must be a valid YYYY-MM-DD value.`);
        if (debit > 0 && credit > 0) throw new Error(`Row ${rowNumber}: enter an amount in Debit or Credit, not both.`);
        if (!debit && !credit) return null;
        return { date, description: cells[descriptionIndex] || '', reference: cells[referenceIndex] || '', amount: debit || credit, direction: debit ? 'debit' as const : 'credit' as const };
      }).filter((row): row is StatementLine => !!row);
      if (!parsed.length) throw new Error('CSV contains no non-zero transaction rows.');
    } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to read bank CSV.'); return; }
    setStatementLines(parsed); setStatementFileName(file.name);
    const closing = parsed.reduce((sum, row) => sum + (row.direction === 'credit' ? row.amount : -row.amount), 0);
    setStatementBalance(closing.toFixed(2));
  };

  const autoMatchStatement = () => {
    const candidates = vouchers.flatMap(v => v.lines.filter(line => line.accountCode === '1020').map(line => ({ voucher: v, line, amount: Number(line.debitBdt) > 0 ? Number(line.debitBdt) : Number(line.creditBdt), direction: Number(line.debitBdt) > 0 ? 'credit' as const : 'debit' as const })));
    const used = new Set<number>();
    setStatementLines(current => current.map(row => {
      const candidate = candidates.find(item => !used.has(item.voucher.id) && item.voucher.voucherDate === row.date && Math.abs(item.amount - row.amount) < 0.01 && item.direction === row.direction && (!row.reference || item.voucher.referenceNo.toLowerCase() === row.reference.toLowerCase()));
      if (!candidate) return row;
      used.add(candidate.voucher.id);
      return { ...row, matchedVoucherId: candidate.voucher.id };
    }));
  };

  const saveReconciliation = async () => {
    if (!statementLines.length) return;
    setSaving(true);
    try {
      const data = { statementFileName, statementBalanceBdt: Number(statementBalance), statementLineCount: statementLines.length, matchedCount: statementLines.filter(row=>row.matchedVoucherId).length, unmatchedCount: statementLines.filter(row=>!row.matchedVoucherId).length, statementLines, savedAt: new Date().toISOString() };
      const result = await apiRequest<{record:{id:number;data:Record<string,unknown>}}>('/workspace-records',{method:'POST',body:{moduleKey:'Bank Reconciliation',data}});
      setReconciliationHistory(rows=>[result.record,...rows]); notify('success','Reconciliation snapshot saved. Review and resolve unmatched rows before closing the period.');
    } catch (err:unknown) { notify('error',err instanceof Error?err.message:'Unable to save reconciliation.'); }
    finally { setSaving(false); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t(lang, 'navAccounting')}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            ACID Double-Entry General Ledger · Strict Total Debit = Total Credit Enforcement · Live Trial Balance
          </p>
          {initialFeature && <p className="mt-1 text-xs font-medium text-blue-700 dark:text-blue-400">{initialFeature}</p>}
        </div>
        {can('accounting:create') && (
          <button
            type="button"
            onClick={handleOpenModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Post Journal Voucher</span>
          </button>
        )}
      </div>

      {initialFeature === 'Bank Reconciliation' && <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><div><h2 className="text-lg font-semibold">Bank Statement Reconciliation · 1020</h2><p className="text-xs text-slate-500">Import a bank CSV, match statement movements to posted bank-ledger entries, investigate unmatched transactions, then save an auditable snapshot. CSV format: Date, Description, Reference, Debit, Credit.</p></div><div className="flex flex-wrap items-center gap-3"><input type="file" accept=".csv,text/csv" onChange={event=>void importStatement(event.target.files?.[0])} className="text-xs"/><span className="text-xs text-slate-500">{statementFileName || 'No statement loaded'}</span><label className="text-xs">Statement net movement <input type="number" step="0.01" value={statementBalance} onChange={event=>setStatementBalance(event.target.value)} className="ml-2 w-36 rounded border p-1.5 dark:bg-slate-950"/></label><button type="button" onClick={autoMatchStatement} disabled={!statementLines.length} className="rounded bg-blue-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Auto-match</button><button type="button" onClick={()=>void saveReconciliation()} disabled={!statementLines.length||saving} className="rounded bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Save Snapshot</button></div><div className="grid grid-cols-3 gap-3 text-xs"><div className="rounded bg-slate-50 p-3 dark:bg-slate-950">Statement lines <strong className="float-right">{statementLines.length}</strong></div><div className="rounded bg-emerald-50 p-3 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">Matched <strong className="float-right">{statementLines.filter(row=>row.matchedVoucherId).length}</strong></div><div className="rounded bg-amber-50 p-3 text-amber-800 dark:bg-amber-950 dark:text-amber-300">Unmatched <strong className="float-right">{statementLines.filter(row=>!row.matchedVoucherId).length}</strong></div></div><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b text-slate-500"><th className="p-2">Date / Reference</th><th className="p-2">Description</th><th className="p-2">Direction</th><th className="p-2 text-right">Amount</th><th className="p-2">Ledger Match</th></tr></thead><tbody className="divide-y">{statementLines.map((row,index)=><tr key={`${row.date}-${index}`}><td className="p-2">{row.date}<div>{row.reference}</div></td><td className="p-2">{row.description}</td><td className="p-2">{row.direction}</td><td className="p-2 text-right">{formatBdt(row.amount)}</td><td className="p-2"><select aria-label={`Match statement row ${index + 1}`} value={row.matchedVoucherId || ''} onChange={event=>setStatementLines(current=>current.map((item,i)=>i===index?{...item,matchedVoucherId:Number(event.target.value)||undefined}:item))} className="max-w-56 rounded border p-1 dark:bg-slate-950"><option value="">Unmatched</option>{vouchers.filter(v=>v.lines.some(line=>line.accountCode==='1020'&&Math.abs(Math.max(Number(line.debitBdt),Number(line.creditBdt))-row.amount)<0.01)).map(v=><option key={v.id} value={v.id}>{v.voucherNumber} · {v.voucherDate} · {v.referenceNo}</option>)}</select></td></tr>)}</tbody></table></div><div><h3 className="mb-2 text-sm font-semibold">Saved reconciliation snapshots</h3>{reconciliationHistory.length ? reconciliationHistory.map(record=><div key={record.id} className="mb-2 rounded border p-3 text-xs">{String(record.data.statementFileName || 'Bank statement')} · {String(record.data.savedAt || '')} · {String(record.data.matchedCount || 0)} matched / {String(record.data.unmatchedCount || 0)} unmatched · Net movement {formatBdt(Number(record.data.statementBalanceBdt || 0))}</div>) : <p className="text-xs text-slate-500">No reconciliation snapshots saved.</p>}</div></section>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Trial Balance Total Debit</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {formatBdt(totals.debitBdt)}
          </div>
          <div className="mt-1 text-xs text-slate-500">{vouchers.length} posted vouchers</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Trial Balance Total Credit</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {formatBdt(totals.creditBdt)}
          </div>
          <div className="mt-1 text-xs text-slate-500">{trialBalance.length} active ledger accounts</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Ledger Integrity Check</div>
          <div className="mt-1.5 flex items-center gap-2 text-lg font-bold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-5 h-5" />
            <span>{totals.balanced ? 'Balanced (0.00 Variance)' : 'Out of Balance'}</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">Enforced server-side inside SQL transactions</div>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        {(
          [
            ['vouchers', 'Posted Journal Vouchers'],
            ['trial', 'Live Trial Balance'],
            ['accounts', 'Chart of Accounts'],
          ] as const
        ).map(([tabId, label]) => (
          <button
            key={tabId}
            type="button"
            onClick={() => setActiveTab(tabId)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === tabId
                ? 'border-blue-700 text-blue-700 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'vouchers' ? (
        <div className="space-y-4">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">{t(lang, 'loading')}</div>
          ) : vouchers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">{t(lang, 'noRecords')}</div>
          ) : (
            vouchers.map((v) => (
              <div
                key={v.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
              >
                <div className="px-4 py-3 bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-mono-num font-bold text-slate-900 dark:text-white">{v.voucherNumber}</span>
                    <span className="mx-2 text-slate-400">·</span>
                    <span className="font-medium text-blue-700 dark:text-blue-400">{v.voucherType} Voucher</span>
                    <span className="mx-2 text-slate-400">·</span>
                    <span className="font-mono-num text-slate-500">{v.voucherDate}</span>
                    {v.referenceNo && (
                      <>
                        <span className="mx-2 text-slate-400">·</span>
                        <span className="font-mono-num text-slate-500">Ref: {v.referenceNo}</span>
                      </>
                    )}
                  </div>
                  <div className="font-mono-num font-semibold text-slate-900 dark:text-white">
                    Dr {formatBdt(v.totalDebitBdt)} = Cr {formatBdt(v.totalCreditBdt)}
                  </div>
                <PrintRecordButton title={`${v.voucherType} Voucher`} reference={v.voucherNumber} fields={[
                  { label: 'Voucher Date', value: v.voucherDate }, { label: 'Reference', value: v.referenceNo },
                  { label: 'Narration', value: v.narration },
                  { label: 'Ledger Lines', value: v.lines.map((line) => `${line.accountCode} · ${line.accountName} · Dr ${formatBdt(line.debitBdt)} · Cr ${formatBdt(line.creditBdt)}${line.lineMemo ? ` · ${line.lineMemo}` : ''}`).join('\n') },
                  { label: 'Total Debit', value: formatBdt(v.totalDebitBdt) }, { label: 'Total Credit', value: formatBdt(v.totalCreditBdt) },
                  { label: 'Posting Status', value: 'Posted' },
                ]} />
                </div>
                <div className="px-4 py-2 text-xs text-slate-600 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  {v.narration}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                        <th className="py-2 px-4">Code</th>
                        <th className="py-2 px-4">Account Head</th>
                        <th className="py-2 px-4">Line Memo</th>
                        <th className="py-2 px-4 text-right">Debit (৳)</th>
                        <th className="py-2 px-4 text-right">Credit (৳)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {v.lines.map((line, i) => (
                        <tr key={line.id || i}>
                          <td className="py-2 px-4 font-mono-num text-slate-500">{line.accountCode}</td>
                          <td className="py-2 px-4 font-medium text-slate-800 dark:text-slate-200">{line.accountName}</td>
                          <td className="py-2 px-4 text-slate-500">{line.lineMemo || '—'}</td>
                          <td className="py-2 px-4 text-right font-mono-num text-slate-900 dark:text-white">
                            {Number(line.debitBdt) > 0 ? formatBdt(line.debitBdt) : '—'}
                          </td>
                          <td className="py-2 px-4 text-right font-mono-num text-slate-900 dark:text-white">
                            {Number(line.creditBdt) > 0 ? formatBdt(line.creditBdt) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      ) : activeTab === 'trial' ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                  <th className="py-3 px-4">Account Code</th>
                  <th className="py-3 px-4">Ledger Account Name</th>
                  <th className="py-3 px-4 text-right">Total Debit (৳)</th>
                  <th className="py-3 px-4 text-right">Total Credit (৳)</th>
                  <th className="py-3 px-4 text-right">Net Balance (৳)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {trialBalance.map((row) => {
                  const net = row.debitBdt - row.creditBdt;
                  return (
                    <tr key={row.accountCode}>
                      <td className="py-3 px-4 font-mono-num text-slate-500">{row.accountCode}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{row.accountName}</td>
                      <td className="py-3 px-4 text-right font-mono-num">{formatBdt(row.debitBdt)}</td>
                      <td className="py-3 px-4 text-right font-mono-num">{formatBdt(row.creditBdt)}</td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold">
                        {formatBdt(Math.abs(net))} {net >= 0 ? 'Dr' : 'Cr'}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-50 dark:bg-slate-900/80 font-bold">
                  <td colSpan={2} className="py-3 px-4 text-xs uppercase tracking-wide">Grand Total</td>
                  <td className="py-3 px-4 text-right font-mono-num">{formatBdt(totals.debitBdt)}</td>
                  <td className="py-3 px-4 text-right font-mono-num">{formatBdt(totals.creditBdt)}</td>
                  <td className="py-3 px-4 text-right font-mono-num text-emerald-700 dark:text-emerald-400">
                    {totals.balanced ? 'BALANCED' : 'UNBALANCED'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800"><h2 className="font-semibold">Built-in Chart of Accounts</h2><p className="mt-1 text-xs text-slate-500">Account codes are shared with voucher validation and the general ledger. Add or edit account heads only after server-side account rules and migration support are configured.</p></div>
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800"><tr><th className="p-3">Code</th><th className="p-3">Account Head</th><th className="p-3">Class</th><th className="p-3 text-right">Debits</th><th className="p-3 text-right">Credits</th><th className="p-3 text-right">Balance</th></tr></thead><tbody className="divide-y dark:divide-slate-800">{CHART_OF_ACCOUNTS.map(account => { const balance = trialBalance.find(row => row.accountCode === account.code); const debitBdt = balance?.debitBdt || 0; const creditBdt = balance?.creditBdt || 0; const net = debitBdt - creditBdt; const accountClass = account.code.startsWith('1') ? 'Asset' : account.code.startsWith('2') ? 'Liability' : account.code.startsWith('4') ? 'Income' : 'Expense'; return <tr key={account.code}><td className="p-3 font-mono-num text-slate-500">{account.code}</td><td className="p-3 font-medium">{account.name}</td><td className="p-3"><span className="rounded-full bg-slate-100 px-2 py-1 text-xs dark:bg-slate-800">{accountClass}</span></td><td className="p-3 text-right font-mono-num">{formatBdt(debitBdt)}</td><td className="p-3 text-right font-mono-num">{formatBdt(creditBdt)}</td><td className="p-3 text-right font-mono-num font-semibold">{formatBdt(Math.abs(net))} {net >= 0 ? 'Dr' : 'Cr'}</td></tr>; })}</tbody></table></div>
        </div>
      )}

      {/* Post Voucher Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Post Balanced Double-Entry Journal Voucher
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePostVoucher} className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Voucher No. *</label>
                  <input
                    required
                    value={voucherNumber}
                    onChange={(e) => setVoucherNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Type *</label>
                  <select
                    value={voucherType}
                    onChange={(e) => setVoucherType(e.target.value as VoucherRow['voucherType'])}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Journal">Journal</option>
                    <option value="Receipt">Receipt</option>
                    <option value="Payment">Payment</option>
                    <option value="Contra">Contra</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={voucherDate}
                    onChange={(e) => setVoucherDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Job / Inv Ref</label>
                  <input
                    placeholder="CTG-IMP-2026-0001"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Narration *</label>
                <input
                  required
                  placeholder="Being C&F agency commission received via bank transfer"
                  value={narration}
                  onChange={(e) => setNarration(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">Ledger Lines</span>
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        { accountCode: '1110', accountName: 'Accounts Receivable — Clients', debitBdt: '0', creditBdt: '0', lineMemo: '' },
                      ])
                    }
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    + Add Line
                  </button>
                </div>

                {lines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={line.accountCode}
                      onChange={(e) => {
                        const acc = CHART_OF_ACCOUNTS.find((a) => a.code === e.target.value);
                        if (acc) updateLine(idx, { accountCode: acc.code, accountName: acc.name });
                      }}
                      className="col-span-5 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {CHART_OF_ACCOUNTS.map((a) => (
                        <option key={a.code} value={a.code}>{a.code} — {a.name}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Debit"
                      value={line.debitBdt}
                      onChange={(e) => updateLine(idx, { debitBdt: e.target.value, creditBdt: Number(e.target.value) > 0 ? '0' : line.creditBdt })}
                      className="col-span-3 px-2.5 py-2 text-xs font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Credit"
                      value={line.creditBdt}
                      onChange={(e) => updateLine(idx, { creditBdt: e.target.value, debitBdt: Number(e.target.value) > 0 ? '0' : line.debitBdt })}
                      className="col-span-3 px-2.5 py-2 text-xs font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      disabled={lines.length <= 2}
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 p-2 text-slate-400 hover:text-red-600 disabled:opacity-30"
                      aria-label="Remove line"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div
                className={`px-4 py-2.5 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  liveValidation.balanced
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                }`}
              >
                <span className="font-mono-num">
                  Dr {formatBdt(liveValidation.totalDebitBdt)} · Cr {formatBdt(liveValidation.totalCreditBdt)}
                </span>
                <span className="font-semibold">
                  {liveValidation.balanced ? 'Balanced — Ready to Post' : liveValidation.error}
                </span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700">
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving || !liveValidation.balanced}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-50"
                >
                  {saving ? 'Posting...' : 'Post Voucher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
