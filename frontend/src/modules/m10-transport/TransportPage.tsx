import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Search, X } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { formatBdt, t } from '../../services/i18n';
import { useAuth } from '../../hooks/useAuth';
import { PrintRecordButton } from '../../../../src/components/PrintRecordButton';

interface TripRow {
  id: number;
  jobId: number;
  jobNumber: string;
  clientName: string;
  challanNumber: string;
  transporterName: string;
  vehicleRegNo: string;
  driverName: string;
  driverPhone: string;
  pickupLocation: string;
  deliveryLocation: string;
  tripRentBdt: string;
  fuelTollExpenseBdt: string;
  driverExpenseBdt: string;
  status: 'Scheduled' | 'Dispatched' | 'In Transit' | 'Delivered';
  dispatchDate: string;
  deliveryDate: string;
}

interface JobOption {
  id: number;
  jobNumber: string;
  clientName: string;
}

const TRIP_STATUSES: TripRow['status'][] = ['Scheduled', 'Dispatched', 'In Transit', 'Delivered'];

const emptyForm = {
  jobId: 0,
  challanNumber: '',
  transporterName: 'Karnaphuli Prime Mover Agency',
  vehicleRegNo: '',
  driverName: '',
  driverPhone: '',
  pickupLocation: 'Chattogram Port NCT Gate',
  deliveryLocation: '',
  tripRentBdt: '28000',
  fuelTollExpenseBdt: '4500',
  driverExpenseBdt: '2000',
  status: 'Scheduled' as TripRow['status'],
  dispatchDate: new Date().toISOString().slice(0, 10),
  deliveryDate: '',
};

