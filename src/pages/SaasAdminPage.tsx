import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Plus, Save, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { formatBdt, formatDateDhaka, t } from '../lib/i18n';
import { NavPage } from '../components/Layout';

interface SaasOverview {
  totalCompanies: number;
  activeCompanies: number;
  trialCompanies: number;
  suspendedCompanies: number;
  expiredSubscriptions: number;
  totalUsers: number;
  totalJobs: number;
  mrrBdt: number;
}

interface TenantRow {
  id: number;
  companyCode: string;
  name: string;
  tradeName: string;
  email: string;
  phone: string;
  status: 'active' | 'trial' | 'suspended' | 'expired' | 'pending' | 'rejected';
  planId: number;
  planName: string;
  maxUsers: number;
  maxJobs: number;
  monthlyPriceBdt: string;
  subscriptionExpiresAt: string | null;
  userCount: number;
  jobCount: number;
  requestedByName?: string;
}

interface PlanRow {
  id: number;
  code: string;
  name: string;
  description: string;
  monthlyPriceBdt: string;
  annualPriceBdt: string;
  maxUsers: number;
  maxJobs: number;
  storageQuotaMb: number;
  documentUploadLimit: number;
  isActive: boolean;
}

export const SaasAdminPage: React.FC<{ onNavigate: (p: NavPage) => void }> = ({ onNavigate }) => {
  const { lang, notify, switchTenant, refreshSession } = useAuth();
  const [overview, setOverview] = useState<SaasOverview | null>(null);
  const [tenantsList, setTenantsList] = useState<TenantRow[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [tab, setTab] = useState<'tenants' | 'plans'>('tenants');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [tenantForm, setTenantForm] = useState({
    companyCode: '',
    name: '',
    tradeName: '',
    email: '',
    phone: '',
    planId: 0,
    status: 'trial' as 'active' | 'trial',
    durationDays: 30,
  });
  const [saving, setSaving] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<number | null>(null);

  const loadSaas = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, tn, pl] = await Promise.all([
        apiRequest<SaasOverview>('/saas/overview'),
        apiRequest<{ tenants: TenantRow[] }>('/saas/tenants'),
        apiRequest<{ plans: PlanRow[] }>('/saas/plans'),
      ]);
      setOverview(ov);
      setTenantsList(tn.tenants);
      setPlans(pl.plans);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to load SaaS control plane.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadSaas();
  }, [loadSaas]);

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/saas/tenants', { method: 'POST', body: tenantForm });
      notify('success', `Provisioned C&F company ${tenantForm.name}`);
      setCreateOpen(false);
      await loadSaas();
      await refreshSession();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to create company.');
    } finally {
      setSaving(false);
    }
  };

  const handleTenantStatus = async (id: number, status: TenantRow['status']) => {
    try {
      await apiRequest(`/saas/tenants/${id}`, { method: 'PATCH', body: { status } });
      notify('success', `Company status updated to ${status}`);
      await loadSaas();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to update status.');
    }
  };

  const handleOpenWorkspace = async (tenantId: number) => {
    await switchTenant(tenantId);
    onNavigate('dashboard');
  };

  const handleUpdatePlan = async (plan: PlanRow) => {
    setEditingPlanId(plan.id);
    try {
      await apiRequest(`/saas/plans/${plan.id}`, {
        method: 'PATCH',
        body: {
          monthlyPriceBdt: Number(plan.monthlyPriceBdt),
          annualPriceBdt: Number(plan.annualPriceBdt),
          maxUsers: Number(plan.maxUsers),
          maxJobs: Number(plan.maxJobs),
          storageQuotaMb: Number(plan.storageQuotaMb),
          documentUploadLimit: Number(plan.documentUploadLimit),
        },
      });
      notify('success', `Saved ${plan.name} plan configuration.`);
      await loadSaas();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to update plan.');
    } finally {
      setEditingPlanId(null);
    }
  };

  const updateLocalPlanField = (id: number, field: keyof PlanRow, value: string | number) => {
    setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            ANZ Hi-Tech Solutions — SaaS Administration
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Super Admin multi-tenant control plane, subscription billing metrics, and dynamic plan quotas
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-xs font-medium">
            <button
              type="button"
              onClick={() => setTab('tenants')}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap ${
                tab === 'tenants'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Companies ({tenantsList.length}){tenantsList.some((tenant) => tenant.status === 'pending') ? ` · ${tenantsList.filter((tenant) => tenant.status === 'pending').length} pending` : ''}
            </button>
            <button
              type="button"
              onClick={() => setTab('plans')}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap ${
                tab === 'plans'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Subscription Plans ({plans.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setTenantForm({
                companyCode: `CNF-${100 + tenantsList.length + 1}`,
                name: '',
                tradeName: '',
                email: '',
                phone: '',
                planId: plans[1]?.id || plans[0]?.id || 0,
                status: 'trial',
                durationDays: 30,
              });
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t(lang, 'addCompany')}</span>
          </button>
        </div>
      </div>

      {/* SaaS KPI Row */}
      {overview && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Registered C&F Companies
            </p>
            <p className="mt-2 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
              {overview.totalCompanies}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Active {overview.activeCompanies} · Trial {overview.trialCompanies} · Suspended {overview.suspendedCompanies}
            </p>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Monthly Recurring Revenue
            </p>
            <p className="mt-2 text-2xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400">
              {formatBdt(overview.mrrBdt)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Active paid subscriptions · BDT
            </p>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Platform Users</p>
            <p className="mt-2 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
              {overview.totalUsers}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Across all isolated workspaces
            </p>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Managed Jobs
            </p>
            <p className="mt-2 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
              {overview.totalJobs}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Expired subscriptions: {overview.expiredSubscriptions}
            </p>
          </div>
        </div>
      )}

      {tab === 'tenants' ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                  <th className="py-3 px-4">Company & Code</th>
                  <th className="py-3 px-4">Plan & Rate</th>
                  <th className="py-3 px-4">Usage Quotas</th>
                  <th className="py-3 px-4">Subscription Expiry</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      {t(lang, 'loading')}
                    </td>
                  </tr>
                ) : (
                  tenantsList.map((tn) => (
                    <tr key={tn.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{tn.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-mono-num">{tn.companyCode}</span> · {tn.email}
                        </div>
                        {tn.status === 'pending' && tn.requestedByName && <div className="mt-1 text-xs text-amber-700 dark:text-amber-300">Requested by {tn.requestedByName}</div>}
                        {tn.status === 'pending' && tn.phone && <div className="text-xs text-slate-500 dark:text-slate-400">Phone: {tn.phone}</div>}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {tn.planName}
                        </div>
                        <div className="font-mono-num text-slate-500 mt-0.5">
                          {formatBdt(tn.monthlyPriceBdt)}/mo
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono-num text-slate-600 dark:text-slate-300">
                        <div>Users: {tn.userCount} / {tn.maxUsers}</div>
                        <div className="mt-0.5">Jobs: {tn.jobCount} / {tn.maxJobs}</div>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono-num text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatDateDhaka(tn.subscriptionExpiresAt)}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={tn.status}
                          onChange={(e) =>
                            handleTenantStatus(
                              tn.id,
                              e.target.value as TenantRow['status']
                            )
                          }
                          aria-label={`Status for ${tn.name}`}
                          className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="active">Active</option>
                          <option value="trial">Trial</option>
                          <option value="suspended">Suspended</option>
                          <option value="expired">Expired</option>
                          <option value="pending">Pending approval</option>
                          <option value="rejected">Rejected</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {tn.status === 'pending' && <div className="mb-2 flex justify-end gap-2">
                          <button type="button" onClick={() => handleTenantStatus(tn.id, 'trial')} className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800">Approve · 30-day trial</button>
                          <button type="button" onClick={() => handleTenantStatus(tn.id, 'rejected')} className="rounded-md border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/30">Reject</button>
                        </div>}
                        <button
                          type="button"
                          onClick={() => handleOpenWorkspace(tn.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                        >
                          <span>Open Workspace</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">{plan.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {plan.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleUpdatePlan(plan)}
                  disabled={editingPlanId === plan.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60 whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{editingPlanId === plan.id ? 'Saving...' : 'Save Limits'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-500 mb-1">Monthly Price (৳)</label>
                  <input
                    type="number"
                    value={plan.monthlyPriceBdt}
                    onChange={(e) => updateLocalPlanField(plan.id, 'monthlyPriceBdt', e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Annual Price (৳)</label>
                  <input
                    type="number"
                    value={plan.annualPriceBdt}
                    onChange={(e) => updateLocalPlanField(plan.id, 'annualPriceBdt', e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Max Users</label>
                  <input
                    type="number"
                    value={plan.maxUsers}
                    onChange={(e) => updateLocalPlanField(plan.id, 'maxUsers', Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Max Jobs</label>
                  <input
                    type="number"
                    value={plan.maxJobs}
                    onChange={(e) => updateLocalPlanField(plan.id, 'maxJobs', Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Storage Quota (MB)</label>
                  <input
                    type="number"
                    value={plan.storageQuotaMb}
                    onChange={(e) =>
                      updateLocalPlanField(plan.id, 'storageQuotaMb', Number(e.target.value))
                    }
                    className="w-full px-2.5 py-1.5 font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Doc Upload Limit</label>
                  <input
                    type="number"
                    value={plan.documentUploadLimit}
                    onChange={(e) =>
                      updateLocalPlanField(plan.id, 'documentUploadLimit', Number(e.target.value))
                    }
                    className="w-full px-2.5 py-1.5 font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Provision New Company Tenant Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Provision New C&F Company Tenant
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTenant} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Company Code *
                  </label>
                  <input
                    required
                    value={tenantForm.companyCode}
                    onChange={(e) => setTenantForm({ ...tenantForm, companyCode: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Company Legal Name *
                  </label>
                  <input
                    required
                    value={tenantForm.name}
                    onChange={(e) => setTenantForm({ ...tenantForm, name: e.target.value })}
                    placeholder="Port City Clearing Agency Ltd."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Official Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={tenantForm.email}
                    onChange={(e) => setTenantForm({ ...tenantForm, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Phone
                  </label>
                  <input
                    value={tenantForm.phone}
                    onChange={(e) => setTenantForm({ ...tenantForm, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Subscription Plan
                  </label>
                  <select
                    value={tenantForm.planId}
                    onChange={(e) => setTenantForm({ ...tenantForm, planId: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Initial Status
                  </label>
                  <select
                    value={tenantForm.status}
                    onChange={(e) =>
                      setTenantForm({ ...tenantForm, status: e.target.value as 'active' | 'trial' })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="trial">Trial</option>
                    <option value="active">Active</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Duration (Days)
                  </label>
                  <input
                    type="number"
                    min="7"
                    max="730"
                    value={tenantForm.durationDays}
                    onChange={(e) =>
                      setTenantForm({ ...tenantForm, durationDays: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60"
                >
                  {saving ? 'Provisioning...' : 'Create Company'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
