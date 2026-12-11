import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FileCheck2, Info, Plus, Search, X } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { formatBdt, t } from '../../services/i18n';
import { useAuth } from '../../hooks/useAuth';
import { CUSTOMS_HOUSES } from '../../../../src/server/services/erp-logic';
import { calculateCustomsTotalDuty } from '../../../../backend/src/services/workflow-and-finance';
import { PrintRecordButton } from '../../../../src/components/PrintRecordButton';

interface CustomsDeclaration {
  id: number;
  jobId: number;
  jobNumber: string;
  jobType: string;
  clientName: string;
  declarationType: 'Bill of Entry' | 'Bill of Export';
  beNumber: string;
  beDate: string;
  customsOffice: string;
  assessmentNumber: string;
  hsCode: string;
  assessableValueBdt: string;
  customsDutyBdt: string;
  regulatoryDutyBdt: string;
  supplementaryDutyBdt: string;
  vatBdt: string;
  advanceTaxBdt: string;
  aitBdt: string;
  totalDutyTaxBdt: string;
  assessmentStatus: 'Prepared' | 'Submitted' | 'Queried' | 'Assessed' | 'Duty Paid' | 'Released';
  paymentChallanRef: string;
  releaseOrderRef: string;
  verificationStatus: 'Pending Verification' | 'Verified by Authorized Officer';
  queryRemarks: string;
}

interface JobOption {
  id: number;
  jobNumber: string;
  jobType: string;
  clientName: string;
}
interface SettingsReference { id: number; data: Record<string, string> }

const ASSESSMENT_STATUSES: CustomsDeclaration['assessmentStatus'][] = [
  'Prepared',
  'Submitted',
  'Queried',
  'Assessed',
  'Duty Paid',
  'Released',
];

const emptyForm = {
  jobId: 0,
  declarationType: 'Bill of Entry' as 'Bill of Entry' | 'Bill of Export',
  beNumber: '',
  beDate: new Date().toISOString().slice(0, 10),
  customsOffice: 'Custom House Chattogram',
  assessmentNumber: '',
  hsCode: '',
  assessableValueBdt: '0',
  customsDutyBdt: '0',
  regulatoryDutyBdt: '0',
  supplementaryDutyBdt: '0',
  vatBdt: '0',
  advanceTaxBdt: '0',
  aitBdt: '0',
  assessmentStatus: 'Prepared' as CustomsDeclaration['assessmentStatus'],
  paymentChallanRef: '',
  releaseOrderRef: '',
  queryRemarks: '',
};

