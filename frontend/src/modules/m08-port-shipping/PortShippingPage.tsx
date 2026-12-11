import React, { useCallback, useEffect, useState } from 'react';
import { Info, Pencil, Plus, Search, X } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { formatBdt, t } from '../../services/i18n';
import { useAuth } from '../../hooks/useAuth';
import { BANGLADESH_PORTS } from '../../../../src/server/services/erp-logic';
import { PrintRecordButton } from '../../../../src/components/PrintRecordButton';

interface ContainerRow {
  id: number;
  jobId: number;
  jobNumber: string;
  clientName: string;
  containerNumber: string;
  containerSizeType: string;
  shippingLine: string;
  vesselName: string;
  voyageNo: string;
  portName: string;
  terminalName: string;
  dischargeDate: string;
  deliveryOrderNo: string;
  gatePassNo: string;
  portChargesBdt: string;
  demurrageBdt: string;
  detentionBdt: string;
  emptyReturnDate: string;
  movementStatus:
    | 'Arrived'
    | 'Discharged'
    | 'At Port Yard'
    | 'DO Issued'
    | 'Gate Out'
    | 'Delivered'
    | 'Empty Returned';
}

interface JobOption {
  id: number;
  jobNumber: string;
  clientName: string;
}
interface SettingsReference { id: number; data: Record<string, string> }

const MOVEMENT_STATUSES: ContainerRow['movementStatus'][] = [
  'Arrived',
  'Discharged',
  'At Port Yard',
  'DO Issued',
  'Gate Out',
  'Delivered',
  'Empty Returned',
];

const CHATTOGRAM_TERMINALS = [
  'New Mooring Container Terminal (NCT)',
  'Chittagong Container Terminal (CCT)',
  'General Cargo Berth (GCB)',
  'Patenga Container Terminal (PCT)',
  'Kamalapur ICD Yard',
  'Off-Dock Private ICD',
];

const emptyForm = {
  jobId: 0,
  containerNumber: '',
  containerSizeType: '40ft HC',
  shippingLine: 'Maersk Bangladesh',
  vesselName: '',
  voyageNo: '',
  portName: 'Chattogram Port',
  terminalName: 'New Mooring Container Terminal (NCT)',
  dischargeDate: new Date().toISOString().slice(0, 10),
  deliveryOrderNo: '',
  gatePassNo: '',
  portChargesBdt: '0',
  demurrageBdt: '0',
  detentionBdt: '0',
  emptyReturnDate: '',
  movementStatus: 'At Port Yard' as ContainerRow['movementStatus'],
};

