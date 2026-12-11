import React, { useState } from 'react';
import {
  Anchor,
  BarChart3,
  BookOpen,
  Building2,
  ClipboardList,
  Container,
  FileCheck2,
  Globe2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Printer,
  Receipt,
  Shield,
  Ship,
  Sun,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { t, TranslationKey } from '../services/i18n';
import { menuCatalog } from '../modules/MenuCatalog';

export type NavPage =
  | 'dashboard'
  | 'reports'
  | 'jobs'
  | 'clients'
  | 'customs'
  | 'port'
  | 'transport'
  | 'billing'
  | 'billProcessing'
  | 'ledger'
  | 'accounting'
  | 'company'
  | 'users'
  | 'audit'
  | 'saas'
  | 'feature'
  | 'costs'
  | 'vendors'
  | 'hr'
  | 'tasks'
  | 'alerts'
  | 'settings'
  | 'documentArchive';
// The 16 business areas are selected independently from the legacy page routes.

interface LayoutProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  activeFeature?: string;
  onFeatureNavigate?: (feature: string, page?: NavPage, groupId?: string) => void;
  children: React.ReactNode;
}

interface NavItem {
  id: NavPage;
  labelKey: TranslationKey;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
  superAdminOnly?: boolean;
}

const NAV_GROUPS: { groupLabel: string; groupLabelBn: string; items: NavItem[] }[] = [
  {
    groupLabel: 'Workspace',
    groupLabelBn: 'কর্মক্ষেত্র',
    items: [
      { id: 'dashboard', labelKey: 'navDashboard', icon: LayoutDashboard },
      { id: 'reports', labelKey: 'navReports', icon: BarChart3, permission: 'reports:view' },
    ],
  },
  {
    groupLabel: 'Operations',
    groupLabelBn: 'অপারেশন',
    items: [
      { id: 'clients', labelKey: 'navClients', icon: Users, permission: 'clients:view' },
      { id: 'jobs', labelKey: 'navJobs', icon: Ship, permission: 'jobs:view' },
    ],
  },
  {
    groupLabel: 'Clearance & Logistics',
    groupLabelBn: 'ক্লিয়ারেন্স ও লজিস্টিকস',
    items: [
      { id: 'customs', labelKey: 'navCustoms', icon: FileCheck2, permission: 'customs:view' },
      { id: 'port', labelKey: 'navPort', icon: Container, permission: 'jobs:view' },
      { id: 'transport', labelKey: 'navTransport', icon: Truck, permission: 'jobs:view' },
    ],
  },
  {
    groupLabel: 'Finance',
    groupLabelBn: 'অর্থ ও হিসাব',
    items: [
      { id: 'billing', labelKey: 'navBilling', icon: Receipt, permission: 'billing:view' },
      { id: 'billProcessing', labelKey: 'navBillProcessing', icon: FileCheck2, permission: 'billing:view' },
      { id: 'ledger', labelKey: 'navLedger', icon: BookOpen, permission: 'accounting:view' },
      { id: 'accounting', labelKey: 'navAccounting', icon: BookOpen, permission: 'accounting:view' },
    ],
  },
  {
    groupLabel: 'Administration',
    groupLabelBn: 'প্রশাসন',
    items: [
      { id: 'company', labelKey: 'navCompany', icon: Building2, permission: 'company:view' },
      { id: 'users', labelKey: 'navUsers', icon: Shield, permission: 'users:view' },
      { id: 'audit', labelKey: 'navAudit', icon: ClipboardList, permission: 'audit:view' },
      { id: 'saas', labelKey: 'navSaas', icon: Globe2, superAdminOnly: true },
    ],
  },
];

