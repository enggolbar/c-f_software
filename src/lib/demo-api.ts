export const demoSession = {
  user: {
    id: -1,
    tenantId: 1,
    email: 'demo.viewer@demo.invalid',
    fullName: 'Demo Viewer',
    designation: 'Sandbox Demo Operator',
    isSuperAdmin: false,
    status: 'active',
    preferredLanguage: 'en',
  },
  roles: [{ id: -1, slug: 'sandbox_operator', name: 'Sandbox Demo Operator' }],
  permissions: [
    'clients:view', 'clients:create', 'clients:edit', 'clients:delete',
    'jobs:view', 'jobs:create', 'jobs:edit', 'jobs:delete', 'customs:view', 'customs:create', 'customs:edit', 'customs:delete',
    'reports:view', 'billing:view', 'billing:create', 'billing:edit',
    'accounting:view', 'accounting:create', 'company:view', 'users:view', 'audit:view',
  ],
  tenant: {
    id: 1,
    companyCode: 'DEMO-001',
    name: 'ANZ C&F Demo Workspace',
    tradeName: 'ANZ Demo C&F',
    status: 'trial',
    timezone: 'Asia/Dhaka',
    baseCurrency: 'BDT',
    subscriptionExpiresAt: null,
    planId: 1,
    planCode: 'demo',
    planName: 'Demo',
    maxUsers: 5,
    maxJobs: 100,
    storageQuotaMb: 1024,
    enabledModules: ['company', 'clients', 'jobs', 'customs', 'shipping', 'transport', 'billing', 'accounting', 'reports'],
  },
  company: null,
  isTenantImpersonated: false,
  availableTenants: [],
};

type DemoRow = Record<string, any> & { id: number };

const clients: DemoRow[] = [
  { id: 101, clientCode: 'DEMO-CL-01', companyName: 'Chattogram Steel Re-Rolling Mills Ltd.', category: 'Importer', contactPerson: 'Kamrul Hasan', phone: '+880 1711-842910', email: 'imports@example.invalid', address: 'Agrabad, Chattogram', binNumber: '000918273-0501', tinNumber: '482910384712', tradeLicenseNo: 'DEMO-TL-001', bankInfo: 'Demo bank details', creditLimitBdt: '2500000.00', outstandingBalanceBdt: '485000.00', advanceBalanceBdt: '150000.00', paymentTermsDays: 30, followUpNotes: 'Sample data for demonstration.', status: 'active', jobCount: 2 },
  { id: 102, clientCode: 'DEMO-CL-02', companyName: 'Apex Knitwear & Apparels Exports Ltd.', category: 'Importer & Exporter', contactPerson: 'Farzana Yasmin', phone: '+880 1819-332014', email: 'commercial@example.invalid', address: 'CEPZ, Chattogram', binNumber: '002491028-0504', tinNumber: '771829304125', tradeLicenseNo: 'DEMO-TL-002', bankInfo: 'Demo bank details', creditLimitBdt: '4000000.00', outstandingBalanceBdt: '620000.00', advanceBalanceBdt: '300000.00', paymentTermsDays: 45, followUpNotes: 'Sample data for demonstration.', status: 'active', jobCount: 1 },
  { id: 103, clientCode: 'DEMO-CL-03', companyName: 'Padma Agro Machinery Corporation', category: 'Importer', contactPerson: 'Tariqul Alam', phone: '+880 1912-667421', email: 'procurement@example.invalid', address: 'Dhaka, Bangladesh', binNumber: '003194827-0202', tinNumber: '662910482711', tradeLicenseNo: 'DEMO-TL-003', bankInfo: 'Demo bank details', creditLimitBdt: '1800000.00', outstandingBalanceBdt: '225000.00', advanceBalanceBdt: '90000.00', paymentTermsDays: 30, followUpNotes: 'Sample data for demonstration.', status: 'active', jobCount: 1 },
];

const jobs: DemoRow[] = [
  { id: 201, jobNumber: 'DEMO-IMP-2026-001', jobType: 'Import', clientId: 101, clientName: clients[0].companyName, clientCode: clients[0].clientCode, portName: 'Chattogram Port - NCT', customsHouse: 'Custom House Chattogram', lcNumber: 'DEMO-LC-1001', blNumber: 'DEMO-BL-001', beNumber: 'C-1849201', igmReference: 'DEMO-IGM-001', expReference: '', vesselName: 'MV Demo Horizon', voyageNo: 'DH-026E', containerNumber: 'DEMO1234567 (40ft HC)', hsCode: '7204.49.00', goodsDescription: 'Sample steel scrap consignment', invoiceCurrency: 'USD', invoiceValue: '52800.00', exchangeRate: '119.5000', serviceRevenueBdt: '145000.00', recoverableExpensesBdt: '1842500.00', directCostsBdt: '42000.00', status: 'Customs Assessment', workflowStep: 6, etaDate: '2026-12-10', remarks: 'Demonstration record only.', profit: { serviceRevenueBdt: 145000, recoverableExpensesBdt: 1842500, directCostsBdt: 42000, netProfitBdt: 103000, profitMarginPct: 71.03 }, createdAt: '2026-12-01T08:00:00.000Z' },
  { id: 202, jobNumber: 'DEMO-EXP-2026-002', jobType: 'Export', clientId: 102, clientName: clients[1].companyName, clientCode: clients[1].clientCode, portName: 'Chattogram Port - CCT', customsHouse: 'Custom House Chattogram', lcNumber: 'DEMO-EXP-LC-02', blNumber: 'DEMO-BL-002', beNumber: 'X-991048', igmReference: '', expReference: 'DEMO-EXP-002', vesselName: 'MV Demo Voyager', voyageNo: 'DV-141S', containerNumber: 'DEMO7654321 (20ft GP)', hsCode: '6109.10.00', goodsDescription: 'Sample apparel export shipment', invoiceCurrency: 'USD', invoiceValue: '38400.00', exchangeRate: '119.2000', serviceRevenueBdt: '98000.00', recoverableExpensesBdt: '312000.00', directCostsBdt: '26000.00', status: 'Port Release', workflowStep: 7, etaDate: '2026-12-14', remarks: 'Demonstration record only.', profit: { serviceRevenueBdt: 98000, recoverableExpensesBdt: 312000, directCostsBdt: 26000, netProfitBdt: 72000, profitMarginPct: 73.47 }, createdAt: '2026-11-29T08:00:00.000Z' },
];

const declarations: DemoRow[] = [
  { id: 301, jobId: 201, jobNumber: jobs[0].jobNumber, jobType: 'Import', clientName: clients[0].companyName, declarationType: 'Bill of Entry', beNumber: 'C-1849201', beDate: '2026-11-28', customsOffice: 'Custom House Chattogram', assessmentNumber: 'DEMO-A-90412', hsCode: '7204.49.00', assessableValueBdt: '17745750.00', customsDutyBdt: '887287.50', regulatoryDutyBdt: '0.00', supplementaryDutyBdt: '0.00', vatBdt: '532372.50', advanceTaxBdt: '266186.25', aitBdt: '156653.75', totalDutyTaxBdt: '1842500.00', assessmentStatus: 'Assessed', paymentChallanRef: 'DEMO-CHALLAN-001', releaseOrderRef: 'Pending demo payment', verificationStatus: 'Verified by Authorized Officer', queryRemarks: 'Sample assessment; not an official customs calculation.' },
];

const company = { registeredName: 'ANZ C&F Demo Workspace', tradeName: 'ANZ Demo C&F', logoUrl: '', address: 'Agrabad Commercial Area', city: 'Chattogram', phone: '+880 0000-000000', email: 'demo@example.invalid', website: '', tradeLicenseNo: 'DEMO-ONLY', binNumber: 'DEMO-ONLY', tinNumber: 'DEMO-ONLY', cnfLicenseNo: 'DEMO-ONLY', customsRegRef: 'DEMO-ONLY', authorizedPerson: 'Demo Viewer', bankName: 'Demo data only', bankBranch: '', bankAccountNo: '', bankRoutingNo: '', financialYearStart: '07-01', invoicePrefix: 'DEMO-INV-', jobPrefixImport: 'DEMO-IMP-', jobPrefixExport: 'DEMO-EXP-', defaultCurrency: 'BDT' };

