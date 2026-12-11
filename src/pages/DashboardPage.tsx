import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CalendarClock, RefreshCw, Wallet } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { formatBdt, formatDateDhaka, t } from '../lib/i18n';
import { NavPage } from '../components/Layout';

interface DashboardData {
  kpis: {
    totalJobs: number;
    importJobs: number;
    exportJobs: number;
    activeJobs: number;
    pendingClearance: number;
    releasedOrDelivered: number;
    activeClients: number;
    totalUsers: number;
    totalServiceRevenueBdt: number;
    totalDirectCostsBdt: number;
    netProfitBdt: number;
    totalRecoverableBdt: number;
    totalReceivablesBdt: number;
    totalAdvancesBdt: number;
  };
  statusDistribution: { status: string; count: number }[];
  portDistribution: { port: string; count: number }[];
  jobFinancialChart: { jobNumber: string; revenue: number; directCost: number; netProfit: number }[];
  recentJobs: {
    id: number;
    jobNumber: string;
    jobType: string;
    clientName: string;
    portName: string;
    status: string;
    serviceRevenueBdt: string;
    etaDate: string;
  }[];
  upcomingDeadlines: { jobNumber: string; jobType: string; clientName: string; status: string; etaDate: string }[];
  topOutstandingClients: { id: number; companyName: string; outstandingBalanceBdt: number; advanceBalanceBdt: number }[];
}

