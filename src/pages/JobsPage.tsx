import React, { useCallback, useEffect, useState } from 'react';
import { Download, History, Pencil, Plus, Search, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { downloadCsv, formatBdt, formatDateDhaka, t } from '../lib/i18n';
import {
  BANGLADESH_PORTS,
  calculateJobProfit,
  CUSTOMS_HOUSES,
} from '../server/services/erp-logic';
import {
  EXPORT_WORKFLOW_STEPS,
  getWorkflowSteps,
  IMPORT_WORKFLOW_STEPS,
} from '../../backend/src/services/workflow-and-finance';
import { PrintRecordButton } from '../components/PrintRecordButton';

interface JobRow {
  id: number;
  jobNumber: string;
  jobType: 'Import' | 'Export';
  clientId: number;
  clientName: string;
  clientCode: string;
  portName: string;
  customsHouse: string;
  lcNumber: string;
  blNumber: string;
  commercialInvoiceNo: string;
  commercialInvoiceDate: string;
  packingListNo: string;
  lcPaymentTerms: string;
  paymentMethod: string;
  beNumber: string;
  deliveryOrderNo: string;
  finalDeliveryDate: string;
  shippingBillNo: string;
  leoNumber: string;
  examinationStatus: string;
  igmReference: string;
  expReference: string;
  vesselName: string;
  voyageNo: string;
  containerNumber: string;
  hsCode: string;
  goodsDescription: string;
  invoiceCurrency: 'USD' | 'BDT' | 'EUR' | 'GBP' | 'CNY';
  invoiceValue: string;
  exchangeRate: string;
  serviceRevenueBdt: string;
  recoverableExpensesBdt: string;
  directCostsBdt: string;
  status: string;
  workflowStep: number;
  etaDate: string;
  remarks: string;
  profit: {
    serviceRevenueBdt: number;
    recoverableExpensesBdt: number;
    directCostsBdt: number;
    netProfitBdt: number;
    profitMarginPct: number;
  };
}

interface HistoryRow {
  id: number;
  stepNumber: number;
  statusLabel: string;
  remarks: string;
  changedByEmail: string;
  createdAt: string;
}

interface ClientOption {
  id: number;
  clientCode: string;
  companyName: string;
}

const emptyJobForm = {
  jobNumber: '',
  jobType: 'Import' as 'Import' | 'Export',
  clientId: 0,
  portName: 'Chattogram Port',
  customsHouse: 'Custom House Chattogram',
  lcNumber: '',
  blNumber: '',
  commercialInvoiceNo: '',
  commercialInvoiceDate: '',
  packingListNo: '',
  lcPaymentTerms: '',
  paymentMethod: '',
  beNumber: '',
  deliveryOrderNo: '',
  finalDeliveryDate: '',
  shippingBillNo: '',
  leoNumber: '',
  examinationStatus: 'Pending',
  igmReference: '',
  expReference: '',
  vesselName: '',
  voyageNo: '',
  containerNumber: '',
  hsCode: '',
  goodsDescription: '',
  invoiceCurrency: 'USD' as 'USD' | 'BDT' | 'EUR' | 'GBP' | 'CNY',
  invoiceValue: '0',
  exchangeRate: '119.50',
  serviceRevenueBdt: '0',
  recoverableExpensesBdt: '0',
  directCostsBdt: '0',
  workflowStep: 1,
  etaDate: '',
  remarks: '',
};

const ALL_WORKFLOW_LABELS = Array.from(
  new Set([
    ...IMPORT_WORKFLOW_STEPS.map((s) => s.label),
    ...EXPORT_WORKFLOW_STEPS.map((s) => s.label),
  ])
);

export const JobsPage: React.FC<{ initialTypeFilter?: 'all' | 'Import' | 'Export'; initialFeature?: string }> = ({ initialTypeFilter = 'all', initialFeature }) => {
  const { session, lang, can, notify } = useAuth();
  const [jobsList, setJobsList] = useState<JobRow[]>([]);
  const [clientOptions, setClientOptions] = useState<ClientOption[]>([]);
  const [jobPrefixes, setJobPrefixes] = useState({ jobPrefixImport: 'CTG-IMP-', jobPrefixExport: 'CTG-EXP-', defaultCurrency: 'BDT' as JobRow['invoiceCurrency'] });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'Import' | 'Export'>(initialTypeFilter);
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyJobForm);
  const [saving, setSaving] = useState(false);

  const [historyJob, setHistoryJob] = useState<JobRow | null>(null);
  const [historyRows, setHistoryRows] = useState<HistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => { setTypeFilter(initialTypeFilter); }, [initialTypeFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (typeFilter !== 'all') qs.set('jobType', typeFilter);
      if (statusFilter !== 'all') qs.set('status', statusFilter);

      const [jobsRes, clientsRes, companyRes] = await Promise.all([
        apiRequest<{ jobs: JobRow[] }>(`/jobs?${qs.toString()}`),
        apiRequest<{ clients: ClientOption[] }>('/clients'),
        apiRequest<{ company: { jobPrefixImport: string; jobPrefixExport: string; defaultCurrency: JobRow['invoiceCurrency'] } }>('/company').catch(() => ({ company: { jobPrefixImport: 'CTG-IMP-', jobPrefixExport: 'CTG-EXP-', defaultCurrency: 'BDT' as JobRow['invoiceCurrency'] } })),
      ]);
      setJobsList(jobsRes.jobs);
      setClientOptions(clientsRes.clients);
      setJobPrefixes(companyRes.company);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to load C&F jobs.');
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, statusFilter, notify]);

  useEffect(() => {
    loadData();
  }, [loadData, session?.tenant.id]);

  useEffect(() => {
    if (!initialFeature?.startsWith('New ') || !initialFeature.endsWith(' Shipment')) return;
    const jobType = initialFeature.includes('Export') ? 'Export' : 'Import';
    setTypeFilter(jobType);
    setEditingId(null);
    const seq = String(jobsList.length + 101).padStart(4, '0');
    const prefix = jobType === 'Import' ? jobPrefixes.jobPrefixImport : jobPrefixes.jobPrefixExport;
    const year = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric' }).format(new Date());
    setForm({ ...emptyJobForm, jobType, jobNumber: `${prefix}${year}-${seq}`, invoiceCurrency: jobPrefixes.defaultCurrency, clientId: clientOptions[0]?.id || 0 });
    setModalOpen(true);
  }, [initialFeature]);

  const openCreateModal = () => {
    setEditingId(null);
    const seq = String(jobsList.length + 101).padStart(4, '0');
    const jobType = typeFilter === 'Export' ? 'Export' : 'Import';
    const prefix = jobType === 'Import' ? jobPrefixes.jobPrefixImport : jobPrefixes.jobPrefixExport;
    const year = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric' }).format(new Date());
    setForm({
      ...emptyJobForm,
      jobType,
      jobNumber: `${prefix}${year}-${seq}`,
      invoiceCurrency: jobPrefixes.defaultCurrency,
      clientId: clientOptions[0]?.id || 0,
    });
    setModalOpen(true);
  };

  const openEditModal = (job: JobRow) => {
    setEditingId(job.id);
    setForm({
      jobNumber: job.jobNumber,
      jobType: job.jobType,
      clientId: job.clientId,
      portName: job.portName,
      customsHouse: job.customsHouse,
      lcNumber: job.lcNumber,
      blNumber: job.blNumber,
      commercialInvoiceNo: job.commercialInvoiceNo || '',
      commercialInvoiceDate: job.commercialInvoiceDate || '',
      packingListNo: job.packingListNo || '',
      lcPaymentTerms: job.lcPaymentTerms || '',
      paymentMethod: job.paymentMethod || '',
      beNumber: job.beNumber,
      deliveryOrderNo: job.deliveryOrderNo || '',
      finalDeliveryDate: job.finalDeliveryDate || '',
      shippingBillNo: job.shippingBillNo || '',
      leoNumber: job.leoNumber || '',
      examinationStatus: job.examinationStatus || 'Pending',
      igmReference: job.igmReference || '',
      expReference: job.expReference || '',
      vesselName: job.vesselName,
      voyageNo: job.voyageNo,
      containerNumber: job.containerNumber,
      hsCode: job.hsCode,
      goodsDescription: job.goodsDescription,
      invoiceCurrency: job.invoiceCurrency,
      invoiceValue: job.invoiceValue,
      exchangeRate: job.exchangeRate,
      serviceRevenueBdt: job.serviceRevenueBdt,
      recoverableExpensesBdt: job.recoverableExpensesBdt,
      directCostsBdt: job.directCostsBdt,
      workflowStep: job.workflowStep || 1,
      etaDate: job.etaDate,
      remarks: job.remarks,
    });
    setModalOpen(true);
  };

  const openHistoryModal = async (job: JobRow) => {
    setHistoryJob(job);
    setHistoryLoading(true);
    try {
      const res = await apiRequest<{ history: HistoryRow[] }>(`/jobs/${job.id}/history`);
      setHistoryRows(res.history);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to load workflow history.');
      setHistoryRows([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await apiRequest(`/jobs/${editingId}`, { method: 'PUT', body: form });
        notify('success', `Updated job ${form.jobNumber}`);
      } else {
        await apiRequest('/jobs', { method: 'POST', body: form });
        notify('success', `Created job ${form.jobNumber}`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to save job.');
    } finally {
      setSaving(false);
    }
  };

  const handleStepChange = async (job: JobRow, nextStep: number) => {
    const steps = getWorkflowSteps(job.jobType);
    const target = steps.find((s) => s.step === nextStep);
    if (!target) return;
    try {
      await apiRequest(`/jobs/${job.id}/status`, {
        method: 'PATCH',
        body: { workflowStep: target.step, status: target.label },
      });
      notify('success', `${job.jobNumber} moved to Step ${target.step}/${steps.length}: ${target.label}`);
      await loadData();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleExport = () => {
    downloadCsv(
      `anz-cnf-jobs-${session?.tenant.companyCode || 'export'}.csv`,
      [
        'Job Number',
        'Type',
        'Client',
        'Port',
        'Customs House',
        'LC Number',
        'B/L Number',
        'IGM / EXP Ref',
        'BE / SB Ref',
        'Container',
        'HS Code',
        'Workflow Step',
        'Status',
        'Service Revenue (BDT)',
        'Recoverable Expenses (BDT)',
        'Direct Costs (BDT)',
        'Net Job Profit (BDT)',
      ],
      jobsList.map((j) => [
        j.jobNumber,
        j.jobType,
        j.clientName,
        j.portName,
        j.customsHouse,
        j.lcNumber,
        j.blNumber,
        j.jobType === 'Import' ? j.igmReference : j.expReference,
        j.beNumber,
        j.containerNumber,
        j.hsCode,
        `${j.workflowStep}/${j.jobType === 'Export' ? 9 : 10}`,
        j.status,
        j.profit.serviceRevenueBdt,
        j.profit.recoverableExpensesBdt,
        j.profit.directCostsBdt,
        j.profit.netProfitBdt,
      ])
    );
  };

  const livePreviewProfit = calculateJobProfit({
    serviceRevenueBdt: form.serviceRevenueBdt,
    recoverableExpensesBdt: form.recoverableExpensesBdt,
    directCostsBdt: form.directCostsBdt,
  });

  const formWorkflowSteps = getWorkflowSteps(form.jobType);
  const visibleJobs = jobsList.filter((job) => {
    if (initialFeature === 'Customs Examination' || initialFeature === 'Examination Status') return !['Passed', 'Released'].includes(job.examinationStatus || 'Pending');
    if (initialFeature === 'Shipment Tracking') return !['Delivered', 'Closed'].includes(job.status);
    if (initialFeature === 'Export Delivery Status') return job.jobType === 'Export' && !['Delivered', 'Closed'].includes(job.status);
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t(lang, 'navJobs')}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Import and export workflow, customs references, shipment details, and job costing
          </p>
          {initialFeature && <p className="mt-1 text-xs font-medium text-blue-700 dark:text-blue-400">{initialFeature}{['Customs Examination','Examination Status'].includes(initialFeature) ? ' · Showing shipments with examination work still open' : initialFeature === 'Shipment Tracking' ? ' · Showing active shipments; edit a shipment to update documents, milestones or status' : initialFeature === 'Export Delivery Status' ? ' · Showing active export shipments and their delivery milestones' : ['Bill of Lading (B/L)', 'Commercial Invoice', 'Export Invoice', 'Packing List', 'LC / TT Information', 'Import General Manifest (IGM) Information', 'EXP Form Information', 'Let Export Order (LEO)', 'Delivery Order (DO)', 'Final Delivery'].includes(initialFeature) ? ' · Showing shipment records so missing document or milestone details can be added' : ''}</p>}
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
          {can('jobs:create') && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'addJob')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center gap-3 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search job #, LC, B/L, IGM, EXP, B/E, container, or client..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium">
          {(['all', 'Import', 'Export'] as const).map((tp) => (
            <button
              key={tp}
              type="button"
              onClick={() => setTypeFilter(tp)}
              className={`px-3 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                typeFilter === tp
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tp === 'all' ? 'All Jobs' : tp}
            </button>
          ))}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by workflow stage"
          className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 max-w-[240px]"
        >
          <option value="all">All Workflow Stages</option>
          {ALL_WORKFLOW_LABELS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Data Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                <th className="py-3 px-4">Job & Consignment</th>
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Documents & Release</th>
                <th className="py-3 px-4">Bangladesh C&F Workflow</th>
                <th className="py-3 px-4 text-right">Service Rev.</th>
                <th className="py-3 px-4 text-right">Net Profit</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    {t(lang, 'loading')}
                  </td>
                </tr>
              ) : visibleJobs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    {t(lang, 'noRecords')}
                  </td>
                </tr>
              ) : (
                visibleJobs.map((job) => {
                  const steps = getWorkflowSteps(job.jobType);
                  const currentStep = Math.min(Math.max(job.workflowStep || 1, 1), steps.length);
                  return (
                    <tr
                      key={job.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-mono-num font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {job.jobNumber}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {job.jobType} · {job.portName}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {job.clientName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                          {job.goodsDescription || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 font-mono-num">
                        <div>
                          B/E: {job.beNumber || 'Pending'} ·{' '}
                          {job.jobType === 'Import'
                            ? `IGM: ${job.igmReference || '—'}`
                            : `EXP: ${job.expReference || '—'}`}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                          B/L: {job.blNumber || '—'} · {job.containerNumber || '—'}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">Invoice: {job.commercialInvoiceNo || 'Pending'} · Packing: {job.packingListNo || 'Pending'}</div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">DO: {job.deliveryOrderNo || 'Pending'} · LEO: {job.leoNumber || 'Pending'}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[11px] font-mono-num text-blue-700 dark:text-blue-400 font-semibold mb-1">
                          Step {currentStep}/{steps.length}
                        </div>
                        {can('jobs:edit') ? (
                          <select
                            value={currentStep}
                            onChange={(e) => handleStepChange(job, Number(e.target.value))}
                            aria-label={`Workflow step for ${job.jobNumber}`}
                            className="px-2 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 max-w-[220px]"
                          >
                            {steps.map((st) => (
                              <option key={st.step} value={st.step}>
                                {st.step}. {lang === 'bn' ? st.labelBn : st.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-slate-700 dark:text-slate-300">
                            {job.status}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap">
                        <div className="text-slate-900 dark:text-white">{formatBdt(job.profit.serviceRevenueBdt)}</div>
                        <div className="text-[11px] text-slate-500">
                          Rec: {formatBdt(job.profit.recoverableExpensesBdt)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap">
                        <div
                          className={`font-semibold ${
                            job.profit.netProfitBdt >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {formatBdt(job.profit.netProfitBdt)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {job.profit.profitMarginPct}% margin
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <PrintRecordButton title="C&F Job Sheet" reference={job.jobNumber} fields={[
                            { label: 'Job Type', value: job.jobType }, { label: 'Client', value: job.clientName },
                            { label: 'Port', value: job.portName }, { label: 'Customs House', value: job.customsHouse },
                            { label: 'LC / Contract', value: job.lcNumber }, { label: 'B/L', value: job.blNumber },
                            { label: 'Commercial Invoice', value: job.commercialInvoiceNo }, { label: 'Packing List', value: job.packingListNo },
                            { label: 'B/E', value: job.beNumber }, { label: 'IGM / EXP Ref', value: job.igmReference || job.expReference },
                            { label: 'Delivery Order', value: job.deliveryOrderNo }, { label: 'Shipping Bill', value: job.shippingBillNo },
                            { label: 'LEO', value: job.leoNumber }, { label: 'Examination Status', value: job.examinationStatus },
                            { label: 'Vessel / Voyage', value: `${job.vesselName} / ${job.voyageNo}` },
                            { label: 'Container', value: job.containerNumber }, { label: 'Goods', value: job.goodsDescription },
                            { label: 'Workflow Status', value: job.status }, { label: 'ETA', value: job.etaDate },
                            { label: 'Service Revenue', value: formatBdt(job.profit.serviceRevenueBdt) },
                            { label: 'Recoverable Expenses', value: formatBdt(job.profit.recoverableExpensesBdt) },
                            { label: 'Direct Costs', value: formatBdt(job.profit.directCostsBdt) },
                            { label: 'Net Profit', value: formatBdt(job.profit.netProfitBdt) },
                          ]} />
                          <button
                            type="button"
                            onClick={() => openHistoryModal(job)}
                            title="Workflow History"
                            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          {can('jobs:edit') && (
                            <button
                              type="button"
                              onClick={() => openEditModal(job)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>{t(lang, 'edit')}</span>
                            </button>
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

      {/* Create / Edit Job Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {editingId ? `Edit Job — ${form.jobNumber}` : 'Create Import / Export C&F Job'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Job Number *
                  </label>
                  <input
                    required
                    value={form.jobNumber}
                    onChange={(e) => setForm({ ...form, jobNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Job Type *
                  </label>
                  <select
                    value={form.jobType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        jobType: e.target.value as 'Import' | 'Export',
                        workflowStep: 1,
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Import">Import (10-Step Workflow)</option>
                    <option value="Export">Export (9-Step Workflow)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Client *
                  </label>
                  <select
                    required
                    value={form.clientId}
                    onChange={(e) => setForm({ ...form, clientId: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value={0} disabled>Select Client</option>
                    {clientOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.clientCode} — {c.companyName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Port / Terminal
                  </label>
                  <select
                    value={form.portName}
                    onChange={(e) => setForm({ ...form, portName: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {BANGLADESH_PORTS.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Customs House
                  </label>
                  <select
                    value={form.customsHouse}
                    onChange={(e) => setForm({ ...form, customsHouse: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {CUSTOMS_HOUSES.map((ch) => (
                      <option key={ch} value={ch}>{ch}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Workflow Step ({formWorkflowSteps.length} Steps)
                  </label>
                  <select
                    value={form.workflowStep}
                    onChange={(e) => setForm({ ...form, workflowStep: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {formWorkflowSteps.map((s) => (
                      <option key={s.step} value={s.step}>
                        {s.step}. {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">LC / Contract No.</label>
                  <input
                    value={form.lcNumber}
                    onChange={(e) => setForm({ ...form, lcNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">B/L or AWB No.</label>
                  <input
                    value={form.blNumber}
                    onChange={(e) => setForm({ ...form, blNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {form.jobType === 'Import' ? 'IGM / Manifest Ref' : 'EXP Form Ref'}
                  </label>
                  <input
                    value={form.jobType === 'Import' ? form.igmReference : form.expReference}
                    onChange={(e) =>
                      setForm(
                        form.jobType === 'Import'
                          ? { ...form, igmReference: e.target.value }
                          : { ...form, expReference: e.target.value }
                      )
                    }
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">B/E or S/B Ref</label>
                  <input
                    value={form.beNumber}
                    onChange={(e) => setForm({ ...form, beNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">{form.jobType} documents & release milestones</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {form.jobType === 'Import' ? <>
                    <label className="text-xs font-medium">Commercial Invoice No.<input value={form.commercialInvoiceNo} onChange={e=>setForm({...form,commercialInvoiceNo:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>
                    <label className="text-xs font-medium">Invoice Date<input type="date" value={form.commercialInvoiceDate} onChange={e=>setForm({...form,commercialInvoiceDate:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>
                    <label className="text-xs font-medium">Packing List No.<input value={form.packingListNo} onChange={e=>setForm({...form,packingListNo:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>
                    <label className="text-xs font-medium">LC / TT Payment Terms<input value={form.lcPaymentTerms} onChange={e=>setForm({...form,lcPaymentTerms:e.target.value})} placeholder="e.g. Sight LC, 90 days, TT" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>
                    <label className="text-xs font-medium">Payment Instrument<select value={form.paymentMethod} onChange={e=>setForm({...form,paymentMethod:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="">Select instrument</option>{['LC','TT','Cash Against Documents','Documentary Collection','Other'].map(x=><option key={x}>{x}</option>)}</select></label>
                    <label className="text-xs font-medium">Delivery Order No.<input value={form.deliveryOrderNo} onChange={e=>setForm({...form,deliveryOrderNo:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>
                    <label className="text-xs font-medium">Final Delivery Date<input type="date" value={form.finalDeliveryDate} onChange={e=>setForm({...form,finalDeliveryDate:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>
                  </> : <>
                    <label className="text-xs font-medium">Export Commercial Invoice No.<input value={form.commercialInvoiceNo} onChange={e=>setForm({...form,commercialInvoiceNo:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>
                    <label className="text-xs font-medium">Packing List No.<input value={form.packingListNo} onChange={e=>setForm({...form,packingListNo:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>
                    <label className="text-xs font-medium">Shipping Bill / Bill of Export No.<input value={form.shippingBillNo} onChange={e=>setForm({...form,shippingBillNo:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>
                    <label className="text-xs font-medium">Let Export Order (LEO) No.<input value={form.leoNumber} onChange={e=>setForm({...form,leoNumber:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>
                    <label className="text-xs font-medium">Examination Status<select value={form.examinationStatus} onChange={e=>setForm({...form,examinationStatus:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">{['Pending','Scheduled','Under Examination','Passed','Query Raised','Released'].map(x=><option key={x}>{x}</option>)}</select></label>
                  </>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Vessel / Flight</label>
                  <input
                    value={form.vesselName}
                    onChange={(e) => setForm({ ...form, vesselName: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Container Number</label>
                  <input
                    value={form.containerNumber}
                    onChange={(e) => setForm({ ...form, containerNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">HS Code</label>
                  <input
                    value={form.hsCode}
                    onChange={(e) => setForm({ ...form, hsCode: e.target.value })}
                    placeholder="e.g. 7204.49.00"
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Goods Description</label>
                  <input
                    value={form.goodsDescription}
                    onChange={(e) => setForm({ ...form, goodsDescription: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">ETA Date</label>
                  <input
                    type="date"
                    value={form.etaDate}
                    onChange={(e) => setForm({ ...form, etaDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              {/* Financial Separation Section */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-3">
                  Job Costing & Disbursement Separation (BDT)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Recognized Service Revenue (৳)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.serviceRevenueBdt}
                      onChange={(e) => setForm({ ...form, serviceRevenueBdt: e.target.value })}
                      className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Company Direct Job Costs (৳)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.directCostsBdt}
                      onChange={(e) => setForm({ ...form, directCostsBdt: e.target.value })}
                      className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Recoverable Duty/Port Exp. (৳)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.recoverableExpensesBdt}
                      onChange={(e) => setForm({ ...form, recoverableExpensesBdt: e.target.value })}
                      className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>
                <div className="mt-3 px-4 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-400">
                    Computed Job Profit (Service Revenue − Direct Costs):
                  </span>
                  <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                    {formatBdt(livePreviewProfit.netProfitBdt)} ({livePreviewProfit.profitMarginPct}% margin)
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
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

      {/* Workflow History Modal */}
      {historyJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Workflow Audit Trail — {historyJob.jobNumber}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {historyJob.jobType} · {historyJob.clientName}
                </p>
              </div>
              <button type="button" onClick={() => setHistoryJob(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 max-h-[60vh] overflow-y-auto space-y-3">
              {historyLoading ? (
                <div className="text-center text-xs text-slate-500 py-6">{t(lang, 'loading')}</div>
              ) : historyRows.length === 0 ? (
                <div className="text-center text-xs text-slate-500 py-6">
                  Current stage: Step {historyJob.workflowStep} — {historyJob.status}
                </div>
              ) : (
                historyRows.map((h) => (
                  <div
                    key={h.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        Step {h.stepNumber} · {h.statusLabel}
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-500">
                        {formatDateDhaka(h.createdAt)}
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-400 mt-1">{h.remarks}</div>
                    <div className="text-[11px] text-slate-500 mt-1">By {h.changedByEmail || 'System'}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