const invoices: DemoRow[] = [
  { id: 401, invoiceNumber: 'DEMO-INV-2026-001', invoiceType: 'Service Invoice', clientId: 101, clientName: clients[0].companyName, jobId: 201, jobNumber: jobs[0].jobNumber, invoiceDate: '2026-12-01', dueDate: '2026-12-31', serviceAmountBdt: '145000.00', recoverableAmountBdt: '1842500.00', vatAmountBdt: '21750.00', totalAmountBdt: '2009250.00', paidAmountBdt: '1500000.00', dueAmountBdt: '509250.00', status: 'Partially Paid', notes: 'Sample invoice only.', payments: [{ id: 1, paymentDate: '2026-12-01', amountBdt: '1500000.00', paymentAccountName: 'Bank Operating Account', referenceNo: 'DEMO-REC-001' }], createdAt: '2026-12-01T08:00:00.000Z' },
];

const containers: DemoRow[] = [{ id: 501, jobId: 201, jobNumber: jobs[0].jobNumber, clientName: clients[0].companyName, containerNumber: 'DEMO1234567', containerSizeType: '40ft HC', shippingLine: 'Demo Shipping Line', vesselName: jobs[0].vesselName, voyageNo: jobs[0].voyageNo, portName: 'Chattogram Port', terminalName: 'NCT', dischargeDate: '2026-12-10', deliveryOrderNo: 'DEMO-DO-001', gatePassNo: '', portChargesBdt: '85000.00', demurrageBdt: '0.00', detentionBdt: '0.00', emptyReturnDate: '', movementStatus: 'At Port Yard' }];
const trips: DemoRow[] = [{ id: 601, jobId: 201, jobNumber: jobs[0].jobNumber, clientName: clients[0].companyName, challanNumber: 'DEMO-CH-001', transporterName: 'Demo Transport', vehicleRegNo: 'CTG-DEMO-01', driverName: 'Demo Driver', driverPhone: '+880 0000-000000', pickupLocation: 'NCT, Chattogram', deliveryLocation: 'Agrabad, Chattogram', tripRentBdt: '18000.00', fuelTollExpenseBdt: '3500.00', driverExpenseBdt: '1500.00', status: 'Scheduled', dispatchDate: '', deliveryDate: '' }];
const supplierBills: DemoRow[] = [];
const vendors: DemoRow[] = [
  { id: 601, vendorCode: 'DEMO-VND-01', companyName: 'Chattogram Port Services Ltd.', category: 'Port Service Provider', contactPerson: 'Demo Accounts Desk', phone: '+880 0000-000001', email: 'accounts@example.invalid', address: 'Chattogram Port, Bangladesh', binNumber: 'DEMO-BIN-001', tinNumber: 'DEMO-TIN-001', bankInfo: 'Demo bank details', paymentTermsDays: 30, status: 'active' },
];
const demoVouchers: DemoRow[] = [];
const demoLedgerEntries: DemoRow[] = [];
const workspaceRecords: DemoRow[] = [];
const invoiceAdjustments: DemoRow[] = [];
const documentAssets: DemoRow[] = [];

function nextId(rows: Array<{ id: number }>) {
  return rows.reduce((max, row) => Math.max(max, row.id), 0) + 1;
}

function postDemoVoucher(data: Record<string, any>) {
  const voucher: DemoRow = {
    ...data, id: nextId(demoVouchers), status: 'Posted',
    totalDebitBdt: data.lines.reduce((sum: number, line: DemoRow) => sum + Number(line.debitBdt || 0), 0).toFixed(2),
    totalCreditBdt: data.lines.reduce((sum: number, line: DemoRow) => sum + Number(line.creditBdt || 0), 0).toFixed(2),
  };
  demoVouchers.unshift(voucher);
  data.lines.forEach((line: DemoRow, index: number) => demoLedgerEntries.push({
    ...line, id: nextId(demoLedgerEntries), voucherId: voucher.id, voucherNumber: voucher.voucherNumber,
    voucherDate: voucher.voucherDate, voucherType: voucher.voucherType, referenceNo: voucher.referenceNo,
    narration: voucher.narration, lineIndex: index,
  }));
  return voucher;
}

postDemoVoucher({
  voucherNumber: 'DEMO-SI-2026-001', voucherType: 'Journal', voucherDate: invoices[0].invoiceDate,
  referenceNo: invoices[0].invoiceNumber, narration: `Client invoice ${invoices[0].invoiceNumber}`,
  lines: [
    { accountCode: '1110', accountName: 'Accounts Receivable Â· Clients', debitBdt: 2009250, creditBdt: 0, lineMemo: invoices[0].invoiceNumber },
    { accountCode: '4010', accountName: 'C&F Agency Commission Revenue', debitBdt: 0, creditBdt: 145000, lineMemo: invoices[0].invoiceNumber },
    { accountCode: '1120', accountName: 'Recoverable Customs & Port Disbursements', debitBdt: 0, creditBdt: 1842500, lineMemo: invoices[0].invoiceNumber },
    { accountCode: '2100', accountName: 'VAT Output Payable', debitBdt: 0, creditBdt: 21750, lineMemo: invoices[0].invoiceNumber },
  ],
});
postDemoVoucher({
  voucherNumber: 'DEMO-CR-2026-001', voucherType: 'Receipt', voucherDate: invoices[0].invoiceDate,
  referenceNo: invoices[0].invoiceNumber, narration: `Receipt against client invoice ${invoices[0].invoiceNumber}`,
  lines: [
    { accountCode: '1020', accountName: 'Bank Operating Account', debitBdt: 1500000, creditBdt: 0, lineMemo: 'Demo receipt' },
    { accountCode: '1110', accountName: 'Accounts Receivable Â· Clients', debitBdt: 0, creditBdt: 1500000, lineMemo: invoices[0].invoiceNumber },
  ],
});