export const PortShippingPage: React.FC<{ initialFeature?: string }> = ({ initialFeature }) => {
  const { session, lang, can, notify } = useAuth();
  const [containers, setContainers] = useState<ContainerRow[]>([]);
  const [jobsList, setJobsList] = useState<JobOption[]>([]);
  const [settingsReferences, setSettingsReferences] = useState<SettingsReference[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [movementFilter, setMovementFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [portRes, jobsRes, settingsRes] = await Promise.all([
        apiRequest<{ containers: ContainerRow[] }>('/port'),
        apiRequest<{ jobs: JobOption[] }>('/jobs'),
        apiRequest<{ records: SettingsReference[] }>(`/workspace-records?module=${encodeURIComponent('System Settings')}`).catch(() => ({ records: [] })),
      ]);
      setContainers(portRes.containers);
      setJobsList(jobsRes.jobs);
      setSettingsReferences(settingsRes.records.filter((record) => record.data.status !== 'Inactive'));
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to load port containers.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadData();
  }, [loadData, session?.tenant.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest(editingId ? `/port/${editingId}` : '/port', { method: editingId ? 'PATCH' : 'POST', body: form });
      notify('success', editingId ? `Updated container ${form.containerNumber.toUpperCase()}` : `Registered container ${form.containerNumber.toUpperCase()}`);
      setEditingId(null);
      setForm(emptyForm);
      setModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to register container.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: number, movementStatus: ContainerRow['movementStatus']) => {
    try {
      await apiRequest(`/port/${id}`, { method: 'PATCH', body: { movementStatus } });
      notify('success', `Container movement updated to ${movementStatus}`);
      await loadData();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to update movement status.');
    }
  };
  const openEdit = (container: ContainerRow) => {
    setEditingId(container.id);
    setForm({ jobId: container.jobId, containerNumber: container.containerNumber, containerSizeType: container.containerSizeType, shippingLine: container.shippingLine, vesselName: container.vesselName, voyageNo: container.voyageNo, portName: container.portName, terminalName: container.terminalName, dischargeDate: container.dischargeDate, deliveryOrderNo: container.deliveryOrderNo, gatePassNo: container.gatePassNo, portChargesBdt: container.portChargesBdt, demurrageBdt: container.demurrageBdt, detentionBdt: container.detentionBdt, emptyReturnDate: container.emptyReturnDate, movementStatus: container.movementStatus });
    setModalOpen(true);
  };

  const totalPortCharges = containers.reduce(
    (s, c) => s + Number(c.portChargesBdt || 0) + Number(c.demurrageBdt || 0) + Number(c.detentionBdt || 0),
    0
  );
  const totalDemurrage = containers.reduce((s, c) => s + Number(c.demurrageBdt || 0), 0);
  const filteredContainers = containers.filter((container) => {
    const query = search.trim().toLowerCase();
    const matches = !query || `${container.containerNumber} ${container.jobNumber} ${container.clientName} ${container.vesselName} ${container.voyageNo} ${container.shippingLine} ${container.deliveryOrderNo} ${container.gatePassNo}`.toLowerCase().includes(query);
    const featureMatch = initialFeature === 'Vessel / Voyage Information' ? Boolean(container.vesselName || container.voyageNo)
      : initialFeature === 'Port Arrival & Departure' ? ['Arrived', 'Discharged', 'At Port Yard', 'DO Issued', 'Gate Out', 'Delivered', 'Empty Returned'].includes(container.movementStatus)
      : initialFeature === 'Shipping Line Status' ? Boolean(container.shippingLine)
      : initialFeature === 'Container Demurrage / Detention' ? Number(container.demurrageBdt) + Number(container.detentionBdt) > 0
      : true;
    return matches && featureMatch && (movementFilter === 'all' || container.movementStatus === movementFilter);
  });
  const configuredPorts = settingsReferences.filter((row) => row.data.settingType === 'port-customs' && row.data.kind === 'Port').map((row) => row.data.name).filter(Boolean);
  const configuredTerminals = settingsReferences.filter((row) => row.data.settingType === 'port-customs' && row.data.kind === 'Terminal').map((row) => row.data.name).filter(Boolean);
  const portOptions = Array.from(new Set([...BANGLADESH_PORTS, ...configuredPorts]));
  const terminalOptions = Array.from(new Set([...CHATTOGRAM_TERMINALS, ...configuredTerminals]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t(lang, 'navPort')}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Chattogram Port Terminals (NCT, CCT, GCB, PCT) · Vessel, Container Yard, DO, Gate Pass & Demurrage
          </p>
          {initialFeature && <p className="mt-1 text-xs font-medium text-blue-700 dark:text-blue-400">{initialFeature} · {filteredContainers.length} matching container record(s)</p>}
        </div>
        {can('jobs:create') && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm({ ...emptyForm, jobId: jobsList[0]?.id || 0 });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Register Container</span>
          </button>
        )}
      </div>

      {/* CPA PCS / TOS Manual Integration Notice */}
      <div className="px-4 py-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 flex items-start gap-3 text-xs text-blue-950 dark:text-blue-200">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" />
        <p>
          <strong>Chattogram Port Authority (CPA) PCS & TOS Note:</strong> Version 1 operates with manual container reference, Delivery Order (DO), and Gate Pass tracking. Direct CPA Port Community System / Terminal Operating System API synchronization can be added after authorized credentials and integration access are obtained.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Tracked Containers</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {containers.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {containers.filter((c) => c.movementStatus === 'At Port Yard').length} At Port Yard ·{' '}
            {containers.filter((c) => c.movementStatus === 'Delivered' || c.movementStatus === 'Empty Returned').length} Delivered
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Port, Demurrage & Detention</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {formatBdt(totalPortCharges)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Total tracked port & shipping line charges</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Accrued Demurrage</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-amber-700 dark:text-amber-400">
            {formatBdt(totalDemurrage)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Monitor free-time expiry to reduce port demurrage</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search container, shipment, client, vessel, line or DO" className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950"/></div>
        <select aria-label="Filter container movement" value={movementFilter} onChange={event=>setMovementFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"><option value="all">All movement statuses</option>{MOVEMENT_STATUSES.map(status=><option key={status}>{status}</option>)}</select>
        <span className="text-xs text-slate-500">Showing {filteredContainers.length} of {containers.length}</span>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                <th className="py-3 px-4">Container & Job</th>
                <th className="py-3 px-4">Vessel & Shipping Line</th>
                <th className="py-3 px-4">Port & Terminal</th>
                <th className="py-3 px-4">DO / Gate Pass</th>
                <th className="py-3 px-4 text-right">Port / Demurrage</th>
                <th className="py-3 px-4">Movement Status</th>
                <th className="py-3 px-4">Record Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">{t(lang, 'loading')}</td>
                </tr>
              ) : filteredContainers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">{t(lang, 'noRecords')}</td>
                </tr>
              ) : (
                filteredContainers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-mono-num font-semibold text-slate-900 dark:text-white">
                        {c.containerNumber}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {c.containerSizeType} · {c.jobNumber} · {c.clientName}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {c.vesselName || '—'} {c.voyageNo ? `(${c.voyageNo})` : ''}
                      </div>
                      <div className="text-slate-500 mt-0.5">{c.shippingLine || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="text-slate-800 dark:text-slate-200">{c.portName}</div>
                      <div className="text-slate-500 mt-0.5">{c.terminalName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono-num text-slate-600 dark:text-slate-300">
                      <div>DO: {c.deliveryOrderNo || 'Pending'}</div>
                      <div className="text-slate-500 mt-0.5">GP: {c.gatePassNo || 'Pending'}</div>
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-mono-num whitespace-nowrap">
                      <div className="text-slate-900 dark:text-white font-semibold">
                        Port: {formatBdt(c.portChargesBdt)}
                      </div>
                      <div className="text-amber-700 dark:text-amber-400 mt-0.5">
                        Dem: {formatBdt(c.demurrageBdt)}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      {can('jobs:edit') ? (
                        <select
                          value={c.movementStatus}
                          onChange={(e) =>
                            handleStatusChange(c.id, e.target.value as ContainerRow['movementStatus'])
                          }
                          aria-label={`Movement status for ${c.containerNumber}`}
                          className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          {MOVEMENT_STATUSES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs font-medium">{c.movementStatus}</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {can('jobs:edit') && <button type="button" onClick={() => openEdit(c)} aria-label={`Edit container ${c.containerNumber}`} title="Edit container, port, vessel, release and charge details" className="mb-2 inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:border-slate-700 dark:text-blue-300"><Pencil className="h-3.5 w-3.5"/>Edit</button>}
                      <PrintRecordButton title="Container & Port Record" reference={c.containerNumber} fields={[
                        { label: 'Job / Client', value: `${c.jobNumber} / ${c.clientName}` },
                        { label: 'Container Size / Type', value: c.containerSizeType }, { label: 'Shipping Line', value: c.shippingLine },
                        { label: 'Vessel / Voyage', value: `${c.vesselName} / ${c.voyageNo}` },
                        { label: 'Port / Terminal', value: `${c.portName} / ${c.terminalName}` },
                        { label: 'Discharge Date', value: c.dischargeDate }, { label: 'Delivery Order', value: c.deliveryOrderNo },
                        { label: 'Gate Pass', value: c.gatePassNo }, { label: 'Port Charges', value: formatBdt(c.portChargesBdt) },
                        { label: 'Demurrage / Detention', value: `${formatBdt(c.demurrageBdt)} / ${formatBdt(c.detentionBdt)}` },
                        { label: 'Movement Status', value: c.movementStatus }, { label: 'Empty Return Date', value: c.emptyReturnDate },
                      ]} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {editingId ? 'Edit Port Container & Shipping Line Entry' : 'Register Port Container & Shipping Line Entry'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">C&F Job *</label>
                  <select
                    required
                    value={form.jobId}
                    onChange={(e) => setForm({ ...form, jobId: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value={0} disabled>Select Job</option>
                    {jobsList.map((j) => (
                      <option key={j.id} value={j.id}>{j.jobNumber} — {j.clientName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Container Number *</label>
                  <input
                    required
                    placeholder="MSKU9182734"
                    value={form.containerNumber}
                    onChange={(e) => setForm({ ...form, containerNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Size / Type</label>
                  <select
                    value={form.containerSizeType}
                    onChange={(e) => setForm({ ...form, containerSizeType: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="20ft GP">20ft GP</option>
                    <option value="40ft GP">40ft GP</option>
                    <option value="40ft HC">40ft HC</option>
                    <option value="40ft Reefer">40ft Reefer</option>
                    <option value="LCL Loose">LCL Loose</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Shipping Line</label>
                  <input
                    value={form.shippingLine}
                    onChange={(e) => setForm({ ...form, shippingLine: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Vessel & Voyage</label>
                  <input
                    placeholder="MV Cape Flores / V-204E"
                    value={form.vesselName}
                    onChange={(e) => setForm({ ...form, vesselName: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Port</label>
                  <select
                    value={form.portName}
                    onChange={(e) => setForm({ ...form, portName: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {portOptions.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Terminal / Yard</label>
                  <select
                    value={form.terminalName}
                    onChange={(e) => setForm({ ...form, terminalName: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {terminalOptions.map((tr) => <option key={tr} value={tr}>{tr}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Delivery Order (DO)</label>
                  <input
                    value={form.deliveryOrderNo}
                    onChange={(e) => setForm({ ...form, deliveryOrderNo: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Gate Pass No.</label>
                  <input
                    value={form.gatePassNo}
                    onChange={(e) => setForm({ ...form, gatePassNo: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Port Charges (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.portChargesBdt}
                    onChange={(e) => setForm({ ...form, portChargesBdt: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Demurrage (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.demurrageBdt}
                    onChange={(e) => setForm({ ...form, demurrageBdt: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Detention (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.detentionBdt}
                    onChange={(e) => setForm({ ...form, detentionBdt: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Discharge Date</label>
                  <input type="date" value={form.dischargeDate} onChange={(e) => setForm({ ...form, dischargeDate: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Empty Return Date</label>
                  <input type="date" value={form.emptyReturnDate} onChange={(e) => setForm({ ...form, emptyReturnDate: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700"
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
    </div>
  );
};
