import React, { useCallback, useEffect, useState } from 'react';
import { Download, Eye, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { downloadCsv, formatBdt, t } from '../lib/i18n';
import { CLIENT_CATEGORIES } from '../server/services/erp-logic';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PrintRecordButton } from '../components/PrintRecordButton';

interface ClientRow {
  id: number;
  clientCode: string;
  companyName: string;
  category: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  binNumber: string;
  tinNumber: string;
  ircNumber: string;
  ercNumber: string;
  tradeLicenseNo: string;
  bankInfo: string;
  creditLimitBdt: string;
  outstandingBalanceBdt: string;
  advanceBalanceBdt: string;
  paymentTermsDays: number;
  followUpNotes: string;
  status: 'active' | 'inactive' | 'on_hold';
  jobCount: number;
}

interface ClientProfileSummary {
  client: ClientRow;
  shipments: { id: number; jobNumber: string; jobType: string; status: string; etaDate: string; portName: string; serviceRevenueBdt: string; createdAt: string }[];
  invoices: { id: number; invoiceNumber: string; invoiceType: string; invoiceDate: string; dueDate: string; totalAmountBdt: string; paidAmountBdt: string; dueAmountBdt: number; creditNoteTotalBdt?: number; debitNoteTotalBdt?: number; status: string }[];
  receipts: { id: number; invoiceNumber: string; paymentDate: string; amountBdt: string; paymentAccountName: string; referenceNo: string }[];
  adjustments?: { invoiceNumber: string; noteNumber: string; noteType: string; noteDate: string; amountBdt: string | number; reason: string }[];
  summary: { shipmentCount: number; invoiceCount: number; receivableBdt: number; collectedBdt: number };
}

const emptyClient = {
  clientCode: '',
  companyName: '',
  category: 'Importer' as (typeof CLIENT_CATEGORIES)[number],
  contactPerson: '',
  phone: '',
  email: '',
  address: '',
  binNumber: '',
  tinNumber: '',
  ircNumber: '',
  ercNumber: '',
  tradeLicenseNo: '',
  bankInfo: '',
  creditLimitBdt: '1000000',
  outstandingBalanceBdt: '0',
  advanceBalanceBdt: '0',
  paymentTermsDays: 30,
  followUpNotes: '',
  status: 'active' as 'active' | 'inactive' | 'on_hold',
};