export function getDemoApiResponse(path: string, method = 'GET', body?: unknown): unknown {
  const url = new URL(path, 'http://demo.local');
  const route = url.pathname;
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, any>;
  const validateDemoHr = (moduleKey: string, data: Record<string, any>, excludeId?: number) => {
    const hrModules = ['Employee Information', 'Employee Attendance', 'Duty Assignment', 'Salary & Payroll', 'Employee Advances', 'Leave Management', 'Performance & Task Tracking'];
    if (!hrModules.includes(moduleKey)) return;
    const rows = workspaceRecords.filter((row) => row.moduleKey === moduleKey && row.id !== excludeId);
    const fail = (message: string, status = 400): never => { throw Object.assign(new Error(message), { status }); };
    const dateIsValid = (value: unknown) => {
      const date = String(value || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
      const parsed = new Date(`${date}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
    };
    const employeeRequired = !['Employee Information'].includes(moduleKey);
    if (employeeRequired && !workspaceRecords.some((row) => row.moduleKey === 'Employee Information' && row.id === Number(data.employeeRef))) fail('Select a valid employee in this company workspace.');
    if (moduleKey === 'Employee Information' && (!String(data.title || '').trim() || !String(data.employeeCode || '').trim())) fail('Employee name and employee ID are required.');
    if (moduleKey === 'Employee Information' && rows.some((row) => String(row.data.employeeCode || '').toLowerCase() === String(data.employeeCode || '').trim().toLowerCase())) fail('Employee ID already exists in this company.', 409);
    if (moduleKey === 'Employee Attendance') {
      if (!dateIsValid(data.date)) fail('Attendance requires a valid date.');
      if (rows.some((row) => String(row.data.employeeRef) === String(data.employeeRef) && row.data.date === data.date)) fail('Attendance has already been recorded for this employee and date.', 409);
      if ((data.checkIn && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(data.checkIn))) || (data.checkOut && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(data.checkOut))) || (data.checkIn && data.checkOut && data.checkOut <= data.checkIn)) fail('Enter valid attendance times with check-out after check-in.');
    }
    if (moduleKey === 'Salary & Payroll') {
      const net = Number(data.basicBdt || 0) + Number(data.allowanceBdt || 0) - Number(data.deductionBdt || 0);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(data.period || '')) || Number(data.basicBdt) <= 0 || Number(data.allowanceBdt || 0) < 0 || Number(data.deductionBdt || 0) < 0 || Number(data.netBdt) <= 0 || Math.abs(Number(data.netBdt) - Math.max(0, net)) > 0.01) fail('Payroll requires a valid month, non-negative salary components and matching positive net pay.');
      if (rows.some((row) => String(row.data.employeeRef) === String(data.employeeRef) && row.data.period === data.period)) fail('Payroll for this employee and month already exists.', 409);
    }
    if (moduleKey === 'Leave Management' && (!dateIsValid(data.startDate) || !dateIsValid(data.endDate) || data.endDate < data.startDate || Number(data.days) <= 0 || data.approvalStatus !== 'Pending')) fail('Leave requests require a valid date range, positive working days and Pending status.');
    if (moduleKey === 'Employee Advances' && (Number(data.amountBdt) <= 0 || !['Requested', 'Rejected'].includes(String(data.status)))) fail('An employee advance request requires a positive amount and Requested status.');
  };
  if (method === 'POST' && route === '/auth/logout') return {};
  if (method === 'PATCH' && route === '/auth/preferences') return {};
  if (method !== 'GET') {
    const verificationMatch = route.match(/^\/documents\/(\d+)\/verification$/);
    if (verificationMatch && method === 'PATCH') {
      const document = documentAssets.find(row => row.id === Number(verificationMatch[1]));
      if (!document) throw Object.assign(new Error('Document not found.'), { status: 404 });
      if (document.verificationStatus && document.verificationStatus !== 'Pending Verification') throw Object.assign(new Error('This document already has a verification decision.'), { status: 409 });
      if (!['Verified', 'Rejected'].includes(String(payload.status))) throw Object.assign(new Error('Choose Verified or Rejected.'), { status: 400 });
      Object.assign(document, { verificationStatus: payload.status, verifiedAt: new Date().toISOString(), verificationRemarks: String(payload.remarks || '') });
      return { document };
    }
    const documentMatch = route.match(/^\/documents\/(\d+)(?:\/(download))?$/);
    if (route === '/documents' && method === 'POST') { const sizeBytes = Math.floor(String(payload.fileDataBase64 || '').replace(/^data:[^;]+;base64,/, '').length * 0.75); const job = jobs.find(row => row.id === Number(payload.jobId)); const client = clients.find(row => row.id === Number(job?.clientId || payload.clientId)); const document = { ...payload, verificationStatus: 'Pending Verification', verifiedAt: null, verificationRemarks: '', clientId: client?.id || null, jobId: job?.id || null, clientName: client?.companyName || '', jobNumber: job?.jobNumber || '', id: nextId(documentAssets), sizeBytes, createdAt: new Date().toISOString() }; documentAssets.unshift(document); return { document }; }
    if (documentMatch && method === 'DELETE') { const index = documentAssets.findIndex(row => row.id === Number(documentMatch[1])); if (index >= 0) documentAssets.splice(index, 1); return { success: index >= 0 }; }
    if (route === '/company' && method === 'PUT') { Object.assign(company, payload); return { company }; }
    const vendorMatch = route.match(/^\/vendors\/(\d+)$/);
    if (route === '/vendors' && method === 'POST') { vendors.unshift({ ...payload, id: nextId(vendors) }); return { success: true }; }
    if (vendorMatch && method === 'PUT') { const vendor = vendors.find((row) => row.id === Number(vendorMatch[1])); if (vendor) { const previousName = String(vendor.companyName || '').trim().toLowerCase(); const sameName = vendors.filter((row) => String(row.companyName || '').trim().toLowerCase() === previousName); if (sameName.length === 1) supplierBills.filter((bill) => !bill.vendorId && String(bill.supplierName || '').trim().toLowerCase() === previousName).forEach((bill) => { bill.vendorId = vendor.id; }); Object.assign(vendor, payload); } return { success: !!vendor }; }
    const workspaceRecordMatch = route.match(/^\/workspace-records\/(\d+)$/);
    const taskApprovalMatch = route.match(/^\/workspace-records\/(\d+)\/task-approval$/);
    const hrApprovalMatch = route.match(/^\/workspace-records\/(\d+)\/hr-approval$/);
    if (taskApprovalMatch && method === 'PATCH') {
      const record = workspaceRecords.find(row => row.id === Number(taskApprovalMatch[1]) && row.moduleKey === 'Task & Workflow Management');
      if (!record || record.data.approvalRequired !== 'Yes' || record.data.approvalStatus !== 'Pending' || !['Approved','Rejected'].includes(String(payload.decision))) throw Object.assign(new Error('Only a task awaiting approval can receive that decision.'), { status: 409 });
      const actor = demoSession.user.fullName; const at = new Date().toISOString(); const history = Array.isArray(record.data.activityHistory) ? record.data.activityHistory : [];
      Object.assign(record.data, { approvalStatus: payload.decision, approvalDecisionBy: actor, approvalDecisionAt: at, approvalComment: String(payload.comment || ''), activityHistory: [...history, { action: `Approval ${String(payload.decision).toLowerCase()}`, actor, at, detail: String(payload.comment || '') }] });
      return { record };
    }
    if (hrApprovalMatch && method === 'PATCH') {
      const record = workspaceRecords.find(row => row.id === Number(hrApprovalMatch[1]) && ['Salary & Payroll','Leave Management'].includes(row.moduleKey));
      const statusKey = record?.moduleKey === 'Salary & Payroll' ? 'paymentStatus' : 'approvalStatus'; const waiting = record?.moduleKey === 'Salary & Payroll' ? 'Draft' : 'Pending';
      if (!record || record.data[statusKey] !== waiting || !['Approved','Rejected'].includes(String(payload.decision))) throw Object.assign(new Error('Only a pending payroll or leave record can receive that decision.'), { status: 409 });
      Object.assign(record.data, { [statusKey]: payload.decision, approvalDecisionBy: demoSession.user.fullName, approvalDecisionAt: new Date().toISOString(), approvalComment: String(payload.comment || '') }); return { record };
    }
    if (route === '/workspace-records' && method === 'POST') {
      validateDemoHr(String(payload.moduleKey || ''), payload.data || {});
      if (payload.moduleKey === 'Employee Advances' && (payload.data?.status !== 'Requested' || Number(payload.data?.amountBdt) <= 0 || !payload.data?.employeeRef)) throw Object.assign(new Error('New employee advance requests must include an employee, a positive amount and Requested status.'), { status: 400 });
      if (payload.moduleKey === 'Salary & Payroll' && (payload.data?.paymentStatus !== 'Draft' || !payload.data?.employeeRef || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(payload.data?.period || '')) || Number(payload.data?.netBdt) <= 0)) throw Object.assign(new Error('New payroll records require an employee, period, positive net pay and Draft status.'), { status: 400 });
      if (payload.moduleKey === 'Leave Management' && (payload.data?.approvalStatus !== 'Pending' || !payload.data?.employeeRef || !payload.data?.startDate || !payload.data?.endDate)) throw Object.assign(new Error('New leave requests require an employee, dates and Pending status.'), { status: 400 });
      if (payload.moduleKey === 'Task & Workflow Management' && payload.data?.approvalRequired === 'Yes' && payload.data?.approvalStatus !== 'Pending') throw Object.assign(new Error('A task requiring approval must start in Pending approval status.'), { status: 400 });
      if (payload.moduleKey === 'Task & Workflow Management' && payload.data?.approvalRequired === 'Yes' && payload.data?.status === 'Completed') throw Object.assign(new Error('A task requiring approval cannot start as completed.'), { status: 400 });
      const record = { id: nextId(workspaceRecords), moduleKey: payload.moduleKey, data: payload.data || {}, createdAt: new Date().toISOString() };
      workspaceRecords.unshift(record); return { record };
    }
    if (workspaceRecordMatch && method === 'PATCH') {
      const record = workspaceRecords.find((row) => row.id === Number(workspaceRecordMatch[1]));
      if (record) validateDemoHr(record.moduleKey, payload.data || {}, record.id);
      if (record?.moduleKey === 'Salary & Payroll' && ['Approved','Paid'].includes(String(record.data.paymentStatus))) throw Object.assign(new Error('Approved or paid payroll records are locked.'), { status: 409 });
      if (record?.moduleKey === 'Salary & Payroll' && payload.data?.paymentStatus !== 'Draft') throw Object.assign(new Error('Payroll approval state can only be changed with the dedicated approval action.'), { status: 409 });
      if (record?.moduleKey === 'Leave Management' && record.data.approvalStatus !== 'Pending') throw Object.assign(new Error('Decided leave requests are locked.'), { status: 409 });
      if (record?.moduleKey === 'Leave Management' && payload.data?.approvalStatus !== record.data.approvalStatus) throw Object.assign(new Error('Leave approval state can only be changed with the dedicated decision action.'), { status: 409 });
      if (record?.moduleKey === 'Employee Advances' && ['Approved','Disbursed','Partially Recovered','Recovered'].includes(String(record.data.status))) throw Object.assign(new Error('Approved or disbursed advance records are locked.'), { status: 409 });
      if (record?.moduleKey === 'Employee Advances' && payload.data?.status === 'Approved') throw Object.assign(new Error('Approve an employee advance using the dedicated approval action.'), { status: 409 });
      if (record?.moduleKey === 'Task & Workflow Management' && (payload.data?.approvalRequired !== record.data.approvalRequired || payload.data?.approvalStatus !== record.data.approvalStatus)) throw Object.assign(new Error('Task approval state can only be changed with the approval action.'), { status: 409 });
      if (record?.moduleKey === 'Task & Workflow Management' && record.data.approvalRequired === 'Yes' && record.data.approvalStatus !== 'Approved' && payload.data?.status === 'Completed') throw Object.assign(new Error('A task requiring approval cannot be completed until an approver records approval.'), { status: 409 });
      if (record) record.data = payload.data || {}; return { record };
    }
    if (workspaceRecordMatch && method === 'DELETE') {
      const index = workspaceRecords.findIndex((row) => row.id === Number(workspaceRecordMatch[1]));
      if (index < 0) return { success: false };
      if (workspaceRecords[index].moduleKey === 'Salary & Payroll' && ['Approved','Paid'].includes(String(workspaceRecords[index].data.paymentStatus))) throw Object.assign(new Error('Approved or paid payroll records cannot be deleted.'), { status: 409 });
      if (workspaceRecords[index].moduleKey === 'Leave Management' && workspaceRecords[index].data.approvalStatus !== 'Pending') throw Object.assign(new Error('Decided leave requests cannot be deleted.'), { status: 409 });
      if (workspaceRecords[index].moduleKey === 'Employee Advances' && ['Approved','Disbursed','Partially Recovered','Recovered'].includes(String(workspaceRecords[index].data.status))) throw Object.assign(new Error('Approved or disbursed advance records cannot be deleted.'), { status: 409 });
      if (workspaceRecords[index].moduleKey === 'Employee Information' && workspaceRecords.some((row) => row.id !== workspaceRecords[index].id && (String(row.data.employeeRef || '') === String(workspaceRecords[index].id) || String(row.data.employeeRecordId || '') === String(workspaceRecords[index].id)))) throw Object.assign(new Error('This employee is referenced by HR or task records. Mark the employee Inactive to preserve their history.'), { status: 409 });
      workspaceRecords.splice(index, 1); return { success: true };
    }
    let match = route.match(/^\/(clients|jobs|customs|port|transport)\/(\d+)(?:\/status)?$/);
    if (route === '/clients' && method === 'POST') {
      clients.unshift({ ...payload, id: nextId(clients), jobCount: 0 }); return { success: true };
    }
    if (match && match[1] === 'clients') {
      const index = clients.findIndex((row) => row.id === Number(match![2]));
      if (method === 'PUT' && index >= 0) clients[index] = { ...clients[index], ...payload };
      if (method === 'DELETE' && index >= 0) clients.splice(index, 1);
      return { success: index >= 0 };
    }
    if (route === '/jobs' && method === 'POST') {
      const client = clients.find((row) => row.id === Number(payload.clientId));
      jobs.unshift({ ...payload, id: nextId(jobs), clientName: client?.companyName || '', status: payload.status || 'Job Opened', createdAt: new Date().toISOString(), profit: { serviceRevenueBdt: Number(payload.serviceRevenueBdt || 0), recoverableExpensesBdt: Number(payload.recoverableExpensesBdt || 0), directCostsBdt: Number(payload.directCostsBdt || 0), netProfitBdt: Number(payload.serviceRevenueBdt || 0) - Number(payload.directCostsBdt || 0), profitMarginPct: 0 } }); return { success: true };
    }
    if (match && match[1] === 'jobs') {
      const job = jobs.find((row) => row.id === Number(match![2]));
      if (job && method === 'PUT') Object.assign(job, payload);
      if (job && method === 'PATCH') Object.assign(job, payload);
      return { success: !!job };
    }
    if (route === '/customs' && method === 'POST') {
      const job = jobs.find((row) => row.id === Number(payload.jobId));
      if (!job || (payload.declarationType === 'Bill of Entry' && job.jobType !== 'Import') || (payload.declarationType === 'Bill of Export' && job.jobType !== 'Export')) throw Object.assign(new Error('Choose a shipment matching the declaration type.'), { status: 400 });
      const duplicate = declarations.some((row) => String(row.declarationType) === String(payload.declarationType) && String(row.beNumber || '').trim().toLowerCase() === String(payload.beNumber || '').trim().toLowerCase() && String(row.customsOffice || '').trim().toLowerCase() === String(payload.customsOffice || '').trim().toLowerCase());
      if (duplicate) throw Object.assign(new Error('This declaration reference already exists for the selected declaration type and customs office.'), { status: 409 });
      declarations.unshift({ ...payload, id: nextId(declarations), jobNumber: job.jobNumber || '' }); return { success: true };
    }
    if (match && match[1] === 'customs' && method === 'PATCH') { const row = declarations.find((item) => item.id === Number(match![2])); if (row) Object.assign(row, payload); return { success: !!row }; }
    if (route === '/port' && method === 'POST') { const job = jobs.find((row) => row.id === Number(payload.jobId)); if (!job) throw Object.assign(new Error('Selected shipment does not belong to your company.'), { status: 400 }); if (containers.some((row) => String(row.containerNumber).trim().toLowerCase() === String(payload.containerNumber || '').trim().toLowerCase())) throw Object.assign(new Error('This container number is already registered in your company.'), { status: 409 }); containers.unshift({ ...payload, containerNumber: String(payload.containerNumber).trim().toUpperCase(), id: nextId(containers), jobNumber: job.jobNumber || '' }); return { success: true }; }
    if (match && match[1] === 'port' && method === 'PATCH') { const row = containers.find((item) => item.id === Number(match![2])); if (row) { const job = payload.jobId ? jobs.find((item) => item.id === Number(payload.jobId)) : undefined; if (payload.jobId && !job) throw Object.assign(new Error('Selected shipment does not belong to your company.'), { status: 400 }); if (payload.containerNumber && containers.some((item) => item.id !== row.id && String(item.containerNumber).trim().toLowerCase() === String(payload.containerNumber).trim().toLowerCase())) throw Object.assign(new Error('This container number is already registered in your company.'), { status: 409 }); const states = ['Arrived','Discharged','At Port Yard','DO Issued','Gate Out','Delivered','Empty Returned']; if (payload.movementStatus && states.indexOf(payload.movementStatus) < states.indexOf(row.movementStatus)) throw Object.assign(new Error('Container movement cannot move backwards.'), { status: 400 }); Object.assign(row, payload, payload.containerNumber ? { containerNumber: String(payload.containerNumber).trim().toUpperCase() } : {}, job ? { jobNumber: job.jobNumber } : {}); } return { success: !!row }; }
    if (route === '/transport' && method === 'POST') { const job = jobs.find((row) => row.id === Number(payload.jobId)); if (!job) throw Object.assign(new Error('Selected shipment does not belong to your company.'), { status: 400 }); if (trips.some((row) => String(row.challanNumber).trim().toLowerCase() === String(payload.challanNumber || '').trim().toLowerCase())) throw Object.assign(new Error('This delivery challan number is already registered in your company.'), { status: 409 }); trips.unshift({ ...payload, challanNumber: String(payload.challanNumber).trim().toUpperCase(), id: nextId(trips), jobNumber: job.jobNumber || '' }); return { success: true }; }
    if (match && match[1] === 'transport' && method === 'PATCH') { const row = trips.find((item) => item.id === Number(match![2])); if (row) { if (payload.jobId && !jobs.some((job) => job.id === Number(payload.jobId))) throw Object.assign(new Error('Selected shipment does not belong to your company.'), { status: 400 }); if (payload.challanNumber && trips.some((trip) => trip.id !== row.id && String(trip.challanNumber).trim().toLowerCase() === String(payload.challanNumber).trim().toLowerCase())) throw Object.assign(new Error('This delivery challan number is already registered in your company.'), { status: 409 }); const states = ['Scheduled','Dispatched','In Transit','Delivered']; if (payload.status && states.indexOf(payload.status) < states.indexOf(row.status)) throw Object.assign(new Error('Trip status cannot move backwards.'), { status: 400 }); Object.assign(row, payload, payload.challanNumber ? { challanNumber: String(payload.challanNumber).trim().toUpperCase() } : {}, payload.jobId ? { jobNumber: jobs.find((job) => job.id === Number(payload.jobId))?.jobNumber || row.jobNumber } : {}); } return { success: !!row }; }
    if (route === '/invoices' && method === 'POST') {
      const service = Number(payload.serviceAmountBdt || 0); const recoverable = Number(payload.recoverableAmountBdt || 0); const vat = Number(payload.vatAmountBdt || 0); const total = service + recoverable + vat;
      if (payload.invoiceType !== 'Proforma Invoice') {
        const client = clients.find((row) => row.id === Number(payload.clientId));
        postDemoVoucher({ voucherNumber: `SI-DEMO-${Date.now()}`, voucherType: 'Journal', voucherDate: payload.invoiceDate, referenceNo: payload.invoiceNumber, narration: `Client invoice ${payload.invoiceNumber}`, lines: [
          { accountCode: '1110', accountName: 'Accounts Receivable Ã‚Â· Clients', debitBdt: total, creditBdt: 0, lineMemo: payload.invoiceNumber },
          ...(service > 0 ? [{ accountCode: '4010', accountName: 'C&F Agency Commission Revenue', debitBdt: 0, creditBdt: service, lineMemo: payload.invoiceNumber }] : []),
          ...(recoverable > 0 ? [{ accountCode: '1120', accountName: 'Recoverable Customs & Port Disbursements', debitBdt: 0, creditBdt: recoverable, lineMemo: payload.invoiceNumber }] : []),
          ...(vat > 0 ? [{ accountCode: '2100', accountName: 'VAT Output Payable', debitBdt: 0, creditBdt: vat, lineMemo: payload.invoiceNumber }] : []),
        ] });
        invoices.unshift({ ...payload, id: nextId(invoices), clientName: client?.companyName || '', jobNumber: jobs.find((row) => row.id === Number(payload.jobId))?.jobNumber || '', totalAmountBdt: total.toFixed(2), paidAmountBdt: '0.00', dueAmountBdt: total.toFixed(2), status: 'Issued', createdAt: new Date().toISOString() });
        if (client) client.outstandingBalanceBdt = (Number(client.outstandingBalanceBdt || 0) + total).toFixed(2);
      } else invoices.unshift({ ...payload, id: nextId(invoices), totalAmountBdt: total.toFixed(2), paidAmountBdt: '0.00', dueAmountBdt: total.toFixed(2), status: 'Draft', createdAt: new Date().toISOString() });
      return { success: true };
    }
    const adjustmentMatch = route.match(/^\/invoices\/(\d+)\/adjustments$/);
    if (adjustmentMatch && method === 'POST') {
      const invoice = invoices.find(row => row.id === Number(adjustmentMatch[1]));
      if (!invoice) throw Object.assign(new Error('Invoice not found.'), { status: 404 });
      const amount = Number(payload.amountBdt || 0); const credit = payload.noteType === 'Credit Note';
      if (amount <= 0 || (credit && (amount > Number(invoice.dueAmountBdt) || amount > Number(invoice.serviceAmountBdt)))) throw Object.assign(new Error('Credit note must fit the outstanding balance and service fee.'), { status: 400 });
      const client = clients.find(row => row.id === Number(invoice.clientId));
      const voucher = postDemoVoucher({ voucherNumber: `${credit ? 'CN' : 'DN'}-DEMO-${Date.now()}`, voucherType: 'Journal', voucherDate: payload.noteDate, referenceNo: payload.noteNumber, narration: `${payload.noteType} against ${invoice.invoiceNumber}: ${payload.reason}`, lines: credit ? [
        { accountCode: '4010', accountName: 'C&F Agency Commission Revenue', debitBdt: amount, creditBdt: 0, lineMemo: invoice.invoiceNumber }, { accountCode: '1110', accountName: 'Accounts Receivable - Clients', debitBdt: 0, creditBdt: amount, lineMemo: invoice.invoiceNumber },
      ] : [
        { accountCode: '1110', accountName: 'Accounts Receivable - Clients', debitBdt: amount, creditBdt: 0, lineMemo: invoice.invoiceNumber }, { accountCode: '4010', accountName: 'C&F Agency Commission Revenue', debitBdt: 0, creditBdt: amount, lineMemo: invoice.invoiceNumber },
      ] });
      invoice.dueAmountBdt = (Number(invoice.dueAmountBdt) + (credit ? -amount : amount)).toFixed(2); invoice.status = Number(invoice.dueAmountBdt) === 0 ? 'Paid' : 'Partially Paid';
      if (client) client.outstandingBalanceBdt = (Number(client.outstandingBalanceBdt || 0) + (credit ? -amount : amount)).toFixed(2);
      const adjustment = { id: nextId(invoiceAdjustments), invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, clientName: invoice.clientName, noteNumber: payload.noteNumber, noteType: payload.noteType, noteDate: payload.noteDate, amountBdt: amount.toFixed(2), reason: payload.reason, voucherId: voucher.id };
      invoiceAdjustments.unshift(adjustment); return { adjustment };
    }
    const invoicePaymentMatch = route.match(/^\/invoices\/(\d+)\/payment$/);
    if (invoicePaymentMatch && method === 'POST') {
      const invoice = invoices.find((row) => row.id === Number(invoicePaymentMatch[1]));
      if (!invoice || invoice.invoiceType === 'Proforma Invoice') throw Object.assign(new Error('Issued invoice not found.'), { status: 404 });
      const amount = Number(payload.amountBdt || 0); const due = Number(invoice.dueAmountBdt);
      if (amount <= 0 || amount > due) throw Object.assign(new Error('Payment must be positive and cannot exceed the remaining balance.'), { status: 400 });
      const code = payload.paymentAccountCode || '1020'; const accountName = code === '1010' ? 'Cash in Hand' : 'Bank Operating Account';
      postDemoVoucher({ voucherNumber: `CR-DEMO-${Date.now()}`, voucherType: 'Receipt', voucherDate: payload.paymentDate || new Date().toISOString().slice(0, 10), referenceNo: payload.referenceNo || invoice.invoiceNumber, narration: `Receipt against client invoice ${invoice.invoiceNumber}`, lines: [
        { accountCode: code, accountName, debitBdt: amount, creditBdt: 0, lineMemo: payload.referenceNo || '' },
        { accountCode: '1110', accountName: 'Accounts Receivable Ã‚Â· Clients', debitBdt: 0, creditBdt: amount, lineMemo: invoice.invoiceNumber },
      ] });
      invoice.paidAmountBdt = (Number(invoice.paidAmountBdt) + amount).toFixed(2); invoice.dueAmountBdt = (due - amount).toFixed(2);
      invoice.payments = invoice.payments || []; invoice.payments.push({ id: nextId(invoice.payments), paymentDate: payload.paymentDate || new Date().toISOString().slice(0, 10), amountBdt: amount.toFixed(2), paymentAccountName: accountName, referenceNo: payload.referenceNo || invoice.invoiceNumber });
      invoice.status = Number(invoice.dueAmountBdt) === 0 ? 'Paid' : 'Partially Paid';
      const client = clients.find((row) => row.id === Number(invoice.clientId));
      if (client) client.outstandingBalanceBdt = Math.max(0, Number(client.outstandingBalanceBdt || 0) - amount).toFixed(2);
      return { success: true };
    }
    const paymentMatch = route.match(/^\/invoices\/(\d+)\/payment$/);
    if (paymentMatch && method === 'POST') { const row = invoices.find((item) => item.id === Number(paymentMatch[1])); if (row) { row.paidAmountBdt = String(Number(row.paidAmountBdt || 0) + Number(payload.amountBdt || 0)); row.dueAmountBdt = String(Math.max(0, Number(row.totalAmountBdt || 0) - Number(row.paidAmountBdt))); row.status = Number(row.dueAmountBdt) === 0 ? 'Paid' : 'Partially Paid'; } return { success: !!row }; }
    if (route === '/bills' && method === 'POST') {
      const net = Number(payload.netAmountBdt || 0); const vat = Number(payload.vatAmountBdt || 0); const total = net + vat;
      const expenseNames: Record<string, string> = { '5010': 'Direct Job & Documentation Expense', '5020': 'Staff Salary & Allowance Expense', '5030': 'Office & Administration Expense', '5040': 'Transport & Delivery Expense' };
      const lines = [
        { accountCode: payload.expenseAccountCode, accountName: expenseNames[payload.expenseAccountCode] || 'Expense', debitBdt: net, creditBdt: 0, lineMemo: payload.description },
        ...(vat > 0 ? [{ accountCode: '2110', accountName: 'Input VAT Recoverable', debitBdt: vat, creditBdt: 0, lineMemo: 'Supplier bill VAT' }] : []),
        { accountCode: '2010', accountName: 'Accounts Payable - Suppliers & Vendors', debitBdt: 0, creditBdt: total, lineMemo: payload.supplierName },
      ];
      const voucher = postDemoVoucher({ voucherNumber: `PB-DEMO-${Date.now()}`, voucherType: 'Journal', voucherDate: payload.billDate, referenceNo: payload.billNumber, narration: `Supplier bill ${payload.billNumber} Ã‚Â· ${payload.supplierName}`, lines });
      const job = jobs.find((row) => row.id === Number(payload.jobId));
      if (job) {
        job.directCostsBdt = (Number(job.directCostsBdt || 0) + net).toFixed(2);
        job.profit.directCostsBdt = Number(job.directCostsBdt);
        job.profit.netProfitBdt = Number(job.profit.serviceRevenueBdt) - Number(job.directCostsBdt);
        job.profit.profitMarginPct = job.profit.serviceRevenueBdt ? Number((job.profit.netProfitBdt / job.profit.serviceRevenueBdt * 100).toFixed(2)) : 0;
      }
      supplierBills.unshift({ ...payload, id: nextId(supplierBills), expenseAccountName: expenseNames[payload.expenseAccountCode], totalAmountBdt: total.toFixed(2), paidAmountBdt: '0.00', dueAmountBdt: total.toFixed(2), status: 'Unpaid', voucherId: voucher.id, payments: [] });
      return { success: true };
    }
    const billPaymentMatch = route.match(/^\/bills\/(\d+)\/payment$/);
    if (billPaymentMatch && method === 'POST') {
      const bill = supplierBills.find((row) => row.id === Number(billPaymentMatch[1]));
      if (!bill) throw Object.assign(new Error('Supplier bill not found.'), { status: 404 });
      const amount = Number(payload.amountBdt || 0); const due = Number(bill.dueAmountBdt);
      if (amount <= 0 || amount > due) throw Object.assign(new Error('Payment must be positive and cannot exceed the outstanding balance.'), { status: 400 });
      const accountName = payload.paymentAccountCode === '1010' ? 'Cash in Hand' : 'Bank Operating Account';
      const voucher = postDemoVoucher({ voucherNumber: `BP-DEMO-${Date.now()}`, voucherType: 'Payment', voucherDate: payload.paymentDate, referenceNo: payload.referenceNo || bill.billNumber, narration: `Payment to ${bill.supplierName} for ${bill.billNumber}`, lines: [
        { accountCode: '2010', accountName: 'Accounts Payable - Suppliers & Vendors', debitBdt: amount, creditBdt: 0, lineMemo: bill.supplierName },
        { accountCode: payload.paymentAccountCode, accountName, debitBdt: 0, creditBdt: amount, lineMemo: payload.referenceNo || '' },
      ] });
      bill.paidAmountBdt = (Number(bill.paidAmountBdt) + amount).toFixed(2); bill.dueAmountBdt = (due - amount).toFixed(2);
      bill.status = Number(bill.dueAmountBdt) === 0 ? 'Paid' : 'Partially Paid';
      bill.payments.unshift({ paymentDate: payload.paymentDate, amountBdt: amount.toFixed(2), paymentAccountName: accountName, referenceNo: payload.referenceNo || '', voucherId: voucher.id });
      return { success: true };
    }
    const advanceApprovalMatch = route.match(/^\/accounting\/employee-advances\/(\d+)\/approve$/);
    if (advanceApprovalMatch && method === 'POST') {
      const record = workspaceRecords.find(row => row.id === Number(advanceApprovalMatch[1]) && row.moduleKey === 'Employee Advances');
      if (!record || record.data.status !== 'Requested') throw Object.assign(new Error('Only a requested employee advance can be approved.'), { status: 409 });
      Object.assign(record.data, { status: 'Approved', approvedAt: new Date().toISOString() }); return { record };
    }
    const advanceDisburseMatch = route.match(/^\/accounting\/employee-advances\/(\d+)\/disburse$/);
    if (advanceDisburseMatch && method === 'POST') {
      const record = workspaceRecords.find(row => row.id === Number(advanceDisburseMatch[1]) && row.moduleKey === 'Employee Advances');
      if (!record || record.data.status !== 'Approved') throw Object.assign(new Error('Only an approved advance can be disbursed.'), { status: 409 });
      const amount = Number(record.data.amountBdt || 0); if (amount <= 0) throw Object.assign(new Error('Advance amount must be greater than zero.'), { status: 400 });
      const code = payload.paymentAccountCode === '1010' ? '1010' : '1020'; const name = code === '1010' ? 'Cash in Hand' : 'Bank Operating Account'; const employee = String(record.data.employeeCode || `EMP-${record.data.employeeRef || record.id}`).replace(/[^A-Za-z0-9-]/g, '').slice(0, 24);
      const voucher = postDemoVoucher({ voucherNumber: `EA-${record.id}-${employee}`, voucherType: 'Payment', voucherDate: payload.transactionDate || new Date().toISOString().slice(0,10), referenceNo: `${employee}-${record.id}`, narration: `Employee advance disbursement Â· ${record.data.employeeName || 'Employee'}`, lines: [{ accountCode: '1130', accountName: 'Employee Advances Receivable', debitBdt: amount, creditBdt: 0, lineMemo: `${employee} advance #${record.id}` }, { accountCode: code, accountName: name, debitBdt: 0, creditBdt: amount, lineMemo: `${employee} advance #${record.id}` }] });
      Object.assign(record.data, { status: 'Disbursed', disbursedBdt: amount.toFixed(2), recoveredBdt: '0.00', outstandingBdt: amount.toFixed(2), disbursementDate: payload.transactionDate || new Date().toISOString().slice(0,10), paymentAccountCode: code, disbursementVoucherId: voucher.id, disbursementVoucherNumber: voucher.voucherNumber }); return { record, voucher };
    }
    const advanceRecoveryMatch = route.match(/^\/accounting\/employee-advances\/(\d+)\/recover$/);
    if (advanceRecoveryMatch && method === 'POST') {
      const record = workspaceRecords.find(row => row.id === Number(advanceRecoveryMatch[1]) && row.moduleKey === 'Employee Advances');
      const amount = Number(payload.amountBdt || 0); const outstanding = Number(record?.data.outstandingBdt || 0);
      if (!record || !['Disbursed','Partially Recovered'].includes(String(record.data.status)) || amount <= 0 || amount > outstanding) throw Object.assign(new Error('Recovery must be positive and cannot exceed the outstanding disbursed advance.'), { status: 400 });
      const code = payload.paymentAccountCode === '1010' ? '1010' : '1020'; const name = code === '1010' ? 'Cash in Hand' : 'Bank Operating Account'; const employee = String(record.data.employeeCode || `EMP-${record.data.employeeRef || record.id}`).replace(/[^A-Za-z0-9-]/g, '').slice(0, 24);
      const voucher = postDemoVoucher({ voucherNumber: `ER-${record.id}-${Date.now()}`, voucherType: 'Receipt', voucherDate: payload.transactionDate || new Date().toISOString().slice(0,10), referenceNo: `${employee}-${record.id}`, narration: `Employee advance recovery Â· ${record.data.employeeName || 'Employee'}`, lines: [{ accountCode: code, accountName: name, debitBdt: amount, creditBdt: 0, lineMemo: `${employee} advance #${record.id}` }, { accountCode: '1130', accountName: 'Employee Advances Receivable', debitBdt: 0, creditBdt: amount, lineMemo: `${employee} advance #${record.id}` }] });
      const nextOutstanding = Math.max(0, outstanding - amount); Object.assign(record.data, { status: nextOutstanding === 0 ? 'Recovered' : 'Partially Recovered', recoveredBdt: (Number(record.data.recoveredBdt || 0) + amount).toFixed(2), outstandingBdt: nextOutstanding.toFixed(2), lastRecoveryDate: payload.transactionDate || new Date().toISOString().slice(0,10), lastRecoveryVoucherId: voucher.id, lastRecoveryVoucherNumber: voucher.voucherNumber }); return { record, voucher };
    }
    const payrollPaymentMatch = route.match(/^\/accounting\/payroll\/(\d+)\/pay$/);
    if (payrollPaymentMatch && method === 'POST') {
      const record = workspaceRecords.find(row => row.id === Number(payrollPaymentMatch[1]) && row.moduleKey === 'Salary & Payroll');
      if (!record || record.data.paymentStatus !== 'Approved') throw Object.assign(new Error('Only approved and unpaid payroll can be posted.'), { status: 409 });
      const amount = Number(record.data.netBdt || 0); if (amount <= 0) throw Object.assign(new Error('Payroll net amount must be greater than zero.'), { status: 400 });
      const code = payload.paymentAccountCode === '1010' ? '1010' : '1020'; const name = code === '1010' ? 'Cash in Hand' : 'Bank Operating Account';
      const employee = String(record.data.employeeCode || `EMP-${record.data.employeeRef || record.id}`).replace(/[^A-Za-z0-9-]/g, '').slice(0, 24);
      const voucher = postDemoVoucher({ voucherNumber: `PAY-${String(record.data.period || '').replace('-', '')}-${employee}`, voucherType: 'Payment', voucherDate: payload.paidDate || new Date().toISOString().slice(0, 10), referenceNo: `${employee}-${record.data.period}`, narration: `Payroll payment Â· ${record.data.employeeName || 'Employee'} Â· ${record.data.period}`, lines: [
        { accountCode: '5020', accountName: 'Staff Salary & Allowance Expense', debitBdt: amount, creditBdt: 0, lineMemo: `${employee} Â· ${record.data.period}` }, { accountCode: code, accountName: name, debitBdt: 0, creditBdt: amount, lineMemo: `${employee} Â· ${record.data.period}` },
      ] });
      Object.assign(record.data, { paymentStatus: 'Paid', paidDate: payload.paidDate || new Date().toISOString().slice(0, 10), paymentAccountCode: code, payrollVoucherId: voucher.id, payrollVoucherNumber: voucher.voucherNumber });
      return { voucher, record };
    }
    if (route === '/accounting/client-advances' && method === 'POST') {
      const client = clients.find(row => row.id === Number(payload.clientId)); const amount = Number(payload.amountBdt || 0);
      if (!client) throw Object.assign(new Error('Select a valid demo client.'), { status: 400 });
      if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000) throw Object.assign(new Error('Advance amount must be positive and within the allowed limit.'), { status: 400 });
      const code = payload.paymentAccountCode === '1010' ? '1010' : '1020'; const name = code === '1010' ? 'Cash in Hand' : 'Bank Operating Account';
      const voucher = postDemoVoucher({ voucherNumber: `ADV-DEMO-${Date.now()}`, voucherType: 'Receipt', voucherDate: payload.transactionDate || new Date().toISOString().slice(0, 10), referenceNo: payload.referenceNo || `${client.clientCode} advance`, narration: `Client advance received from ${client.companyName}`, lines: [
        { accountCode: code, accountName: name, debitBdt: amount, creditBdt: 0, lineMemo: payload.referenceNo || '' },
        { accountCode: '2020', accountName: 'Client Advance Deposits Liability', debitBdt: 0, creditBdt: amount, lineMemo: `${client.clientCode} Â· ${client.companyName}` },
      ] });
      client.advanceBalanceBdt = (Number(client.advanceBalanceBdt || 0) + amount).toFixed(2);
      return { voucher, client };
    }
    if (route === '/accounting/vouchers' && method === 'POST') { return { success: true, voucher: postDemoVoucher(payload) }; }
    throw Object.assign(new Error(`This demo action is not available for ${route}.`), { status: 405 });
  }
  if (route === '/workspace-records') {
    const moduleKey = url.searchParams.get('module') || '';
    return { records: workspaceRecords.filter((row) => row.moduleKey === moduleKey) };
  }
  if (route === '/documents') return { documents: documentAssets };
  const documentDownloadMatch = route.match(/^\/documents\/(\d+)\/download$/);
  if (documentDownloadMatch) { const document = documentAssets.find(row => row.id === Number(documentDownloadMatch[1])); if (!document) throw Object.assign(new Error('Document not found.'), { status: 404 }); return { fileName: document.fileName, mimeType: document.mimeType, fileDataBase64: document.fileDataBase64 }; }
  if (route === '/reports/operational') return {
    jobs, invoices: invoices.map((invoice) => { const notes = invoiceAdjustments.filter(note => note.invoiceId === invoice.id); const adjustedTotal = Math.max(0, Number(invoice.totalAmountBdt || 0) - notes.filter(note => note.noteType === 'Credit Note').reduce((sum, note) => sum + Number(note.amountBdt), 0) + notes.filter(note => note.noteType === 'Debit Note').reduce((sum, note) => sum + Number(note.amountBdt), 0)); return { ...invoice, adjustedTotalBdt: adjustedTotal.toFixed(2), dueAmountBdt: invoice.invoiceType === 'Proforma Invoice' ? '0.00' : Math.max(0, adjustedTotal - Number(invoice.paidAmountBdt || 0)).toFixed(2) }; }), collections: invoices.flatMap((invoice) => (invoice.payments || []).map((payment: DemoRow) => ({ ...payment, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, clientId: invoice.clientId, clientName: invoice.clientName }))),
    customs: declarations, supplierBills, ledger: demoLedgerEntries.filter((entry) => entry.voucherStatus !== 'Draft'),
    hrRecords: workspaceRecords.filter((row) => row.moduleKey === 'Performance & Task Tracking'), clients, financialYearStart: company.financialYearStart,
  };

  if (route === '/auth/me') return { ...demoSession, company };
  if (route === '/dashboard') return {
    kpis: { totalJobs: 2, importJobs: 1, exportJobs: 1, activeJobs: 2, pendingClearance: 1, releasedOrDelivered: 1, activeClients: 3, totalUsers: 1, totalServiceRevenueBdt: 243000, totalDirectCostsBdt: 68000, netProfitBdt: 175000, totalRecoverableBdt: 2154500, totalReceivablesBdt: 1330000, totalAdvancesBdt: 540000 },
    statusDistribution: [{ status: 'Customs Assessment', count: 1 }, { status: 'Port Release', count: 1 }],
    portDistribution: [{ port: 'Chattogram Port - NCT', count: 1 }, { port: 'Chattogram Port - CCT', count: 1 }],
    jobFinancialChart: jobs.map((job) => ({ jobNumber: job.jobNumber, revenue: job.profit.serviceRevenueBdt, directCost: job.profit.directCostsBdt, netProfit: job.profit.netProfitBdt })),
    upcomingDeadlines: jobs.filter((job) => job.etaDate).map((job) => ({ jobNumber: job.jobNumber, jobType: job.jobType, clientName: job.clientName, status: job.status, etaDate: job.etaDate })),
    topOutstandingClients: clients.filter((client) => Number(client.outstandingBalanceBdt) > 0).sort((a, b) => Number(b.outstandingBalanceBdt) - Number(a.outstandingBalanceBdt)).slice(0, 5).map((client) => ({ id: client.id, companyName: client.companyName, outstandingBalanceBdt: Number(client.outstandingBalanceBdt), advanceBalanceBdt: Number(client.advanceBalanceBdt) })),
    recentJobs: jobs.map(({ id, jobNumber, jobType, clientName, portName, status, serviceRevenueBdt, etaDate }) => ({ id, jobNumber, jobType, clientName, portName, status, serviceRevenueBdt, etaDate })),
  };
  if (route === '/clients') {
    let rows = [...clients];
    const search = (url.searchParams.get('search') || '').toLowerCase();
    const category = url.searchParams.get('category');
    if (search) rows = rows.filter((row) => `${row.clientCode} ${row.companyName} ${row.contactPerson}`.toLowerCase().includes(search));
    if (category && category !== 'all') rows = rows.filter((row) => row.category === category);
    return { clients: rows };
  }
  if (route === '/jobs') {
    let rows = [...jobs];
    const search = (url.searchParams.get('search') || '').toLowerCase();
    const type = url.searchParams.get('jobType');
    const status = url.searchParams.get('status');
    if (search) rows = rows.filter((row) => `${row.jobNumber} ${row.clientName} ${row.blNumber}`.toLowerCase().includes(search));
    if (type && type !== 'all') rows = rows.filter((row) => row.jobType === type);
    if (status && status !== 'all') rows = rows.filter((row) => row.status === status);
    return { jobs: rows };
  }
  const clientSummaryMatch = route.match(/^\/clients\/(\d+)\/summary$/);
  if (clientSummaryMatch && method === 'GET') {
    const client = clients.find((row) => row.id === Number(clientSummaryMatch[1]));
    if (!client) throw Object.assign(new Error('Client not found.'), { status: 404 });
    const clientJobs = jobs.filter((job) => job.clientId === client.id);
    const clientInvoices = invoices.filter((invoice) => invoice.clientId === client.id);
    const clientReceipts = clientInvoices.flatMap((invoice) => (invoice.payments || []).map((payment: DemoRow, index: number) => ({ ...payment, id: `${invoice.id}-${index}`, invoiceNumber: invoice.invoiceNumber })));
    const clientAdjustments = invoiceAdjustments.filter(note => clientInvoices.some(invoice => invoice.id === note.invoiceId));
    const due = (invoice: DemoRow) => { const notes = clientAdjustments.filter(note => note.invoiceId === invoice.id); return Math.max(0, Number(invoice.totalAmountBdt || 0) - notes.filter(note => note.noteType === 'Credit Note').reduce((sum, note) => sum + Number(note.amountBdt), 0) + notes.filter(note => note.noteType === 'Debit Note').reduce((sum, note) => sum + Number(note.amountBdt), 0) - Number(invoice.paidAmountBdt || 0)); };
    return { client, shipments: clientJobs, invoices: clientInvoices.map((invoice) => ({ ...invoice, dueAmountBdt: due(invoice), creditNoteTotalBdt: clientAdjustments.filter(note => note.invoiceId === invoice.id && note.noteType === 'Credit Note').reduce((sum, note) => sum + Number(note.amountBdt), 0), debitNoteTotalBdt: clientAdjustments.filter(note => note.invoiceId === invoice.id && note.noteType === 'Debit Note').reduce((sum, note) => sum + Number(note.amountBdt), 0) })), receipts: clientReceipts, adjustments: clientAdjustments, summary: { shipmentCount: clientJobs.length, invoiceCount: clientInvoices.filter((invoice) => invoice.invoiceType !== 'Proforma Invoice').length, receivableBdt: clientInvoices.reduce((sum, invoice) => sum + due(invoice), 0), collectedBdt: clientInvoices.reduce((sum, invoice) => sum + Number(invoice.paidAmountBdt || 0), 0) } };
  }
  const historyMatch = route.match(/^\/jobs\/(\d+)\/history$/);
  if (historyMatch) return { history: [{ id: 1, stepNumber: 1, statusLabel: 'Job Opened', remarks: 'Demo workflow record.', changedByEmail: demoSession.user.email, createdAt: '2026-12-01T08:00:00.000Z' }] };
  if (route === '/customs') return { declarations };
  if (route === '/port') return { containers };
  if (route === '/transport') return { trips };
  if (route === '/invoices') return { invoices };
  if (route === '/invoices/adjustments') return { adjustments: invoiceAdjustments };
  if (route === '/bills') return { bills: supplierBills };
  if (route === '/vendors') return { vendors: vendors.map((vendor) => {
    const linked = supplierBills.filter((bill) => Number(bill.vendorId) === vendor.id || (!bill.vendorId && String(bill.supplierName).toLowerCase() === String(vendor.companyName).toLowerCase()));
    const billed = linked.reduce((sum, bill) => sum + Number(bill.totalAmountBdt || 0), 0);
    const paid = linked.reduce((sum, bill) => sum + Number(bill.paidAmountBdt || 0), 0);
    return { ...vendor, billCount: linked.length, totalBilledBdt: billed.toFixed(2), totalPaidBdt: paid.toFixed(2), outstandingBdt: (billed - paid).toFixed(2) };
  }) };
  const vendorLedgerMatch = route.match(/^\/vendors\/(\d+)\/ledger$/);
  if (vendorLedgerMatch) {
    const vendor = vendors.find((row) => row.id === Number(vendorLedgerMatch[1]));
    if (!vendor) throw Object.assign(new Error('Vendor not found.'), { status: 404 });
    const linked = supplierBills.filter((bill) => Number(bill.vendorId) === vendor.id || (!bill.vendorId && String(bill.supplierName).toLowerCase() === String(vendor.companyName).toLowerCase()));
    const billedBdt = linked.reduce((sum, bill) => sum + Number(bill.totalAmountBdt || 0), 0);
    const paidBdt = linked.reduce((sum, bill) => sum + Number(bill.paidAmountBdt || 0), 0);
    return { vendor, bills: linked, summary: { billCount: linked.length, billedBdt, paidBdt, outstandingBdt: billedBdt - paidBdt } };
  }
  if (route === '/accounting/ledger') {
    const code = url.searchParams.get('accountCode') || '';
    const from = url.searchParams.get('fromDate') || '';
    const to = url.searchParams.get('toDate') || '';
    const matches = demoLedgerEntries.filter((entry) => entry.accountCode === code && (!to || entry.voucherDate <= to));
    const opening = matches.filter((entry) => from && entry.voucherDate < from).reduce((sum, entry) => sum + Number(entry.debitBdt) - Number(entry.creditBdt), 0);
    let balance = opening;
    const entries: DemoRow[] = matches.filter((entry) => !from || entry.voucherDate >= from).sort((a, b) => a.voucherDate.localeCompare(b.voucherDate) || a.voucherId - b.voucherId).map((entry) => ({ ...entry, runningBalanceBdt: (balance += Number(entry.debitBdt) - Number(entry.creditBdt)) }));
    return { accountCode: code, accountName: entries[0]?.accountName || matches[0]?.accountName || '', fromDate: from, toDate: to,
      openingBalanceBdt: Number(opening.toFixed(2)), debitBdt: entries.reduce((sum, row) => sum + Number(row.debitBdt), 0),
      creditBdt: entries.reduce((sum, row) => sum + Number(row.creditBdt), 0), closingBalanceBdt: Number(balance.toFixed(2)), entries };
  }
  if (route === '/accounting/vouchers') {
    const accountMap = new Map<string, { accountCode: string; accountName: string; debitBdt: number; creditBdt: number }>();
    demoLedgerEntries.forEach((entry) => {
      const current = accountMap.get(entry.accountCode) || { accountCode: entry.accountCode, accountName: entry.accountName, debitBdt: 0, creditBdt: 0 };
      current.debitBdt += Number(entry.debitBdt); current.creditBdt += Number(entry.creditBdt); accountMap.set(entry.accountCode, current);
    });
    const trialBalance = Array.from(accountMap.values());
    return { vouchers: demoVouchers, trialBalance, totals: { debitBdt: trialBalance.reduce((sum, row) => sum + row.debitBdt, 0), creditBdt: trialBalance.reduce((sum, row) => sum + row.creditBdt, 0), balanced: true } };
  }
  if (route === '/company') return { company };
  if (route === '/users') return { users: [{ id: -1, email: demoSession.user.email, fullName: demoSession.user.fullName, phone: '', designation: demoSession.user.designation, isSuperAdmin: false, status: 'active', failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: null, roles: demoSession.roles }] };
  if (route === '/users/login-history') return { sessions: [{ id: 1, userId: -1, fullName: demoSession.user.fullName, email: demoSession.user.email, authProvider: 'demo', ipAddress: 'Not recorded in demo', userAgent: 'Demo workspace', createdAt: '2026-12-01T08:00:00.000Z', expiresAt: '2026-12-01T16:00:00.000Z', revokedAt: null }] };
  if (route === '/roles') return { roles: [{ id: -1, slug: 'sandbox_operator', name: 'Sandbox Demo Operator', description: 'Session-only demo changes.', permissions: demoSession.permissions }], permissionsCatalog: demoSession.permissions.map((code, id) => { const [module, action] = code.split(':'); return { id, module, action, code }; }) };
  if (route === '/audit-logs') return { logs: [{ id: 1, tenantId: 1, userEmail: demoSession.user.email, action: 'DEMO_DATA', module: 'demo', resourceType: 'workspace', resourceId: 'demo', ipAddress: '', details: { note: 'Synthetic demonstration record.' }, createdAt: '2026-12-01T08:00:00.000Z' }] };

  throw Object.assign(new Error(`Demo data is not configured for ${route}.`), { status: 404 });
}

