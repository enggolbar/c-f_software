import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { formatBdt, t } from '../../services/i18n';
import { useAuth } from '../../hooks/useAuth';
import { PrintRecordButton } from '../../../../src/components/PrintRecordButton';

interface LedgerRow {
  id: number;
  voucherNumber: string;
  voucherDate: string;
  voucherType: string;
  referenceNo: string;
  narration: string;
  accountCode: string;
  accountName: string;
  debitBdt: string | number;
  creditBdt: string | number;
  runningBalanceBdt: number;
  lineMemo: string;
}

const ACCOUNTS = [
  ['1010', 'Cash in Hand'], ['1020', 'Bank Operating Account'], ['1110', 'Accounts Receivable â€” Clients'],
  ['1120', 'Recoverable Customs & Port Disbursements'], ['1130', 'Employee Advances Receivable'], ['2010', 'Accounts Payable â€” Suppliers'],
  ['2020', 'Client Advance Deposits Liability'], ['2100', 'VAT Output Payable'], ['2110', 'Input VAT Recoverable'],
  ['4010', 'C&F Agency Commission Revenue'], ['5010', 'Direct Job & Documentation Expense'],
  ['5020', 'Staff Salary & Allowance Expense'], ['5030', 'Office & Administration Expense'],
  ['5040', 'Transport & Delivery Expense'],
] as const;

export const AccountLedgerPage: React.FC = () => {
  const { session, lang, notify } = useAuth();
  const today = new Date().toISOString().slice(0, 10);
  const [accountCode, setAccountCode] = useState('1020');
  const [fromDate, setFromDate] = useState(`${today.slice(0, 4)}-01-01`);
  const [toDate, setToDate] = useState(today);
  const [accountName, setAccountName] = useState('');
  const [opening, setOpening] = useState(0);
  const [debit, setDebit] = useState(0);
  const [credit, setCredit] = useState(0);
  const [closing, setClosing] = useState(0);
  const [entries, setEntries] = useState<LedgerRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({ accountCode, fromDate, toDate });
      const data = await apiRequest<{
        accountName: string; openingBalanceBdt: number; debitBdt: number; creditBdt: number;
        closingBalanceBdt: number; entries: LedgerRow[];
      }>(`/accounting/ledger?${query}`);
      setAccountName(data.accountName || ACCOUNTS.find(([code]) => code === accountCode)?.[1] || '');
      setOpening(data.openingBalanceBdt);
      setDebit(data.debitBdt);
      setCredit(data.creditBdt);
      setClosing(data.closingBalanceBdt);
      setEntries(data.entries);
    } catch (error) {
      notify('error', error instanceof Error ? error.message : 'Unable to load account ledger.');
    } finally {
      setLoading(false);
    }
  }, [accountCode, fromDate, toDate, notify]);

  useEffect(() => { void loadLedger(); }, [loadLedger, session?.tenant.id]);

  const ledgerPrintFields = [
    { label: 'Company', value: session?.tenant.name || '' },
    { label: 'Account', value: `${accountCode} Â· ${accountName}` },
    { label: 'Period', value: `${fromDate} to ${toDate}` },
    { label: 'Opening Balance', value: formatBdt(opening) },
    { label: 'Transactions', value: entries.map((entry) => `${entry.voucherDate} Â· ${entry.voucherNumber} Â· ${entry.narration} Â· Dr ${formatBdt(entry.debitBdt)} Â· Cr ${formatBdt(entry.creditBdt)} Â· Balance ${formatBdt(entry.runningBalanceBdt)}`).join('\n') || 'No transactions in this period.' },
    { label: 'Period Debit / Credit', value: `${formatBdt(debit)} / ${formatBdt(credit)}` },
    { label: 'Closing Balance (Dr positive)', value: formatBdt(closing) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{t(lang, 'navLedger')}</h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Posted double-entry transactions with opening and running account balances.</p>
        </div>
        <PrintRecordButton title="Account Ledger" reference={`${accountCode}-${fromDate}-${toDate}`} fields={ledgerPrintFields} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Ledger Account
          <select value={accountCode} onChange={(event) => setAccountCode(event.target.value)} className="mt-1 block w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {ACCOUNTS.map(([code, name]) => <option key={code} value={code}>{code} â€” {name}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">From Date
          <input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="mt-1 block w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">To Date
          <input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className="mt-1 block w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        {[
          ['Opening Balance', opening], ['Period Debit', debit], ['Period Credit', credit], ['Closing Balance', closing],
        ].map(([label, value]) => (
          <div key={String(label)} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">{label}</div>
            <div className="mt-1 text-lg font-bold font-mono-num text-slate-900 dark:text-white">{formatBdt(Number(value))}</div>
          </div>
        ))}
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">{accountCode} Â· {accountName || 'Account Ledger'}</div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead><tr className="bg-slate-50 dark:bg-slate-800 text-xs text-slate-500">
              <th className="py-3 px-4">Date / Voucher</th><th className="py-3 px-4">Particulars / Reference</th>
              <th className="py-3 px-4 text-right">Debit (BDT)</th><th className="py-3 px-4 text-right">Credit (BDT)</th>
              <th className="py-3 px-4 text-right">Running Balance (Dr âˆ’ Cr)</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <tr><td className="py-3 px-4" colSpan={2}>Opening Balance</td><td colSpan={2}></td><td className="py-3 px-4 text-right font-mono-num">{formatBdt(opening)}</td></tr>
              {loading ? <tr><td colSpan={5} className="p-8 text-center text-slate-500">{t(lang, 'loading')}</td></tr> : entries.length === 0 ? (
                <tr><td colSpan={5} className="p-8 text-center text-slate-500">{t(lang, 'noRecords')}</td></tr>
              ) : entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="py-3 px-4 whitespace-nowrap"><div>{entry.voucherDate}</div><div className="text-xs text-slate-500">{entry.voucherNumber} Â· {entry.voucherType}</div></td>
                  <td className="py-3 px-4"><div>{entry.narration}</div><div className="text-xs text-slate-500">{entry.referenceNo || entry.lineMemo || 'â€”'}</div></td>
                  <td className="py-3 px-4 text-right font-mono-num">{Number(entry.debitBdt) ? formatBdt(entry.debitBdt) : 'â€”'}</td>
                  <td className="py-3 px-4 text-right font-mono-num">{Number(entry.creditBdt) ? formatBdt(entry.creditBdt) : 'â€”'}</td>
                  <td className="py-3 px-4 text-right font-mono-num font-semibold">{formatBdt(entry.runningBalanceBdt)}</td>
                </tr>
              ))}
              {!loading && <tr className="bg-slate-50 dark:bg-slate-800 font-bold"><td colSpan={2} className="py-3 px-4">Period Totals / Closing</td><td className="py-3 px-4 text-right font-mono-num">{formatBdt(debit)}</td><td className="py-3 px-4 text-right font-mono-num">{formatBdt(credit)}</td><td className="py-3 px-4 text-right font-mono-num">{formatBdt(closing)}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