export const ClientsPage: React.FC<{ initialFeature?: string }> = ({ initialFeature }) => {
  const { session, lang, can, notify } = useAuth();
  const [clientsList, setClientsList] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyClient);
  const [saving, setSaving] = useState(false);

  const [archiveTarget, setArchiveTarget] = useState<ClientRow | null>(null);
  const [archiving, setArchiving] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileData, setProfileData] = useState<ClientProfileSummary | null>(null);
  const [profileError, setProfileError] = useState('');

  const loadClients = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (categoryFilter !== 'all') qs.set('category', categoryFilter);
      const res = await apiRequest<{ clients: ClientRow[] }>(`/clients?${qs.toString()}`);
      setClientsList(res.clients);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to load clients.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, notify]);

  useEffect(() => {
    loadClients();
  }, [loadClients, session?.tenant.id]);

  useEffect(() => {
    if (!initialFeature?.startsWith('Add New Client')) return;
    setEditingId(null);
    setForm({ ...emptyClient, clientCode: `CL-${1001 + clientsList.length}` });
    setModalOpen(true);
  }, [initialFeature]);

  const visibleClients = initialFeature === 'Client Due & Advance'
    ? clientsList.filter((client) => Number(client.outstandingBalanceBdt) > 0 || Number(client.advanceBalanceBdt) > 0)
    : clientsList;

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...emptyClient,
      clientCode: `CL-${1001 + clientsList.length}`,
    });
    setModalOpen(true);
  };

  const openEdit = (c: ClientRow) => {
    setEditingId(c.id);
    setForm({
      clientCode: c.clientCode,
      companyName: c.companyName,
      category: c.category as (typeof CLIENT_CATEGORIES)[number],
      contactPerson: c.contactPerson,
      phone: c.phone,
      email: c.email,
      address: c.address,
      binNumber: c.binNumber,
      tinNumber: c.tinNumber,
      ircNumber: c.ircNumber || '',
      ercNumber: c.ercNumber || '',
      tradeLicenseNo: c.tradeLicenseNo,
      bankInfo: c.bankInfo,
      creditLimitBdt: c.creditLimitBdt,
      outstandingBalanceBdt: c.outstandingBalanceBdt,
      advanceBalanceBdt: c.advanceBalanceBdt,
      paymentTermsDays: c.paymentTermsDays,
      followUpNotes: c.followUpNotes,
      status: c.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await apiRequest(`/clients/${editingId}`, { method: 'PUT', body: form });
        notify('success', `Updated client ${form.companyName}`);
      } else {
        await apiRequest('/clients', { method: 'POST', body: form });
        notify('success', `Added client ${form.companyName}`);
      }
      setModalOpen(false);
      await loadClients();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Failed to save client.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      await apiRequest(`/clients/${archiveTarget.id}`, { method: 'DELETE' });
      notify('success', `Archived ${archiveTarget.companyName}`);
      setArchiveTarget(null);
      await loadClients();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to archive client.');
    } finally {
      setArchiving(false);
    }
  };

  const openProfile = async (client: ClientRow) => {
    setProfileOpen(true); setProfileLoading(true); setProfileData(null); setProfileError('');
    try { setProfileData(await apiRequest<ClientProfileSummary>(`/clients/${client.id}/summary`)); }
    catch (err) { setProfileError(err instanceof Error ? err.message : 'Unable to load client profile.'); }
    finally { setProfileLoading(false); }
  };

  const handleExport = () => {
    downloadCsv(
      `anz-cnf-clients-${session?.tenant.companyCode || 'export'}.csv`,
      [
        'Client Code',
        'Company Name',
        'Category',
        'Contact Person',
        'Phone',
        'Email',
        'BIN',
        'TIN',
        'IRC',
        'ERC',
        'Credit Limit (BDT)',
        'Outstanding (BDT)',
        'Advance (BDT)',
        'Jobs',
        'Status',
      ],
      visibleClients.map((c) => [
        c.clientCode,
        c.companyName,
        c.category,
        c.contactPerson,
        c.phone,
        c.email,
        c.binNumber,
        c.tinNumber,
        c.ircNumber,
        c.ercNumber,
        c.creditLimitBdt,
        c.outstandingBalanceBdt,
        c.advanceBalanceBdt,
        c.jobCount,
        c.status,
      ])
    );
  };

  const portfolio = clientsList.reduce((summary, client) => ({
    active: summary.active + (client.status === 'active' ? 1 : 0),
    receivables: summary.receivables + Number(client.outstandingBalanceBdt || 0),
    advances: summary.advances + Number(client.advanceBalanceBdt || 0),
    availableCredit: summary.availableCredit + Math.max(0, Number(client.creditLimitBdt || 0) - Number(client.outstandingBalanceBdt || 0)),
  }), { active: 0, receivables: 0, advances: 0, availableCredit: 0 });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t(lang, 'navClients')}
          </h1>
          {initialFeature && <p className="mt-1 text-xs font-medium text-blue-700 dark:text-blue-400">{initialFeature}{initialFeature === 'Client Due & Advance' ? ' Â· Showing clients with outstanding or advance balances' : ['Client Profile', 'Client Transaction History', 'Client Ledger'].includes(initialFeature) ? ' Â· Select a client and open the ledger profile to review shipments, adjusted invoices, receipts and credit/debit notes' : ''}</p>}
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Importers, exporters, BIN/TIN compliance, credit limits, receivables, and advance balances
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(lang, 'exportCsv')}</span>
          </button>
          {can('clients:create') && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'addClient')}</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { label: 'Clients in current view', value: visibleClients.length.toLocaleString('en-BD'), foot: `${portfolio.active} active` },
          { label: 'Outstanding receivables', value: formatBdt(portfolio.receivables), foot: 'Across listed clients' },
          { label: 'Client advances', value: formatBdt(portfolio.advances), foot: 'Advance balances on file' },
          { label: 'Available credit capacity', value: formatBdt(portfolio.availableCredit), foot: 'Credit limit less outstanding' },
        ].map((item) => <div key={item.label} className="rounded-xl border border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs font-medium text-slate-500">{item.label}</p><p className="mt-2 text-xl font-bold font-mono-num text-slate-900 dark:text-white">{item.value}</p><p className="mt-1 text-xs text-slate-500">{item.foot}</p></div>)}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client code, company, contact, phone, or BIN..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by client category"
          className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
        >
          <option value="all">All Categories</option>
          {CLIENT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Clients Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                <th className="py-3 px-4">Client & Category</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">BIN / TIN</th>
                <th className="py-3 px-4 text-right">Credit Limit</th>
                <th className="py-3 px-4 text-right">Receivable</th>
                <th className="py-3 px-4 text-right">Advance</th>
                <th className="py-3 px-4 text-right">Jobs</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    {t(lang, 'loading')}
                  </td>
                </tr>
              ) : visibleClients.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    {t(lang, 'noRecords')}
                  </td>
                </tr>
              ) : (
                visibleClients.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {c.companyName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="font-mono-num">{c.clientCode}</span> Â· {c.category} Â·{' '}
                        <span
                          className={
                            c.status === 'active'
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-amber-700 dark:text-amber-400 font-medium'
                          }
                        >
                          {c.status}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {c.contactPerson || 'â€”'}
                      </div>
                      <div className="mt-0.5">{c.phone || c.email || 'â€”'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono-num text-slate-600 dark:text-slate-300">
                      <div>BIN: {c.binNumber || 'â€”'}</div>
                      <div className="text-slate-500 mt-0.5">TIN: {c.tinNumber || 'â€”'}</div>
                      <div className="text-slate-500 mt-0.5">IRC/ERC: {c.ircNumber || 'â€”'} / {c.ercNumber || 'â€”'}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {formatBdt(c.creditLimitBdt)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
                      {formatBdt(c.outstandingBalanceBdt)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {formatBdt(c.advanceBalanceBdt)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900 dark:text-white">
                      {c.jobCount}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button type="button" onClick={() => openProfile(c)} title={initialFeature === 'Client Ledger' ? 'Open client ledger' : 'Open client profile'} aria-label={initialFeature === 'Client Ledger' ? `Open ledger for ${c.companyName}` : `Open profile for ${c.companyName}`} className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40"><Eye className="w-3.5 h-3.5"/></button>
                          <PrintRecordButton title="Client Profile" reference={c.clientCode} fields={[
                            { label: 'Company', value: c.companyName }, { label: 'Category', value: c.category },
                            { label: 'Contact Person', value: c.contactPerson }, { label: 'Phone', value: c.phone },
                            { label: 'Email', value: c.email }, { label: 'BIN', value: c.binNumber },
                            { label: 'TIN', value: c.tinNumber }, { label: 'IRC', value: c.ircNumber },
                            { label: 'ERC', value: c.ercNumber }, { label: 'Address', value: c.address },
                            { label: 'Credit Limit', value: formatBdt(c.creditLimitBdt) },
                            { label: 'Receivable Balance', value: formatBdt(c.outstandingBalanceBdt) },
                            { label: 'Advance Balance', value: formatBdt(c.advanceBalanceBdt) }, { label: 'Status', value: c.status },
                          ]} />
                        {can('clients:edit') && (
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{t(lang, 'edit')}</span>
                          </button>
                        )}
                        {can('clients:delete') && (
                          <button
                            type="button"
                            onClick={() => setArchiveTarget(c)}
                            aria-label={`Archive ${c.companyName}`}
                            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create/Edit Client Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {editingId ? `Edit Client â€” ${form.clientCode}` : 'Register New Client'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Client Code *
                  </label>
                  <input
                    required
                    value={form.clientCode}
                    onChange={(e) => setForm({ ...form, clientCode: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Company Name *
                  </label>
                  <input
                    required
                    value={form.companyName}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        category: e.target.value as (typeof CLIENT_CATEGORIES)[number],
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {CLIENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Contact Person
                  </label>
                  <input
                    value={form.contactPerson}
                    onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        status: e.target.value as 'active' | 'inactive' | 'on_hold',
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="active">Active</option>
                    <option value="on_hold">On Hold</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Phone
                  </label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    BIN Number
                  </label>
                  <input
                    value={form.binNumber}
                    onChange={(e) => setForm({ ...form, binNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    TIN Number
                  </label>
                  <input
                    value={form.tinNumber}
                    onChange={(e) => setForm({ ...form, tinNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    IRC Number
                  </label>
                  <input
                    value={form.ircNumber}
                    onChange={(e) => setForm({ ...form, ircNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    ERC Number
                  </label>
                  <input
                    value={form.ercNumber}
                    onChange={(e) => setForm({ ...form, ercNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Payment Terms (Days)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="365"
                    value={form.paymentTermsDays}
                    onChange={(e) => setForm({ ...form, paymentTermsDays: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Credit Limit (à§³)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.creditLimitBdt}
                    onChange={(e) => setForm({ ...form, creditLimitBdt: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Opening Receivable (à§³)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={Boolean(editingId)}
                    value={form.outstandingBalanceBdt}
                    onChange={(e) => setForm({ ...form, outstandingBalanceBdt: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Opening Advance (à§³)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={Boolean(editingId)}
                    value={form.advanceBalanceBdt}
                    onChange={(e) => setForm({ ...form, advanceBalanceBdt: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Address & Bank Details
                </label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Business address"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 mb-2"
                />
                <input
                  value={form.bankInfo}
                  onChange={(e) => setForm({ ...form, bankInfo: e.target.value })}
                  placeholder="Primary LC bank & branch"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60"
                >
                  {saving ? 'Saving...' : t(lang, 'saveChanges')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {profileOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><section role="dialog" aria-modal="true" aria-label="Client profile" className="w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"><div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900"><div><p className="text-xs text-slate-500">Client profile & transaction history</p><h2 className="text-lg font-bold">{profileData?.client.companyName || 'Client profile'}</h2></div><button type="button" onClick={() => setProfileOpen(false)} aria-label="Close client profile" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4"/></button></div>{profileLoading ? <div className="p-12 text-center text-sm text-slate-500">Loading profile and historyâ€¦</div> : profileError ? <div role="alert" className="m-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">{profileError}</div> : profileData && <div className="space-y-6 p-5"><div className="grid grid-cols-1 gap-3 sm:grid-cols-4">{[{ label: 'Shipments', value: profileData.summary.shipmentCount }, { label: 'Issued invoices', value: profileData.summary.invoiceCount }, { label: 'Receivable', value: formatBdt(profileData.summary.receivableBdt) }, { label: 'Collected', value: formatBdt(profileData.summary.collectedBdt) }].map(item=><div key={item.label} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"><p className="text-xs text-slate-500">{item.label}</p><p className="mt-1 text-lg font-bold">{item.value}</p></div>)}</div><div className="grid grid-cols-1 gap-5 lg:grid-cols-2"><section><h3 className="mb-2 text-sm font-semibold">Shipment history</h3><div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800"><table className="w-full text-left text-xs"><thead className="bg-slate-50 dark:bg-slate-800"><tr><th className="p-2">Job</th><th className="p-2">Type / Status</th><th className="p-2">ETA</th></tr></thead><tbody>{profileData.shipments.length ? profileData.shipments.map(item=><tr key={item.id} className="border-t border-slate-100 dark:border-slate-800"><td className="p-2 font-mono-num">{item.jobNumber}</td><td className="p-2">{item.jobType}<span className="block text-slate-500">{item.status}</span></td><td className="p-2">{item.etaDate || 'â€”'}</td></tr>) : <tr><td colSpan={3} className="p-4 text-center text-slate-500">No shipments recorded.</td></tr>}</tbody></table></div></section><section><h3 className="mb-2 text-sm font-semibold">Invoice history</h3><div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800"><table className="w-full text-left text-xs"><thead className="bg-slate-50 dark:bg-slate-800"><tr><th className="p-2">Invoice</th><th className="p-2">Status</th><th className="p-2 text-right">Total / Due</th></tr></thead><tbody>{profileData.invoices.length ? profileData.invoices.map(item=><tr key={item.id} className="border-t border-slate-100 dark:border-slate-800"><td className="p-2"><span className="font-mono-num">{item.invoiceNumber}</span><span className="block text-slate-500">{item.invoiceDate}</span></td><td className="p-2">{item.status}</td><td className="p-2 text-right whitespace-nowrap">{formatBdt(item.totalAmountBdt)}{(Number(item.creditNoteTotalBdt || 0) + Number(item.debitNoteTotalBdt || 0)) > 0 && <span className="block text-indigo-700">CN {formatBdt(item.creditNoteTotalBdt || 0)} · DN {formatBdt(item.debitNoteTotalBdt || 0)}</span>}<span className="block text-amber-700">Due {formatBdt(item.dueAmountBdt)}</span></td></tr>) : <tr><td colSpan={3} className="p-4 text-center text-slate-500">No invoices recorded.</td></tr>}</tbody></table></div></section></div><section><h3 className="mb-2 text-sm font-semibold">Receipt history</h3><div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800"><table className="w-full text-left text-xs"><thead className="bg-slate-50 dark:bg-slate-800"><tr><th className="p-2">Date</th><th className="p-2">Invoice / Reference</th><th className="p-2">Account</th><th className="p-2 text-right">Amount</th></tr></thead><tbody>{profileData.receipts.length ? profileData.receipts.map(item=><tr key={item.id} className="border-t border-slate-100 dark:border-slate-800"><td className="p-2">{item.paymentDate}</td><td className="p-2">{item.invoiceNumber}<span className="block text-slate-500">{item.referenceNo || 'â€”'}</span></td><td className="p-2">{item.paymentAccountName}</td><td className="p-2 text-right">{formatBdt(item.amountBdt)}</td></tr>) : <tr><td colSpan={4} className="p-4 text-center text-slate-500">No receipts recorded.</td></tr>}</tbody></table></div></section></div>}</section></div>}

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Client Record"
        description={`Archive "${archiveTarget?.companyName}"? Historical jobs and ledger references remain preserved.`}
        confirmLabel="Archive Client"
        destructive
        loading={archiving}
        onConfirm={handleArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
};