const OPTION_PAGES: Record<string, NavPage> = {
  'Import & Export Summary': 'reports',
  'Shipment Status': 'jobs',
  'Daily / Monthly Income & Expense': 'reports',
  'Client Outstanding': 'reports',
  'Pending Customs Activities': 'customs',
  'Recent Transactions': 'accounting',
  'Client Documents': 'documentArchive',
  'Client Ledger': 'clients',
  'Customs Document Archive': 'documentArchive',
  'Document Upload / Download': 'documentArchive',
  'Document Checklist': 'documentArchive',
  'Bill of Entry Register': 'customs',
  'Bill of Export Register': 'customs',
  'Bill of Entry (BE)': 'customs',
  'Customs Assessment': 'customs',
  'Duty & Tax Calculation / Records': 'customs',
  'Import Clearance Status': 'customs',
  'Export Customs Processing': 'customs',
  'Shipping Bill / Bill of Export': 'customs',
  'HS Code Database': 'settings',
  'Document Verification': 'documentArchive',
  'Document Print & PDF': 'documentArchive',
  'Document Expiry Alerts': 'alerts',
  'Shipment Tracking': 'jobs',
  'Container Tracking': 'port',
  'Vessel / Voyage Information': 'port',
  'Port Arrival & Departure': 'port',
  'Customs Examination': 'jobs',
  'Port Release Status': 'customs',
  'Shipping Line Status': 'port',
  'Container Demurrage / Detention': 'port',
  'Delivery Schedule': 'transport',
  'Shipment Timeline': 'jobs',
  'Examination Status': 'jobs',
  'Export Delivery Status': 'jobs',
  'Final Delivery': 'jobs',
  'Shipping & Vessel Information': 'port',
  'General Ledger': 'ledger',
  'Cash & Bank Management': 'accounting',
  'Advance Payment': 'billing',
  'Chart of Accounts': 'accounting',
  'Accounts Receivable': 'billing',
  'Accounts Payable': 'billProcessing',
  'Client Payment Collection': 'billing',
  'Money Receipt': 'billing',
  'Payment Voucher': 'accounting',
  'Receipt Voucher': 'accounting',
  'Journal Voucher': 'accounting',
  'Bank Reconciliation': 'accounting',
  'Profit & Loss': 'reports',
  'Balance Sheet': 'reports',
  'Due Invoice List': 'billing',
  'Invoice Payment Status': 'billing',
  'Expense Bill': 'billProcessing',
  'Vendor Payments': 'billProcessing',
  'Vendor Outstanding': 'billProcessing',
  'Vendor Profile': 'vendors',
  'Vendor Ledger': 'vendors',
  'Shipping Line': 'vendors',
  'Freight Forwarder': 'vendors',
  'Transport Company': 'vendors',
  'Port / C&F Service Provider': 'vendors',
  'Employee Information': 'hr',
  'Employee Attendance': 'hr',
  'Duty Assignment': 'hr',
  'Salary & Payroll': 'hr',
  'Employee Advances': 'hr',
  'Leave Management': 'hr',
  'Performance & Task Tracking': 'hr',
  'New Task': 'tasks',
  'Assign Employee': 'tasks',
  'Shipment-wise Task': 'tasks',
  'Task Deadline': 'tasks',
  'Pending Approval': 'tasks',
  'Internal Notes': 'tasks',
  'Activity History': 'tasks',
  'Pending Shipment Alerts': 'alerts',
  'Customs Clearance Alerts': 'alerts',
  'Payment Due Alerts': 'alerts',
  'Container Demurrage Alerts': 'alerts',
  'Task Deadline Alerts': 'alerts',
  'System Notifications': 'alerts',
  'Company Profile': 'company',
  'Company Logo & Branding': 'company',
  'Office Information': 'company',
  'Port & Customs House Setup': 'settings',
  'HS Code Settings': 'settings',
  'Financial Year': 'company',
  'Invoice Configuration': 'company',
  'Tax Configuration': 'settings',
  'Currency Settings': 'company',
  'Backup & Restore': 'settings',
  'Database Management': 'settings',
  'System Configuration': 'company',
  'User Management': 'users',
  'Role Management': 'users',
  'Permission Settings': 'users',
  'Branch Management': 'settings',
  'Employee Login': 'users',
  'Login History': 'users',
  'Audit Logs': 'audit',
  'Shipment-wise Cost Sheet': 'costs',
  'Cost & Profit Analysis': 'costs',
  'Duty Payment Tracking': 'costs',
  'Port Charges': 'costs',
  'Shipping Line Charges': 'costs',
  'Transport & Labour Charges': 'costs',
  'Other Expenses': 'costs',
  'Customs Duty Records': 'customs',
  'VAT / AIT / AT / RD / SD Records': 'costs',
  'C&F Service Charges': 'costs',
};

