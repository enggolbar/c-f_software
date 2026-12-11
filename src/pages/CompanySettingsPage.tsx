import React, { useCallback, useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { t } from '../lib/i18n';

interface CompanyProfile {
  registeredName: string;
  tradeName: string;
  logoUrl: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  website: string;
  tradeLicenseNo: string;
  binNumber: string;
  tinNumber: string;
  cnfLicenseNo: string;
  customsRegRef: string;
  authorizedPerson: string;
  bankName: string;
  bankBranch: string;
  bankAccountNo: string;
  bankRoutingNo: string;
  financialYearStart: string;
  invoicePrefix: string;
  jobPrefixImport: string;
  jobPrefixExport: string;
  defaultCurrency: 'BDT' | 'USD' | 'EUR' | 'GBP';
}

export const CompanySettingsPage: React.FC<{ initialSection?: string }> = ({ initialSection }) => {
  const { session, lang, can, notify, refreshSession } = useAuth();
  const [form, setForm] = useState<CompanyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadCompany = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ company: CompanyProfile }>('/company');
      setForm(res.company);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to load company settings.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadCompany();
  }, [loadCompany, session?.tenant.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ company: CompanyProfile }>('/company', {
        method: 'PUT',
        body: form,
      });
      setForm(res.company);
      await refreshSession();
      notify('success', 'Company profile and document settings saved.');
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Failed to save company profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !form) {
    return (
      <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
        {t(lang, 'loading')}
      </div>
    );
  }

  const readOnly = !can('company:edit');

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t(lang, 'navCompany')}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {initialSection || 'Company profile'} · Legal licenses, branding, office details and business defaults for {session?.tenant.companyCode}
          </p>
        </div>
        {!readOnly && (
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : t(lang, 'saveChanges')}</span>
          </button>
        )}
      </div>

      {/* Section 1: Legal Identity */}
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          01. Company Identity & Contact Information
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Registered Legal Name *
            </label>
            <input
              required
              disabled={readOnly}
              value={form.registeredName}
              onChange={(e) => setForm({ ...form, registeredName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Trade Name
            </label>
            <input
              disabled={readOnly}
              value={form.tradeName}
              onChange={(e) => setForm({ ...form, tradeName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Company logo URL</label>
            <input type="url" disabled={readOnly} placeholder="https://example.com/company-logo.png" value={form.logoUrl} onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60" />
            {form.logoUrl && <img src={form.logoUrl} alt="Company logo preview" className="mt-2 h-12 max-w-48 rounded border border-slate-200 bg-white object-contain p-1 dark:border-slate-700" />}
            <p className="mt-1 text-[11px] text-slate-500">Use a secure, publicly reachable image URL. File uploads are not configured.</p>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Office Address
            </label>
            <input
              disabled={readOnly}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Phone
            </label>
            <input
              disabled={readOnly}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Official Email
            </label>
            <input
              type="email"
              disabled={readOnly}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
        </div>
      </div>

      {/* Section 2: Bangladesh Statutory & Customs Licenses */}
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          02. Bangladesh C&F Licensing & Tax Registration
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Trade License Number
            </label>
            <input
              disabled={readOnly}
              value={form.tradeLicenseNo}
              onChange={(e) => setForm({ ...form, tradeLicenseNo: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              BIN (VAT Registration)
            </label>
            <input
              disabled={readOnly}
              value={form.binNumber}
              onChange={(e) => setForm({ ...form, binNumber: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              TIN Number
            </label>
            <input
              disabled={readOnly}
              value={form.tinNumber}
              onChange={(e) => setForm({ ...form, tinNumber: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              C&F License / AIN
            </label>
            <input
              disabled={readOnly}
              value={form.cnfLicenseNo}
              onChange={(e) => setForm({ ...form, cnfLicenseNo: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Customs Registration Ref
            </label>
            <input
              disabled={readOnly}
              value={form.customsRegRef}
              onChange={(e) => setForm({ ...form, customsRegRef: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Authorized Signatory
            </label>
            <input
              disabled={readOnly}
              value={form.authorizedPerson}
              onChange={(e) => setForm({ ...form, authorizedPerson: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
        </div>
      </div>

      {/* Section 3: Banking & Document Numbering */}
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          03. Banking & Document Numbering Settings
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Bank Name
            </label>
            <input
              disabled={readOnly}
              value={form.bankName}
              onChange={(e) => setForm({ ...form, bankName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Branch
            </label>
            <input
              disabled={readOnly}
              value={form.bankBranch}
              onChange={(e) => setForm({ ...form, bankBranch: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Account Number
            </label>
            <input
              disabled={readOnly}
              value={form.bankAccountNo}
              onChange={(e) => setForm({ ...form, bankAccountNo: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Routing Number
            </label>
            <input
              disabled={readOnly}
              value={form.bankRoutingNo}
              onChange={(e) => setForm({ ...form, bankRoutingNo: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Invoice Prefix
            </label>
            <input
              disabled={readOnly}
              value={form.invoicePrefix}
              onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Financial Year Start (MM-DD)</label>
            <input disabled={readOnly} required pattern="(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])" placeholder="07-01" value={form.financialYearStart} onChange={(e) => setForm({ ...form, financialYearStart: e.target.value })} className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60" />
            <p className="mt-1 text-[11px] text-slate-500">Used as the reporting period boundary; Bangladesh financial year commonly begins 07-01.</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Import Job Prefix
            </label>
            <input
              disabled={readOnly}
              value={form.jobPrefixImport}
              onChange={(e) => setForm({ ...form, jobPrefixImport: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Export Job Prefix
            </label>
            <input
              disabled={readOnly}
              value={form.jobPrefixExport}
              onChange={(e) => setForm({ ...form, jobPrefixExport: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Default Trade Currency
            </label>
            <select
              disabled={readOnly}
              value={form.defaultCurrency}
              onChange={(e) =>
                setForm({
                  ...form,
                  defaultCurrency: e.target.value as 'BDT' | 'USD' | 'EUR' | 'GBP',
                })
              }
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            >
              <option value="BDT">BDT (৳)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
        </div>
      </div>
    </form>
  );
};
