import React, { useState } from 'react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { AuthScreen, ToastStack } from './components';
import { ErpLayout, NavPage } from './layouts/ErpLayout';
import {
  AuditLogsPage,
  ClientsPage,
  CompanySettingsPage,
  DashboardPage,
  JobsPage,
  ReportsPage,
  SaasAdminPage,
  UsersRolesPage,
} from './pages';
import { CustomsPage } from './modules/m07-customs/CustomsPage';
import { PortShippingPage } from './modules/m08-port-shipping/PortShippingPage';
import { TransportPage } from './modules/m10-transport/TransportPage';
import { BillingPage } from './modules/m13-billing/BillingPage';
import { AccountingPage } from './modules/m14-accounting/AccountingPage';
import { AccountLedgerPage } from './modules/m14-accounting/AccountLedgerPage';
import { BillProcessingPage } from './modules/m15-bill-processing/BillProcessingPage';
import { FeatureWorkspacePage } from './modules/FeatureWorkspacePage';
import { CostManagementPage } from './modules/m16-cost-management/CostManagementPage';
import { VendorsPage } from './modules/m17-vendors/VendorsPage';
import { HrManagementPage } from './modules/m18-hr/HrManagementPage';
import { TaskManagementPage } from './modules/m19-tasks/TaskManagementPage';
import { AlertsPage } from './modules/m20-alerts/AlertsPage';
import { SystemSettingsPage } from './modules/m21-settings/SystemSettingsPage';
import { DocumentArchivePage } from './modules/m22-documents/DocumentArchivePage';

const ErpWorkspace: React.FC = () => {
  const { session, loading } = useAuth();
  const adminPortal = window.location.pathname.replace(/\/$/, '') === '/admin';
  const [activePage, setActivePage] = useState<NavPage>(() => adminPortal ? 'saas' : 'dashboard');
  const [activeFeature, setActiveFeature] = useState('');
  const [activeFeatureGroup, setActiveFeatureGroup] = useState('');
  const [featureModulePage, setFeatureModulePage] = useState<NavPage | undefined>();

  if (loading && !session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-600 dark:text-slate-400">
        Loading ANZ C&F ERP workspace...
      </div>
    );
  }

  if (!session || (adminPortal && !session.user.isSuperAdmin)) {
    return <AuthScreen />;
  }

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage onNavigate={setActivePage} activeFeature={activeFeature} />;
      case 'reports':
        return <ReportsPage initialReport={activeFeature === 'Daily / Monthly Income & Expense' ? 'Income & Expense Report' : activeFeature === 'Client Outstanding' ? 'Client Due Report' : activeFeature} />;
      case 'jobs':
        return <JobsPage initialTypeFilter={activeFeatureGroup === 'export' ? 'Export' : activeFeatureGroup === 'import' ? 'Import' : activeFeature.toLowerCase().includes('export') ? 'Export' : activeFeature.toLowerCase().includes('import') || ['Bill of Lading (B/L)', 'Commercial Invoice', 'Proforma Invoice', 'LC / TT Information', 'Import General Manifest (IGM) Information', 'Delivery Order (DO)', 'Final Delivery'].includes(activeFeature) ? 'Import' : 'all'} initialFeature={activeFeature} />;
      case 'clients':
        return <ClientsPage initialFeature={activeFeature} />;
      case 'customs':
        return <CustomsPage initialFeature={activeFeature} />;
      case 'port':
        return <PortShippingPage initialFeature={activeFeature} />;
      case 'transport':
        return <TransportPage initialFeature={activeFeature} />;
      case 'billing':
        return <BillingPage initialDueOnly={activeFeature === 'Due Invoice List'} initialFeature={activeFeature} />;
      case 'billProcessing':
        return <BillProcessingPage initialFeature={activeFeature} />;
      case 'costs':
        return <CostManagementPage onNavigate={setActivePage} initialFeature={activeFeature} />;
      case 'vendors':
        return <VendorsPage initialFeature={activeFeature} />;
      case 'hr':
        return <HrManagementPage feature={activeFeature} />;
      case 'tasks':
        return <TaskManagementPage feature={activeFeature} />;
      case 'alerts':
        return <AlertsPage feature={activeFeature} onOpenModule={(feature, page) => { setActiveFeature(feature); setActiveFeatureGroup(''); setFeatureModulePage(undefined); setActivePage(page); }} />;
      case 'settings':
        return <SystemSettingsPage feature={activeFeature} />;
      case 'documentArchive':
        return <DocumentArchivePage initialFeature={activeFeature} />;
      case 'ledger':
        return <AccountLedgerPage />;
      case 'accounting':
        return <AccountingPage initialFeature={activeFeature} initialVoucherType={activeFeature === 'Payment Voucher' ? 'Payment' : activeFeature === 'Receipt Voucher' || activeFeature === 'Advance Payment' ? 'Receipt' : activeFeature === 'Journal Voucher' ? 'Journal' : undefined} />;
      case 'company':
        return <CompanySettingsPage initialSection={activeFeature} />;
      case 'users':
        return <UsersRolesPage initialTab={activeFeature === 'Login History' ? 'loginHistory' : activeFeature === 'Role Management' || activeFeature === 'Permission Settings' ? 'roles' : 'users'} selectedFeature={activeFeature} />;
      case 'audit':
        return <AuditLogsPage />;
      case 'saas':
        return session.user.isSuperAdmin ? (
          <SaasAdminPage onNavigate={setActivePage} />
        ) : (
          <DashboardPage onNavigate={setActivePage} />
        );
      case 'feature':
        return <FeatureWorkspacePage feature={activeFeature} legacyPage={featureModulePage} onOpenModule={() => featureModulePage && setActivePage(featureModulePage)} />;
      default:
        return <DashboardPage onNavigate={setActivePage} />;
    }
  };

  return (
    <ErpLayout activePage={activePage} onNavigate={setActivePage} activeFeature={activeFeature} onFeatureNavigate={(feature, page, groupId) => { setActiveFeature(feature); setActiveFeatureGroup(groupId || ''); setFeatureModulePage(page); setActivePage(page || 'feature'); }}>
      {renderPage()}
    </ErpLayout>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <ErpWorkspace />
      <ToastStack />
    </AuthProvider>
  );
}