export const ErpLayout: React.FC<LayoutProps> = ({ activePage, onNavigate, activeFeature, onFeatureNavigate, children }) => {
  const {
    session,
    lang,
    setLang,
    darkMode,
    toggleDarkMode,
    logout,
    switchTenant,
    can,
  } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>('dashboard');

  if (!session) return null;

  const isVisible = (item: NavItem) => {
    if (item.superAdminOnly) return session.user.isSuperAdmin;
    if (item.permission) return can(item.permission);
    return true;
  };

  const allVisible = NAV_GROUPS.flatMap((g) => g.items).filter(isVisible);
  const activeNavMeta = allVisible.find((n) => n.id === activePage) || allVisible[0];
  const menuPermission: Record<string, string | undefined> = {
    dashboard: undefined, clients: 'clients:view', import: 'jobs:view', export: 'jobs:view',
    documents: 'customs:view', tracking: 'jobs:view', finance: 'accounting:view', costs: 'jobs:view',
    billing: 'billing:view', vendors: 'billing:view', hr: 'jobs:view', tasks: 'jobs:view',
    reports: 'reports:view', alerts: 'jobs:view', access: 'users:view', settings: 'company:view',
  };
  const canSeeGroup = (groupId: string) => !menuPermission[groupId] || can(menuPermission[groupId]!);

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#0F294A] text-slate-100">
      {/* Brand Wordmark */}
      <div className="px-5 h-16 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {typeof session.company?.logoUrl === 'string' && session.company.logoUrl ? (
            <img src={session.company.logoUrl} alt={`${session.tenant.name} logo`} className="h-8 max-w-12 rounded bg-white object-contain p-0.5" />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-blue-600/30 border border-blue-400/30 flex items-center justify-center shrink-0">
              <Anchor className="w-4 h-4 text-blue-200" />
            </div>
          )}
          <span className="text-base font-bold tracking-tight text-white truncate">
            {session.company?.tradeName ? String(session.company.tradeName) : t(lang, 'brand')}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close sidebar"
          className="lg:hidden text-slate-300 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Active Tenant Workspace / Super Admin Switcher */}
      <div className="px-4 py-3.5 border-b border-white/10">
        <label className="block text-[11px] font-medium text-blue-200/80 mb-1.5">
          {t(lang, 'switchTenant')}
        </label>
        {session.user.isSuperAdmin && session.availableTenants.length > 0 ? (
          <select
            value={session.tenant.id}
            onChange={(e) => switchTenant(Number(e.target.value))}
            aria-label="Select company workspace"
            className="w-full px-2.5 py-2 text-xs font-medium rounded-lg bg-white/10 border border-white/15 text-white focus:outline-none focus:ring-2 focus:ring-blue-400"
          >
            {session.availableTenants.map((tn) => (
              <option key={tn.id} value={tn.id} className="text-slate-900 bg-white">
                {tn.companyCode} — {tn.name}
              </option>
            ))}
          </select>
        ) : (
          <div className="text-sm font-semibold text-white truncate">
            {session.tenant.name}
          </div>
        )}
        <div className="mt-1.5 text-[11px] text-slate-300 flex items-center gap-1.5 truncate">
          <span className="font-mono-num">{session.tenant.companyCode}</span>
          <span aria-hidden="true">·</span>
          <span>{session.tenant.planName}</span>
          <span aria-hidden="true">·</span>
          <span className="capitalize">{session.tenant.status}</span>
        </div>
      </div>

      {/* C&F work areas */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        {menuCatalog.filter((group) => canSeeGroup(group.id)).map((group) => (
          <div key={group.id}>
            <button type="button" aria-expanded={expanded === group.id} onClick={() => setExpanded(expanded === group.id ? null : group.id)} className={`w-full rounded-lg px-3 py-2 text-left text-[13px] font-semibold transition-colors ${expanded === group.id ? 'bg-white/10 text-white' : 'text-slate-200 hover:bg-white/10'}`}>
              <span className="flex items-center justify-between gap-2"><span className="truncate">{group.title}</span><span className="text-[10px] text-blue-200/70">{String(group.options.length).padStart(2, '0')}</span></span>
            </button>
            {expanded === group.id && <div className="mb-2 ml-2 border-l border-white/15 py-1 pl-2">{group.options.map((option) => <button key={option} type="button" aria-current={activeFeature === option ? 'page' : undefined} onClick={() => { const targetPage = group.id === 'finance' && option === 'Client Ledger' ? 'ledger' : group.id === 'import' && option === 'Proforma Invoice' ? 'documentArchive' : OPTION_PAGES[option] || group.page as NavPage | undefined; onFeatureNavigate?.(option, targetPage, group.id); setMobileOpen(false); }} className={`w-full rounded-md px-2 py-1.5 text-left text-[11px] leading-snug transition-colors ${activeFeature === option ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-blue-600/60 hover:text-white'}`}>{option}</button>)}</div>}
          </div>
        ))}
        {session.user.isSuperAdmin && <button type="button" onClick={() => onNavigate('saas')} className="w-full rounded-lg px-3 py-2 text-left text-[13px] font-semibold text-slate-200 hover:bg-white/10">SaaS Admin</button>}
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-white/10 shrink-0">
        <div className="text-xs font-semibold text-white truncate">{session.user.fullName}</div>
        <div className="text-[11px] text-slate-300 truncate mt-0.5">
          {session.roles[0]?.name || (session.user.isSuperAdmin ? 'Super Admin' : 'User')}
        </div>
        <button
          type="button"
          onClick={logout}
          className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/15 text-slate-100 transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{t(lang, 'signOut')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="w-64 max-w-[85vw] h-full shadow-xl">{SidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline truncate">
                {session.tenant.name}
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 dark:text-white truncate">
              {activeFeature || (activePage === 'feature' ? 'Workspace' : t(lang, activeNavMeta.labelKey))}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              title={lang === 'bn' ? 'বর্তমান মেনু প্রিন্ট বা PDF হিসেবে সংরক্ষণ করুন' : 'Print or save this page as PDF'}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t(lang, 'printPdf')}</span>
            </button>
            <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('bn')}
                className={`px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                  lang === 'bn'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                বাংলা
              </button>
            </div>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {session.isTenantImpersonated && (
          <div className="px-4 sm:px-6 lg:px-8 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-4">
            <span>
              {t(lang, 'impersonating')}: <strong>{session.tenant.name}</strong> ({session.tenant.companyCode}) — All actions are strictly isolated and audited.
            </span>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          <div className="hidden print:block mb-5 border-b border-slate-300 pb-3 text-slate-900">
            <div className="text-lg font-bold">{session.tenant.name}</div>
                <div className="text-sm">{activeFeature || (activePage === 'feature' ? 'Workspace' : t(lang, activeNavMeta.labelKey))}</div>
            <div className="mt-1 text-xs">{new Date().toLocaleString('en-BD', { timeZone: 'Asia/Dhaka' })} · Asia/Dhaka</div>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
};