export const CustomsPage: React.FC<{ initialFeature?: string }> = ({ initialFeature }) => {
  const { session, lang, can, notify } = useAuth();
  const [declarations, setDeclarations] = useState<CustomsDeclaration[]>([]);
  const [jobsList, setJobsList] = useState<JobOption[]>([]);
  const [settingsReferences, setSettingsReferences] = useState<SettingsReference[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [declarationFilter, setDeclarationFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [custRes, jobsRes, settingsRes] = await Promise.all([
        apiRequest<{ declarations: CustomsDeclaration[] }>('/customs'),
        apiRequest<{ jobs: JobOption[] }>('/jobs'),
        apiRequest<{ records: SettingsReference[] }>(`/workspace-records?module=${encodeURIComponent('System Settings')}`).catch(() => ({ records: [] })),
      ]);
      setDeclarations(custRes.declarations);
      setJobsList(jobsRes.jobs);
      setSettingsReferences(settingsRes.records.filter((record) => record.data.status !== 'Inactive'));
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to load customs declarations.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadData();
  }, [loadData, session?.tenant.id]);

  useEffect(() => {
    if (['Bill of Entry Register', 'Bill of Entry (BE)', 'Customs Assessment', 'Duty & Tax Calculation / Records', 'Import Clearance Status'].includes(initialFeature || '')) setDeclarationFilter('Bill of Entry');
    else if (['Bill of Export Register', 'Export Customs Processing', 'Shipping Bill / Bill of Export'].includes(initialFeature || '')) setDeclarationFilter('Bill of Export');
    else setDeclarationFilter('all');
    setStatusFilter('all');
  }, [initialFeature]);

  const openCreate = () => {
    const exportFeature = ['Bill of Export Register', 'Export Customs Processing', 'Shipping Bill / Bill of Export'].includes(initialFeature || '');
    const jobType = exportFeature ? 'Export' : 'Import';
    const matchingJob = jobsList.find((job) => job.jobType === jobType);
    setForm({
      ...emptyForm,
      jobId: matchingJob?.id || 0,
      declarationType: exportFeature ? 'Bill of Export' : 'Bill of Entry',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/customs', { method: 'POST', body: form });
      notify('success', `Recorded customs declaration ${form.beNumber}`);
      setModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to save declaration.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPatch = async (
    id: number,
    patch: Partial<Pick<CustomsDeclaration, 'assessmentStatus' | 'verificationStatus'>>
  ) => {
    try {
      await apiRequest(`/customs/${id}`, { method: 'PATCH', body: patch });
      notify('success', 'Customs declaration updated.');
      await loadData();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const totalDutyPreview = calculateCustomsTotalDuty({
    customsDutyBdt: Number(form.customsDutyBdt) || 0,
    regulatoryDutyBdt: Number(form.regulatoryDutyBdt) || 0,
    supplementaryDutyBdt: Number(form.supplementaryDutyBdt) || 0,
    vatBdt: Number(form.vatBdt) || 0,
    advanceTaxBdt: Number(form.advanceTaxBdt) || 0,
    aitBdt: Number(form.aitBdt) || 0,
  });

  const totalDutyAll = declarations.reduce((s, d) => s + Number(d.totalDutyTaxBdt || 0), 0);
  const compatibleJobs = jobsList.filter((job) => job.jobType === (form.declarationType === 'Bill of Entry' ? 'Import' : 'Export'));
  const releasedCount = declarations.filter((d) => d.assessmentStatus === 'Released').length;
  const verifiedCount = declarations.filter(
    (d) => d.verificationStatus === 'Verified by Authorized Officer'
  ).length;
  const filteredDeclarations = declarations.filter((declaration) => {
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || `${declaration.beNumber} ${declaration.jobNumber} ${declaration.clientName} ${declaration.hsCode} ${declaration.customsOffice} ${declaration.assessmentNumber} ${declaration.paymentChallanRef}`.toLowerCase().includes(query);
    const featureMatch = initialFeature === 'Document Verification'
      ? declaration.verificationStatus === 'Pending Verification'
      : initialFeature === 'Port Release Status'
        ? ['Duty Paid', 'Released'].includes(declaration.assessmentStatus)
        : ['Pending Customs Activities', 'Import Clearance Status', 'Export Customs Processing', 'Customs Assessment'].includes(initialFeature || '')
        ? !['Duty Paid', 'Released'].includes(declaration.assessmentStatus)
        : true;
    return matchesSearch && featureMatch && (declarationFilter === 'all' || declaration.declarationType === declarationFilter) && (statusFilter === 'all' || declaration.assessmentStatus === statusFilter);
  });
  const customsHouseOptions = Array.from(new Set([...CUSTOMS_HOUSES, ...settingsReferences.filter((row) => row.data.settingType === 'port-customs' && row.data.kind === 'Customs House').map((row) => row.data.name).filter(Boolean)]));
  const hsCodeReferences = settingsReferences.filter((row) => row.data.settingType === 'hs-code');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t(lang, 'navCustoms')}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Bill of Entry (Import) & Bill of Export / Shipping Bill (Export) · NBR Duty & Tax Register
          </p>
          {initialFeature && <p className="mt-1 text-xs font-medium text-blue-700 dark:text-blue-400">{initialFeature}{initialFeature === 'Document Verification' ? ' · Showing declarations awaiting verification' : initialFeature === 'Port Release Status' ? ' · Showing declarations with duty paid or release recorded' : ['Import Clearance Status', 'Pending Customs Activities', 'Export Customs Processing'].includes(initialFeature) ? ' · Showing declarations still awaiting duty payment or release' : initialFeature === 'Customs Assessment' ? ' · Showing assessments still awaiting duty payment or release' : ''}</p>}
        </div>
        {can('customs:create') && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record B/E or Shipping Bill</span>
          </button>
        )}
      </div>

      {/* Explicit NBR / ASYCUDA Compliance Notice */}
      <div className="px-4 py-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 flex items-start gap-3 text-xs text-blue-950 dark:text-blue-200">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" />
        <p>
          <strong>Manual ASYCUDA World Reference Tracking:</strong> Official Bill of Entry / Bill of Export submission and duty payments are performed via authorized NBR ASYCUDA World portals. This ERP tracks references, HS codes, CD/RD/SD/VAT/AT/AIT breakdowns, and Authorized Officer verification without claiming direct government API submission.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Declarations</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {declarations.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">{releasedCount} Released · {verifiedCount} Officer Verified</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Assessed Duty & Tax</div>
          <div className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
            {formatBdt(totalDutyAll)}
          </div>
          <div className="mt-1 text-xs text-slate-500">CD + RD + SD + VAT + AT + AIT</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Primary Customs Station</div>
          <div className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white truncate">
            Custom House Chattogram
          </div>
          <div className="mt-1 text-xs text-slate-500">Dhaka ICD · Benapole · Mongla supported</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search declaration, job, client, HS code or challan" className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950"/></div>
        <select aria-label="Filter declaration type" value={declarationFilter} onChange={event=>setDeclarationFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"><option value="all">All declarations</option><option value="Bill of Entry">Bill of Entry</option><option value="Bill of Export">Bill of Export</option></select>
        <select aria-label="Filter assessment status" value={statusFilter} onChange={event=>setStatusFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"><option value="all">All assessment statuses</option>{ASSESSMENT_STATUSES.map(status=><option key={status}>{status}</option>)}</select>
        <span className="text-xs text-slate-500">Showing {filteredDeclarations.length} of {declarations.length}</span>
      </div>

      {/* Declarations Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                <th className="py-3 px-4">Declaration & Job</th>
                <th className="py-3 px-4">Customs Station & HS</th>
                <th className="py-3 px-4 text-right">Assessable Value</th>
                <th className="py-3 px-4 text-right">Duty Breakdown (CD/VAT/AIT)</th>
                <th className="py-3 px-4 text-right">Total Duty & Tax</th>
                <th className="py-3 px-4">Assessment Status</th>
                <th className="py-3 px-4">Verification</th>
                <th className="py-3 px-4">Document</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">{t(lang, 'loading')}</td>
                </tr>
              ) : filteredDeclarations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">{t(lang, 'noRecords')}</td>
                </tr>
              ) : (
                filteredDeclarations.map((dec) => (
                  <tr key={dec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-mono-num font-semibold text-slate-900 dark:text-white">
                        {dec.beNumber}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {dec.declarationType} · {dec.jobNumber} · {dec.clientName}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="text-slate-800 dark:text-slate-200 font-medium">{dec.customsOffice}</div>
                      <div className="font-mono-num text-slate-500 mt-0.5">
                        HS: {dec.hsCode || '—'} · Assess: {dec.assessmentNumber || 'Pending'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatBdt(dec.assessableValueBdt)}
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      <div>CD: {formatBdt(dec.customsDutyBdt)}</div>
                      <div>VAT: {formatBdt(dec.vatBdt)} · AIT: {formatBdt(dec.aitBdt)}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatBdt(dec.totalDutyTaxBdt)}
                    </td>
                    <td className="py-3 px-4">
                      {can('customs:edit') ? (
                        <select
                          value={dec.assessmentStatus}
                          onChange={(e) =>
                            handleQuickPatch(dec.id, {
                              assessmentStatus: e.target.value as CustomsDeclaration['assessmentStatus'],
                            })
                          }
                          aria-label={`Assessment status for ${dec.beNumber}`}
                          className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          {ASSESSMENT_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                          {dec.assessmentStatus}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {dec.verificationStatus === 'Verified by Authorized Officer' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Verified</span>
                        </span>
                      ) : can('customs:edit') ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickPatch(dec.id, {
                              verificationStatus: 'Verified by Authorized Officer',
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>Mark Verified</span>
                        </button>
                      ) : (
                        <span className="text-amber-700 dark:text-amber-400">Pending</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <PrintRecordButton title={dec.declarationType} reference={dec.beNumber} fields={[
                        { label: 'Job / Client', value: `${dec.jobNumber} / ${dec.clientName}` },
                        { label: 'Customs Station', value: dec.customsOffice }, { label: 'Declaration Date', value: dec.beDate },
                        { label: 'Assessment Number', value: dec.assessmentNumber }, { label: 'HS Code', value: dec.hsCode },
                        { label: 'Assessable Value', value: formatBdt(dec.assessableValueBdt) },
                        { label: 'Customs Duty', value: formatBdt(dec.customsDutyBdt) },
                        { label: 'Regulatory Duty', value: formatBdt(dec.regulatoryDutyBdt) },
                        { label: 'Supplementary Duty', value: formatBdt(dec.supplementaryDutyBdt) },
                        { label: 'VAT', value: formatBdt(dec.vatBdt) }, { label: 'AT / AIT', value: `${formatBdt(dec.advanceTaxBdt)} / ${formatBdt(dec.aitBdt)}` },
                        { label: 'Total Duty & Tax', value: formatBdt(dec.totalDutyTaxBdt) },
                        { label: 'Assessment Status', value: dec.assessmentStatus }, { label: 'Verification', value: dec.verificationStatus },
                        { label: 'Payment Challan', value: dec.paymentChallanRef }, { label: 'Release Order', value: dec.releaseOrderRef },
                        { label: 'Remarks', value: dec.queryRemarks },
                      ]} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record B/E Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Record Bill of Entry / Bill of Export Declaration
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">C&F Job *</label>
                  <select
                    required
                    value={form.jobId}
                    onChange={(e) => setForm({ ...form, jobId: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value={0} disabled>Select Job</option>
                    {compatibleJobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.jobNumber} ({j.jobType}) — {j.clientName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Declaration Type *</label>
                  <select
                    value={form.declarationType}
                    onChange={(e) =>
                      (() => {
                        const declarationType = e.target.value as 'Bill of Entry' | 'Bill of Export';
                        const jobType = declarationType === 'Bill of Entry' ? 'Import' : 'Export';
                        const firstMatchingJob = jobsList.find((job) => job.jobType === jobType);
                        setForm({ ...form, declarationType, jobId: firstMatchingJob?.id || 0 });
                      })()
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Bill of Entry">Bill of Entry (Import)</option>
                    <option value="Bill of Export">Bill of Export / Shipping Bill (Export)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">B/E or S/B Ref No. *</label>
                  <input
                    required
                    placeholder="e.g. C-452819"
                    value={form.beNumber}
                    onChange={(e) => setForm({ ...form, beNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Declaration Date</label>
                  <input
                    type="date"
                    value={form.beDate}
                    onChange={(e) => setForm({ ...form, beDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Customs Office</label>
                  <select
                    value={form.customsOffice}
                    onChange={(e) => setForm({ ...form, customsOffice: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {customsHouseOptions.map((ch) => (
                      <option key={ch} value={ch}>{ch}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">HS Code</label>
                  <input
                    list="configured-hs-codes"
                    placeholder="7204.49.00"
                    value={form.hsCode}
                    onChange={(e) => setForm({ ...form, hsCode: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <datalist id="configured-hs-codes">{hsCodeReferences.map((row) => <option key={row.id} value={row.data.code}>{row.data.name}</option>)}</datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Assessable Value (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.assessableValueBdt}
                    onChange={(e) => setForm({ ...form, assessableValueBdt: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-900 dark:text-white mb-3">
                  Bangladesh NBR Duty & Tax Breakdown (BDT)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(
                    [
                      ['customsDutyBdt', 'Customs Duty (CD)'],
                      ['regulatoryDutyBdt', 'Regulatory Duty (RD)'],
                      ['supplementaryDutyBdt', 'Supplementary Duty (SD)'],
                      ['vatBdt', 'VAT (15%)'],
                      ['advanceTaxBdt', 'Advance Tax (AT)'],
                      ['aitBdt', 'Advance Income Tax (AIT)'],
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field}>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">{label}</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={form[field]}
                        onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-3 px-4 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-400">Computed Total Duty & Tax Payable:</span>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">{formatBdt(totalDutyPreview)}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">A-Challan / e-Payment Ref</label>
                  <input
                    value={form.paymentChallanRef}
                    onChange={(e) => setForm({ ...form, paymentChallanRef: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Release Order Ref</label>
                  <input
                    value={form.releaseOrderRef}
                    onChange={(e) => setForm({ ...form, releaseOrderRef: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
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
    </div>
  );
};
