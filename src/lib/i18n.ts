export type Language = 'en' | 'bn';

const dictionary = {
  en: {
    brand: 'ANZ C&F ERP',
    brandOwner: 'ANZ Hi-Tech Solutions',
    navDashboard: 'Dashboard',
    navReports: 'Reports',
    navJobs: 'Import / Export Register',
    navClients: 'Clients',
    navCustoms: 'Customs Clearance',
    navPort: 'Port & Shipping',
    navTransport: 'Transport & Delivery',
    navBilling: 'Client Billing',
    navAccounting: 'Journal Vouchers',
    navBillProcessing: 'Bill Processing',
    navLedger: 'Account Ledger',
    navCompany: 'Company Setup',
    navUsers: 'Users & Roles',
    navAudit: 'Audit Trail',
    navSaas: 'Platform Admin',
    signOut: 'Sign Out',
    darkMode: 'Dark',
    lightMode: 'Light',
    switchTenant: 'Company Workspace',
    impersonating: 'Viewing Company',
    // KPIs
    totalJobs: 'Total Jobs',
    activeJobs: 'Active Consignments',
    pendingClearance: 'Pending Clearance',
    serviceRevenue: 'Service Revenue',
    netJobProfit: 'Net Job Profit',
    recoverableDisbursements: 'Recoverable Disbursements',
    totalReceivables: 'Client Receivables',
    activeClients: 'Active Clients',
    // Actions
    addJob: 'New C&F Job',
    addClient: 'Add Client',
    addUser: 'Add User',
    addCompany: 'Register Company',
    exportCsv: 'Export CSV',
    printPdf: 'Print / PDF',
    saveChanges: 'Save Changes',
    cancel: 'Cancel',
    edit: 'Edit',
    delete: 'Archive',
    searchPlaceholder: 'Search records...',
    loading: 'Loading workspace data...',
    noRecords: 'No records found matching your filters.',
    // Auth
    signInTitle: 'Sign in to ANZ C&F ERP',
    signInSubtitle: 'Multi-Tenant Clearing & Forwarding ERP for Bangladesh',
    continueWithGoogle: 'Continue with Google',
    tryDemo: 'Explore demo workspace',
    demoReadOnlyNote: 'Sandbox demo: changes use sample data in this browser session only.',
    staffSignIn: 'Company Staff Sign-In',
    firstRunSetup: 'First-Run Admin Setup',
    emailLabel: 'Work Email',
    passwordLabel: 'Password',
    fullNameLabel: 'Full Name',
    signInBtn: 'Sign In',
    claimAdminBtn: 'Initialize Super Admin',
  },
  bn: {
    brand: 'এএনজেড সিএন্ডএফ ইআরপি',
    brandOwner: 'এএনজেড হাই-টেক সলিউশনস',
    navDashboard: 'ড্যাশবোর্ড',
    navReports: 'রিপোর্ট',
    navJobs: 'আমদানি / রপ্তানি জব রেজিস্টার',
    navClients: 'ক্লায়েন্ট',
    navCustoms: 'কাস্টমস ক্লিয়ারেন্স',
    navPort: 'বন্দর ও শিপিং',
    navTransport: 'পরিবহন ও ডেলিভারি',
    navBilling: 'ক্লায়েন্ট বিলিং',
    navAccounting: 'জার্নাল ভাউচার',
    navBillProcessing: 'বিল প্রসেসিং',
    navLedger: 'একাউন্ট লেজার',
    navCompany: 'কোম্পানি সেটআপ',
    navUsers: 'ইউজার ও রোল',
    navAudit: 'অডিট ট্রেইল',
    navSaas: 'প্ল্যাটফর্ম অ্যাডমিন',
    signOut: 'সাইন আউট',
    darkMode: 'ডার্ক',
    lightMode: 'লাইট',
    switchTenant: 'কোম্পানি ওয়ার্কস্পেস',
    impersonating: 'পরিদর্শনকৃত কোম্পানি',
    // KPIs
    totalJobs: 'মোট জব',
    activeJobs: 'সক্রিয় চালান',
    pendingClearance: 'কাস্টমস ক্লিয়ারেন্স বাকি',
    serviceRevenue: 'সার্ভিস আয়',
    netJobProfit: 'নিট জব মুনাফা',
    recoverableDisbursements: 'ফেরতযোগ্য সরকারি খরচ',
    totalReceivables: 'ক্লায়েন্ট বকেয়া',
    activeClients: 'সক্রিয় ক্লায়েন্ট',
    // Actions
    addJob: 'নতুন জব তৈরি',
    addClient: 'ক্লায়েন্ট যোগ করুন',
    addUser: 'ইউজার যোগ করুন',
    addCompany: 'নতুন কোম্পানি',
    exportCsv: 'সিএসভি ডাউনলোড',
    printPdf: 'প্রিন্ট / PDF',
    saveChanges: 'সংরক্ষণ করুন',
    cancel: 'বাতিল',
    edit: 'সম্পাদনা',
    delete: 'আর্কাইভ',
    searchPlaceholder: 'তথ্য খুঁজুন...',
    loading: 'তথ্য লোড হচ্ছে...',
    noRecords: 'কোনো তথ্য পাওয়া যায়নি।',
    // Auth
    signInTitle: 'এএনজেড সিএন্ডএফ ইআরপি সাইন ইন',
    signInSubtitle: 'বাংলাদেশের মাল্টি-টেন্যান্ট সিএন্ডএফ ম্যানেজমেন্ট সিস্টেম',
    continueWithGoogle: 'গুগল দিয়ে চালিয়ে যান',
    tryDemo: 'ডেমো ওয়ার্কস্পেস দেখুন',
    demoReadOnlyNote: 'স্যান্ডবক্স ডেমো: পরিবর্তন শুধু এই ব্রাউজার সেশনের নমুনা ডেটায় থাকবে।',
    staffSignIn: 'স্টাফ সাইন ইন',
    firstRunSetup: 'প্রথমবার অ্যাডমিন সেটআপ',
    emailLabel: 'অফিস ইমেইল',
    passwordLabel: 'পাসওয়ার্ড',
    fullNameLabel: 'পূর্ণ নাম',
    signInBtn: 'সাইন ইন করুন',
    claimAdminBtn: 'সুপার অ্যাডমিন সেটআপ করুন',
  },
} as const;

export type TranslationKey = keyof typeof dictionary.en;

export function t(lang: Language, key: TranslationKey): string {
  return dictionary[lang][key] || dictionary.en[key];
}

export function formatBdt(amount: number | string | null | undefined): string {
  const num = Number(amount) || 0;
  return `৳${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateDhaka(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return '—';
  const d = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (v: string | number) => {
    const str = String(v ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