export const DashboardPage: React.FC<{ onNavigate: (p: NavPage) => void; activeFeature?: string }> = ({ onNavigate, activeFeature }) => {
  const { session, lang, notify, can } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<DashboardData>('/dashboard');
      setData(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to load dashboard.';
      setError(msg);
      notify('error', msg);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard, session?.tenant.id]);

  useEffect(() => {
    if (activeFeature === 'Upcoming Deadlines' && data) document.getElementById('dashboard-deadlines')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [activeFeature, data]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
        <div className="h-80 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300 flex items-center justify-between">
        <span>{error || 'Failed to load dashboard data.'}</span>
        <button
          type="button"
          onClick={fetchDashboard}
          className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const { kpis } = data;

  return (
    <div className="space-y-6">
      {session?.tenant.planCode === 'demo' && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100">
          {lang === 'bn'
            ? 'ডেমো ওয়ার্কস্পেস: এখানে শুধু নমুনা তথ্য দেখা যাবে; কোনো পরিবর্তন সংরক্ষণ করা হবে না।'
            : 'Demo workspace: sample data only. Changes cannot be saved.'}
        </div>
      )}
      {/* Header Row */}
      {activeFeature && <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100">Dashboard view · <span className="font-semibold">{activeFeature}</span></div>}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {session?.tenant.name}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {session?.tenant.companyCode} · {session?.tenant.planName} Plan · Quota: {kpis.totalJobs}/{session?.tenant.maxJobs} jobs · {kpis.totalUsers}/{session?.tenant.maxUsers} users
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchDashboard}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          {can('jobs:create') && (
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
            >
              <span>{t(lang, 'addJob')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Primary KPI Grid (4 columns) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t(lang, 'totalJobs')}</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white font-mono-num">
            {kpis.totalJobs}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Import {kpis.importJobs} · Export {kpis.exportJobs} · Clearance {kpis.pendingClearance}
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t(lang, 'serviceRevenue')}</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white font-mono-num">
            {formatBdt(kpis.totalServiceRevenueBdt)}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Direct Costs {formatBdt(kpis.totalDirectCostsBdt)}
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t(lang, 'netJobProfit')}</p>
          <p className="mt-2 text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono-num">
            {formatBdt(kpis.netProfitBdt)}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Excludes recoverable duty ({formatBdt(kpis.totalRecoverableBdt)})
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t(lang, 'totalReceivables')}</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white font-mono-num">
            {formatBdt(kpis.totalReceivablesBdt)}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {kpis.activeClients} active clients · Advances {formatBdt(kpis.totalAdvancesBdt)}
          </p>
        </div>
      </div>

      {/* Analytics + Status Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Job-Wise Revenue vs Direct Costs & Net Profit (BDT)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Recoverable Customs duty & port disbursements are isolated from company revenue
              </p>
            </div>
          </div>
          {data.jobFinancialChart.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
              No job financial data recorded yet.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.jobFinancialChart} margin={{ top: 8, right: 12, left: 8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="jobNumber" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(value) => formatBdt(Number(value))}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="revenue" name="Service Revenue" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="directCost" name="Direct Cost" fill="#D97706" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="netProfit" name="Net Job Profit" fill="#16A34A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Clearance Status Breakdown */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Clearance & Port Pipeline
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live breakdown by Customs & Port milestone
            </p>
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {data.statusDistribution.length === 0 ? (
                <p className="py-6 text-xs text-slate-500">No active jobs yet.</p>
              ) : (
                data.statusDistribution.map((s) => (
                  <div key={s.status} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="text-slate-700 dark:text-slate-300">{s.status}</span>
                    <span className="font-semibold text-slate-900 dark:text-white font-mono-num">
                      {s.count}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Port Distribution
            </h3>
            <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
              {data.portDistribution.map((p) => (
                <div key={p.port} className="flex items-center justify-between">
                  <span className="truncate pr-2">{p.port}</span>
                  <span className="font-mono-num font-medium text-slate-900 dark:text-slate-200">
                    {p.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <section id="dashboard-deadlines" className="scroll-mt-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2"><CalendarClock className="h-4 w-4 text-amber-600"/><div><h2 className="text-sm font-semibold">Upcoming shipment deadlines</h2><p className="text-xs text-slate-500 mt-0.5">ETA today through the next 14 days</p></div></div>
            <button type="button" onClick={() => onNavigate('jobs')} className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline">All shipments</button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.upcomingDeadlines.length ? data.upcomingDeadlines.map((item) => <div key={`${item.jobNumber}-${item.etaDate}`} className="px-5 py-3 flex items-center justify-between gap-3"><div className="min-w-0"><p className="font-mono-num text-sm font-semibold truncate">{item.jobNumber}<span className="ml-2 font-sans text-xs font-normal text-slate-500">{item.jobType}</span></p><p className="text-xs text-slate-500 truncate mt-0.5">{item.clientName} · {item.status}</p></div><div className="shrink-0 text-right"><p className="text-sm font-semibold">{formatDateDhaka(item.etaDate)}</p><p className="text-[11px] text-slate-500">ETA</p></div></div>) : <p className="px-5 py-8 text-center text-sm text-slate-500">No shipment ETAs due within the next 14 days.</p>}
          </div>
        </section>

        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2"><Wallet className="h-4 w-4 text-blue-600"/><div><h2 className="text-sm font-semibold">Largest client outstanding balances</h2><p className="text-xs text-slate-500 mt-0.5">Ranked by current receivable balance</p></div></div>
            <button type="button" onClick={() => onNavigate('clients')} className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline">Client register</button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.topOutstandingClients.length ? data.topOutstandingClients.map((client) => <div key={client.id} className="px-5 py-3 flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-sm font-medium truncate">{client.companyName}</p><p className="text-xs text-slate-500 mt-0.5">Advance balance {formatBdt(client.advanceBalanceBdt)}</p></div><p className="shrink-0 text-sm font-semibold text-amber-700 dark:text-amber-400">{formatBdt(client.outstandingBalanceBdt)}</p></div>) : <p className="px-5 py-8 text-center text-sm text-slate-500">No client receivables are outstanding.</p>}
          </div>
        </section>
      </div>

      {/* Recent Consignments Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recent C&F Consignments
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('jobs')}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            View all jobs
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                <th className="py-3 px-5">Job Number</th>
                <th className="py-3 px-4">Type · Port</th>
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">ETA</th>
                <th className="py-3 px-5 text-right">Service Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {data.recentJobs.map((job) => (
                <tr
                  key={job.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td className="py-3 px-5 font-mono-num font-medium text-slate-900 dark:text-white whitespace-nowrap">
                    {job.jobNumber}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {job.jobType} · {job.portName}
                  </td>
                  <td className="py-3 px-4 text-slate-800 dark:text-slate-200">{job.clientName}</td>
                  <td className="py-3 px-4 text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap">
                    {job.status}
                  </td>
                  <td className="py-3 px-4 text-xs font-mono-num text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {job.etaDate || '—'}
                  </td>
                  <td className="py-3 px-5 text-right font-mono-num font-medium text-slate-900 dark:text-white whitespace-nowrap">
                    {formatBdt(job.serviceRevenueBdt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