export const TransportPage: React.FC<{ initialFeature?: string }> = ({ initialFeature }) => {
  const { session, lang, can, notify } = useAuth();
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [jobsList, setJobsList] = useState<JobOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tripsRes, jobsRes] = await Promise.all([
        apiRequest<{ trips: TripRow[] }>('/transport'),
        apiRequest<{ jobs: JobOption[] }>('/jobs'),
      ]);
      setTrips(tripsRes.trips);
      setJobsList(jobsRes.jobs);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to load transport trips.');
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
      await apiRequest(editingId ? `/transport/${editingId}` : '/transport', { method: editingId ? 'PATCH' : 'POST', body: form });
      notify('success', editingId ? `Updated challan ${form.challanNumber.toUpperCase()}` : `Created challan ${form.challanNumber.toUpperCase()}`);
      setEditingId(null);
      setForm(emptyForm);
      setModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to save transport trip.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: number, status: TripRow['status']) => {
    try {
      await apiRequest(`/transport/${id}/status`, { method: 'PATCH', body: { status } });
      notify('success', `Trip status updated to ${status}`);
      await loadData();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to update trip status.');
    }
  };
  const openEdit = (trip: TripRow) => {
    setEditingId(trip.id);
    setForm({ jobId: trip.jobId, challanNumber: trip.challanNumber, transporterName: trip.transporterName, vehicleRegNo: trip.vehicleRegNo, driverName: trip.driverName, driverPhone: trip.driverPhone, pickupLocation: trip.pickupLocation, deliveryLocation: trip.deliveryLocation, tripRentBdt: trip.tripRentBdt, fuelTollExpenseBdt: trip.fuelTollExpenseBdt, driverExpenseBdt: trip.driverExpenseBdt, status: trip.status, dispatchDate: trip.dispatchDate, deliveryDate: trip.deliveryDate });
    setModalOpen(true);
  };

  const totalTransportCost = trips.reduce(
    (s, tr) => s + Number(tr.tripRentBdt || 0) + Number(tr.fuelTollExpenseBdt || 0) + Number(tr.driverExpenseBdt || 0),
    0
  );
  const filteredTrips = trips.filter((trip) => {
    const query = search.trim().toLowerCase();
    const matches = !query || `${trip.challanNumber} ${trip.jobNumber} ${trip.clientName} ${trip.transporterName} ${trip.vehicleRegNo} ${trip.driverName} ${trip.pickupLocation} ${trip.deliveryLocation}`.toLowerCase().includes(query);
    const scheduleMatch = initialFeature !== 'Delivery Schedule' || trip.status !== 'Delivered';
    return matches && scheduleMatch && (statusFilter === 'all' || trip.status === statusFilter);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t(lang, 'navTransport')}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Covered Van, Prime Mover & Truck Dispatch · Delivery Challans, Toll/Fuel & Factory Gate Delivery
          </p>
          {initialFeature && <p className="mt-1 text-xs font-medium text-blue-700 dark:text-blue-400">{initialFeature}{initialFeature === 'Delivery Schedule' ? ' · Upcoming and active vehicle movements; delivered trips are hidden' : ''}</p>}
        </div>
        {can('jobs:create') && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              const seq = String(trips.length + 101).padStart(3, '0');
              setForm({
                ...emptyForm,
                jobId: jobsList[0]?.id || 0,
                challanNumber: `DC-CTG-2026-${seq}`,
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Schedule Trip</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Active & Completed Trips</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">{trips.length}</div>
          <div className="mt-1 text-xs text-slate-500">
            {trips.filter((tr) => tr.status === 'Delivered').length} Delivered ·{' '}
            {trips.filter((tr) => tr.status === 'In Transit' || tr.status === 'Dispatched').length} On Road
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Fleet & Toll Cost</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {formatBdt(totalTransportCost)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Rent + Fuel/Bridge Toll + Driver Allowance</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Primary Corridor</div>
          <div className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">Chattogram → Dhaka / Gazipur</div>
          <div className="mt-1 text-xs text-slate-500">Port Gate Pickup to Importer Factory Delivery</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search challan, shipment, vehicle, driver or route" className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950"/></div>
        <select aria-label="Filter trip status" value={statusFilter} onChange={event=>setStatusFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"><option value="all">All trip statuses</option>{TRIP_STATUSES.map(status=><option key={status}>{status}</option>)}</select>
        <span className="text-xs text-slate-500">Showing {filteredTrips.length} of {trips.length}</span>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                <th className="py-3 px-4">Challan & Job</th>
                <th className="py-3 px-4">Vehicle & Driver</th>
                <th className="py-3 px-4">Route (Pickup → Delivery)</th>
                <th className="py-3 px-4 text-right">Rent + Expenses</th>
                <th className="py-3 px-4">Dispatch / Delivery</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">{t(lang, 'loading')}</td>
                </tr>
              ) : filteredTrips.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">{t(lang, 'noRecords')}</td>
                </tr>
              ) : (
                filteredTrips.map((tr) => {
                  const totalCost =
                    Number(tr.tripRentBdt || 0) +
                    Number(tr.fuelTollExpenseBdt || 0) +
                    Number(tr.driverExpenseBdt || 0);
                  return (
                    <tr key={tr.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-mono-num font-semibold text-slate-900 dark:text-white">
                          {tr.challanNumber}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {tr.jobNumber} · {tr.clientName}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                          {tr.vehicleRegNo}
                        </div>
                        <div className="text-slate-500 mt-0.5">
                          {tr.driverName} {tr.driverPhone ? `· ${tr.driverPhone}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="text-slate-800 dark:text-slate-200">{tr.pickupLocation}</div>
                        <div className="text-slate-500 mt-0.5">→ {tr.deliveryLocation}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-white">{formatBdt(totalCost)}</div>
                        <div className="text-[11px] text-slate-500">
                          Rent {formatBdt(tr.tripRentBdt)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono-num text-slate-500">
                        <div>Out: {tr.dispatchDate || '—'}</div>
                        <div>POD: {tr.deliveryDate || 'Pending'}</div>
                      </td>
                      <td className="py-3 px-4">
                        {can('jobs:edit') ? (
                          <select
                            value={tr.status}
                            onChange={(e) => handleStatusChange(tr.id, e.target.value as TripRow['status'])}
                            aria-label={`Trip status for ${tr.challanNumber}`}
                            className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {TRIP_STATUSES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs font-medium">{tr.status}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {can('jobs:edit') && <button type="button" onClick={() => openEdit(tr)} aria-label={`Edit trip ${tr.challanNumber}`} className="mb-2 inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:border-slate-700 dark:text-blue-300"><Pencil className="h-3.5 w-3.5"/>Edit trip</button>}
                        <PrintRecordButton title="Transport Delivery Challan" reference={tr.challanNumber} fields={[
                          { label: 'Job / Client', value: `${tr.jobNumber} / ${tr.clientName}` },
                          { label: 'Transporter', value: tr.transporterName }, { label: 'Vehicle', value: tr.vehicleRegNo },
                          { label: 'Driver / Phone', value: `${tr.driverName} / ${tr.driverPhone}` },
                          { label: 'Pickup', value: tr.pickupLocation }, { label: 'Delivery', value: tr.deliveryLocation },
                          { label: 'Trip Rent', value: formatBdt(tr.tripRentBdt) }, { label: 'Fuel / Toll', value: formatBdt(tr.fuelTollExpenseBdt) },
                          { label: 'Driver Expense', value: formatBdt(tr.driverExpenseBdt) }, { label: 'Dispatch Date', value: tr.dispatchDate },
                          { label: 'Delivery Date', value: tr.deliveryDate }, { label: 'Status', value: tr.status },
                        ]} />
                      </td>
                    </tr>
                  );
                })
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
                {editingId ? 'Edit Transport Trip & Delivery Challan' : 'Schedule Transport Trip & Issue Challan'}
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
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Delivery Challan No. *</label>
                  <input
                    required
                    value={form.challanNumber}
                    onChange={(e) => setForm({ ...form, challanNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Transporter *</label>
                  <input
                    required
                    value={form.transporterName}
                    onChange={(e) => setForm({ ...form, transporterName: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Vehicle Reg No. *</label>
                  <input
                    required
                    placeholder="CHATTO-METRO-U-11-4821"
                    value={form.vehicleRegNo}
                    onChange={(e) => setForm({ ...form, vehicleRegNo: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Driver Name *</label>
                  <input
                    required
                    placeholder="Md. Kamal Hossain"
                    value={form.driverName}
                    onChange={(e) => setForm({ ...form, driverName: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Pickup Location *</label>
                  <input
                    required
                    value={form.pickupLocation}
                    onChange={(e) => setForm({ ...form, pickupLocation: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Delivery Destination *</label>
                  <input
                    required
                    placeholder="Gazipur Industrial Factory Gate"
                    value={form.deliveryLocation}
                    onChange={(e) => setForm({ ...form, deliveryLocation: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Trip Rent (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.tripRentBdt}
                    onChange={(e) => setForm({ ...form, tripRentBdt: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Fuel & Toll (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.fuelTollExpenseBdt}
                    onChange={(e) => setForm({ ...form, fuelTollExpenseBdt: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Driver Allowance (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.driverExpenseBdt}
                    onChange={(e) => setForm({ ...form, driverExpenseBdt: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Trip Status<select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as TripRow['status'] })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">{TRIP_STATUSES.map((status) => <option key={status}>{status}</option>)}</select></label>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Dispatch Date<input type="date" value={form.dispatchDate} onChange={(e) => setForm({ ...form, dispatchDate: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Delivery Date<input type="date" value={form.deliveryDate} onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>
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
                  {saving ? 'Dispatching...' : t(lang, 'saveChanges')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
