import { eq, sql } from 'drizzle-orm';
import { db, insertAndFetch } from './index.ts';
import {
  auditLogs,
  clients,
  companies,
  customsDeclarations,
  invoices,
  jobs,
  jobStatusHistory,
  journalEntries,
  journalVouchers,
  permissions,
  portContainers,
  rolePermissions,
  roles,
  subscriptionPlans,
  tenantSubscriptions,
  tenants,
  transportTrips,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

const MODULES = [
  'saas',
  'company',
  'users',
  'roles',
  'clients',
  'jobs',
  'customs',
  'billing',
  'accounting',
  'reports',
  'audit',
] as const;

const ACTIONS = [
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'post',
  'cancel',
  'export',
  'print',
] as const;

const SYSTEM_ROLES: { slug: string; name: string; description: string; allow: (m: string, a: string) => boolean }[] = [
  {
    slug: 'super_admin',
    name: 'Super Admin',
    description: 'Platform-wide SaaS administrator with cross-tenant management privileges.',
    allow: () => true,
  },
  {
    slug: 'company_admin',
    name: 'Company Admin',
    description: 'Full administrative control over their own C&F company workspace.',
    allow: (m) => m !== 'saas',
  },
  {
    slug: 'operations_manager',
    name: 'Operations Manager',
    description: 'Manages import/export jobs, clients, customs milestones, and operational approvals.',
    allow: (m, a) =>
      ['clients', 'jobs', 'customs', 'reports'].includes(m) ||
      (m === 'company' && a === 'view') ||
      (m === 'users' && a === 'view'),
  },
  {
    slug: 'cnf_operator',
    name: 'C&F Operator',
    description: 'Creates and updates daily import/export job operations and container tracking.',
    allow: (m, a) =>
      (['jobs', 'clients', 'customs'].includes(m) && ['view', 'create', 'edit', 'print'].includes(a)) ||
      (m === 'reports' && a === 'view'),
  },
  {
    slug: 'documentation_officer',
    name: 'Documentation Officer',
    description: 'Handles LC, Commercial Invoice, Packing List, B/L, and document checklists.',
    allow: (m, a) =>
      (['jobs', 'clients'].includes(m) && ['view', 'create', 'edit', 'print'].includes(a)) ||
      (m === 'customs' && ['view', 'edit'].includes(a)),
  },
  {
    slug: 'customs_officer',
    name: 'Customs Officer',
    description: 'Tracks Bill of Entry, HS Codes, assessments, duty payments, and release orders.',
    allow: (m, a) =>
      (m === 'customs' && ['view', 'create', 'edit', 'approve', 'print'].includes(a)) ||
      (m === 'jobs' && ['view', 'edit', 'print'].includes(a)) ||
      (m === 'clients' && a === 'view'),
  },
  {
    slug: 'accountant',
    name: 'Accountant',
    description: 'Manages invoices, money receipts, expense entries, and journal vouchers.',
    allow: (m, a) =>
      (['billing', 'accounting', 'reports'].includes(m) && ['view', 'create', 'edit', 'print', 'export'].includes(a)) ||
      (['clients', 'jobs'].includes(m) && a === 'view'),
  },
  {
    slug: 'finance_manager',
    name: 'Finance Manager',
    description: 'Approves and posts vouchers, oversees receivables, payables, and job profitability.',
    allow: (m) => ['billing', 'accounting', 'reports', 'clients', 'jobs', 'audit'].includes(m),
  },
  {
    slug: 'transport_manager',
    name: 'Transport Manager',
    description: 'Coordinates Chattogram port container pickup, vehicles, drivers, and delivery challans.',
    allow: (m, a) =>
      (m === 'jobs' && ['view', 'edit', 'print'].includes(a)) ||
      (m === 'clients' && a === 'view'),
  },
  {
    slug: 'hr_manager',
    name: 'HR Manager',
    description: 'Manages company personnel, attendance, leave requests, and payroll structures.',
    allow: (m, a) =>
      (m === 'users' && ['view', 'create', 'edit'].includes(a)) ||
      (m === 'company' && a === 'view') ||
      (m === 'reports' && ['view', 'export'].includes(a)),
  },
  {
    slug: 'auditor',
    name: 'Auditor',
    description: 'Read-only financial, operational, and security audit trail review and export.',
    allow: (m, a) => m !== 'saas' && ['view', 'export', 'print'].includes(a),
  },
  {
    slug: 'read_only',
    name: 'Read-only User',
    description: 'View-only access to assigned company dashboards, clients, and job registers.',
    allow: (m, a) => ['clients', 'jobs', 'customs', 'reports'].includes(m) && a === 'view',
  },
];

async function runSeed(): Promise<void> {
  // 1. Seed Subscription Plans (idempotent)
  const planDefinitions = [
    {
      code: 'basic',
      name: 'Basic',
      description: 'For independent C&F agents starting digital operations.',
      monthlyPriceBdt: '4500.00',
      annualPriceBdt: '48000.00',
      maxUsers: 5,
      maxJobs: 120,
      storageQuotaMb: 2048,
      documentUploadLimit: 500,
      durationDays: 30,
      enabledModules: ['company', 'clients', 'jobs', 'customs', 'billing'],
    },
    {
      code: 'standard',
      name: 'Standard',
      description: 'For growing Chattogram & Dhaka clearing agencies.',
      monthlyPriceBdt: '9500.00',
      annualPriceBdt: '102000.00',
      maxUsers: 15,
      maxJobs: 500,
      storageQuotaMb: 10240,
      documentUploadLimit: 2500,
      durationDays: 30,
      enabledModules: ['company', 'clients', 'jobs', 'customs', 'transport', 'billing', 'accounting', 'reports'],
    },
    {
      code: 'professional',
      name: 'Professional',
      description: 'Full multi-port C&F ERP with double-entry accounting & costing.',
      monthlyPriceBdt: '18500.00',
      annualPriceBdt: '198000.00',
      maxUsers: 40,
      maxJobs: 2000,
      storageQuotaMb: 51200,
      documentUploadLimit: 10000,
      durationDays: 30,
      enabledModules: ['company', 'clients', 'jobs', 'customs', 'shipping', 'transport', 'documents', 'billing', 'accounting', 'hr', 'reports', 'audit'],
    },
    {
      code: 'enterprise',
      name: 'Enterprise',
      description: 'High-volume corporate C&F groups across all seaports, ICDs, and airports.',
      monthlyPriceBdt: '35000.00',
      annualPriceBdt: '378000.00',
      maxUsers: 200,
      maxJobs: 25000,
      storageQuotaMb: 204800,
      documentUploadLimit: 100000,
      durationDays: 30,
      enabledModules: ['company', 'clients', 'jobs', 'customs', 'shipping', 'transport', 'documents', 'billing', 'accounting', 'hr', 'reports', 'audit'],
    },
  ];

  for (const plan of planDefinitions) {
      await db.insert(subscriptionPlans).values(plan).onDuplicateKeyUpdate({ set: { code: sql`code` } });
  }

  // 2. Seed Granular Permissions Catalog
  const permEntries: { module: string; action: string; code: string; description: string }[] = [];
  for (const mod of MODULES) {
    for (const act of ACTIONS) {
      permEntries.push({
        module: mod,
        action: act,
        code: `${mod}:${act}`,
        description: `Allow ${act} operations in ${mod}`,
      });
    }
  }

  for (const perm of permEntries) {
      await db.insert(permissions).values(perm).onDuplicateKeyUpdate({ set: { code: sql`code` } });
  }

  const allPerms = await db.select().from(permissions);
  const existingRoles = await db.select().from(roles);
  const existingSlugs = new Set(existingRoles.map((r) => r.slug));

  for (const rDef of SYSTEM_ROLES) {
    if (!existingSlugs.has(rDef.slug)) {
      const [insertedRole] = await insertAndFetch(db, roles, {
          tenantId: null,
          slug: rDef.slug,
          name: rDef.name,
          description: rDef.description,
          isSystem: true,
        });

      const matchingPerms = allPerms.filter((p) => rDef.allow(p.module, p.action));
      if (matchingPerms.length > 0) {
        await db
          .insert(rolePermissions)
          .values(
            matchingPerms.map((p) => ({
              roleId: insertedRole.id,
              permissionId: p.id,
            }))
          )
          .onDuplicateKeyUpdate({ set: { roleId: sql`role_id` } });
      }
    }
  }

  // Production may initialize only global catalogs. Never create sample companies,
  // people, shipments, or finance rows in a customer database.
  if (process.env.NODE_ENV === 'production') return;

  // 3. Seed 2 Realistic Bangladesh C&F Company Tenants (development/demo only)
  const existingTenants = await db.select({ id: tenants.id }).from(tenants).limit(1);
  if (existingTenants.length > 0) {
    await seedExtendedModules();
    return;
  }

  const allPlans = await db.select().from(subscriptionPlans);
  const proPlan = allPlans.find((p) => p.code === 'professional') || allPlans[0];
  const stdPlan = allPlans.find((p) => p.code === 'standard') || allPlans[0];

  const oneYearFromNow = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
  const thirtyDaysFromNow = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  // Tenant 1: Bengal Maritime C&F Ltd.
  const [tenant1] = await insertAndFetch(db, tenants, {
      companyCode: 'BMCF-001',
      name: 'Bengal Maritime C&F Ltd.',
      tradeName: 'Bengal Maritime Logistics',
      email: 'ops@bengalmaritime-cnf.com.bd',
      phone: '+880 31-2514890',
      status: 'active',
      planId: proPlan.id,
      subscriptionExpiresAt: oneYearFromNow,
      timezone: 'Asia/Dhaka',
      baseCurrency: 'BDT',
    });

  await db.insert(tenantSubscriptions).values({
    tenantId: tenant1.id,
    planId: proPlan.id,
    status: 'active',
    billingCycle: 'annual',
    amountBdt: proPlan.annualPriceBdt,
    expiresAt: oneYearFromNow,
    paymentRef: 'SSL-BD-2026-88412',
  });

  await db.insert(companies).values({
    tenantId: tenant1.id,
    registeredName: 'Bengal Maritime C&F Ltd.',
    tradeName: 'Bengal Maritime Clearing & Forwarding',
    address: 'House 42, Agrabad Commercial Area, Chattogram 4100, Bangladesh',
    city: 'Chattogram',
    phone: '+880 31-2514890',
    email: 'ops@bengalmaritime-cnf.com.bd',
    website: 'https://bengalmaritime-cnf.com.bd',
    tradeLicenseNo: 'TRAD/CHTG/0048291/2025',
    binNumber: '001849203-0503',
    tinNumber: '592840192834',
    cnfLicenseNo: 'AIN-301980412 (Chattogram Customs)',
    customsRegRef: 'CHC-REG-2018-0412',
    authorizedPerson: 'Md. Rafiqul Islam Chowdhury',
    bankName: 'Eastern Bank PLC',
    bankBranch: 'Agrabad Branch, Chattogram',
    bankAccountNo: '1041070294812',
    bankRoutingNo: '095150132',
    financialYearStart: '07-01',
    invoicePrefix: 'BMCF-INV-',
    jobPrefixImport: 'CTG-IMP-',
    jobPrefixExport: 'CTG-EXP-',
    defaultCurrency: 'BDT',
  });

  const t1Clients = await insertAndFetch(db, clients, [
      {
        tenantId: tenant1.id,
        clientCode: 'CL-1001',
        companyName: 'Chattogram Steel Re-Rolling Mills Ltd.',
        category: 'Importer',
        contactPerson: 'Engr. Kamrul Hasan',
        phone: '+880 1711-842910',
        email: 'imports@csrm-bd.com',
        address: 'Nasirabad Industrial Area, Chattogram',
        binNumber: '000918273-0501',
        tinNumber: '482910384712',
        tradeLicenseNo: 'TRAD/CHTG/0011294',
        bankInfo: 'Prime Bank PLC - Jubilee Road Branch',
        creditLimitBdt: '2500000.00',
        outstandingBalanceBdt: '485000.00',
        advanceBalanceBdt: '150000.00',
        paymentTermsDays: 30,
        followUpNotes: 'Priority importer for billet and scrap shipments at NCT.',
        status: 'active',
      },
      {
        tenantId: tenant1.id,
        clientCode: 'CL-1002',
        companyName: 'Apex Knitwear & Apparels Exports Ltd.',
        category: 'Importer & Exporter',
        contactPerson: 'Farzana Yasmin',
        phone: '+880 1819-332014',
        email: 'commercial@apexknit-bd.com',
        address: 'CEPZ Sector 4, Halishahar, Chattogram',
        binNumber: '002491028-0504',
        tinNumber: '771829304125',
        tradeLicenseNo: 'CEPZ/IND/2020-819',
        bankInfo: 'HSBC Bangladesh - Agrabad Branch',
        creditLimitBdt: '4000000.00',
        outstandingBalanceBdt: '620000.00',
        advanceBalanceBdt: '300000.00',
        paymentTermsDays: 45,
        followUpNotes: 'Weekly EU garment export containers + knit fabric back-to-back LC imports.',
        status: 'active',
      },
      {
        tenantId: tenant1.id,
        clientCode: 'CL-1003',
        companyName: 'Padma Agro Machinery Corporation',
        category: 'Importer',
        contactPerson: 'Tariqul Alam',
        phone: '+880 1912-667421',
        email: 'procurement@padmaagro.com.bd',
        address: 'Tejgaon Industrial Area, Dhaka 1208',
        binNumber: '003194827-0202',
        tinNumber: '662910482711',
        tradeLicenseNo: 'TRAD/DNCC/0094812',
        bankInfo: 'City Bank PLC - Gulshan Corporate Branch',
        creditLimitBdt: '1800000.00',
        outstandingBalanceBdt: '215000.00',
        advanceBalanceBdt: '75000.00',
        paymentTermsDays: 21,
        followUpNotes: 'Capital machinery SRO exemptions require pre-arrival doc audit.',
        status: 'active',
      },
      {
        tenantId: tenant1.id,
        clientCode: 'CL-1004',
        companyName: 'Karnaphuli Pharma Industries PLC',
        category: 'Corporate Client',
        contactPerson: 'Dr. Shahriar Kabir',
        phone: '+880 1713-550912',
        email: 'supplychain@kpharma-bd.com',
        address: 'Kalurghat Heavy Industrial Area, Chattogram',
        binNumber: '001129485-0505',
        tinNumber: '882910472610',
        tradeLicenseNo: 'TRAD/CHTG/0039102',
        bankInfo: 'Standard Chartered Bank - Chattogram',
        creditLimitBdt: '5000000.00',
        outstandingBalanceBdt: '190000.00',
        advanceBalanceBdt: '420000.00',
        paymentTermsDays: 30,
        followUpNotes: 'Temperature-sensitive API consignments via HSIA Dhaka & Chattogram Port.',
        status: 'active',
      },
    ]);

  await db.insert(jobs).values([
    {
      tenantId: tenant1.id,
      jobNumber: 'CTG-IMP-2026-0101',
      jobType: 'Import',
      clientId: t1Clients[0].id,
      portName: 'Chattogram Port',
      customsHouse: 'Custom House Chattogram',
      lcNumber: 'LC-095126010482',
      blNumber: 'MAEU260948112',
      beNumber: 'C-1849201',
      vesselName: 'MV MAERSK DHAKA',
      voyageNo: 'V-412E',
      containerNumber: 'MSKU9048217 (40ft HC)',
      hsCode: '7204.49.00',
      goodsDescription: 'HMS 1&2 Heavy Melting Steel Scrap (26.4 MT)',
      invoiceCurrency: 'USD',
      invoiceValue: '148500.00',
      exchangeRate: '119.5000',
      serviceRevenueBdt: '145000.00',
      recoverableExpensesBdt: '1842500.00',
      directCostsBdt: '42000.00',
      status: 'Customs Assessment',
      etaDate: '2026-12-03',
      remarks: 'Assessment query cleared; waiting for final duty payment challan.',
    },
    {
      tenantId: tenant1.id,
      jobNumber: 'CTG-EXP-2026-0102',
      jobType: 'Export',
      clientId: t1Clients[1].id,
      portName: 'Chattogram Port',
      customsHouse: 'Custom House Chattogram',
      lcNumber: 'EXP-LC-EU-88410',
      blNumber: 'HLCUCTG2611842',
      beNumber: 'X-992841',
      vesselName: 'MV KOTA MAKMUR',
      voyageNo: 'V-209S',
      containerNumber: 'HLXU8129402 (40ft HC)',
      hsCode: '6109.10.00',
      goodsDescription: '100% Cotton Knitted T-Shirts — 48,000 PCS to Hamburg',
      invoiceCurrency: 'USD',
      invoiceValue: '216000.00',
      exchangeRate: '119.2000',
      serviceRevenueBdt: '98000.00',
      recoverableExpensesBdt: '312000.00',
      directCostsBdt: '28500.00',
      status: 'Port Release',
      etaDate: '2026-12-02',
      remarks: 'Stuffing completed at Esack Brothers ICD; gated in at NCT.',
    },
    {
      tenantId: tenant1.id,
      jobNumber: 'CTG-IMP-2026-0103',
      jobType: 'Import',
      clientId: t1Clients[2].id,
      portName: 'Chattogram Port',
      customsHouse: 'Custom House Chattogram',
      lcNumber: 'LC-04122608819',
      blNumber: 'CMDUCN2691044',
      beNumber: 'C-1851042',
      vesselName: 'MV CMA CGM BENGAL',
      voyageNo: 'V-118W',
      containerNumber: 'CMAU5529104 (20ft GP)',
      hsCode: '8433.51.00',
      goodsDescription: 'Combine Harvester Agricultural Machinery (2 Units)',
      invoiceCurrency: 'USD',
      invoiceValue: '86400.00',
      exchangeRate: '119.5000',
      serviceRevenueBdt: '112000.00',
      recoverableExpensesBdt: '645000.00',
      directCostsBdt: '31000.00',
      status: 'Duty Paid',
      etaDate: '2026-11-29',
      remarks: 'Sonali Bank e-Payment completed; DO collected from shipping agent.',
    },
    {
      tenantId: tenant1.id,
      jobNumber: 'CTG-IMP-2026-0104',
      jobType: 'Import',
      clientId: t1Clients[3].id,
      portName: 'Hazrat Shahjalal Int. Airport (Dhaka)',
      customsHouse: 'Custom House Dhaka',
      lcNumber: 'LC-SCB-2607741',
      blNumber: 'AWB-176-94820114',
      beNumber: 'C-2049182',
      vesselName: 'EK-582 AIR CARGO',
      voyageNo: 'FLT-582',
      containerNumber: 'ULD-AKE-48120',
      hsCode: '2941.90.00',
      goodsDescription: 'Pharmaceutical API Cold-Chain Raw Materials (420 KG)',
      invoiceCurrency: 'EUR',
      invoiceValue: '64200.00',
      exchangeRate: '129.8000',
      serviceRevenueBdt: '85000.00',
      recoverableExpensesBdt: '490000.00',
      directCostsBdt: '21500.00',
      status: 'Delivered',
      etaDate: '2026-11-25',
      remarks: 'Released from cold storage and delivered to Kalurghat plant.',
    },
    {
      tenantId: tenant1.id,
      jobNumber: 'CTG-IMP-2026-0105',
      jobType: 'Import',
      clientId: t1Clients[1].id,
      portName: 'Chattogram Port',
      customsHouse: 'Custom House Chattogram',
      lcNumber: 'BTB-LC-HSBC-4429',
      blNumber: 'OOLU269184721',
      beNumber: 'C-1853990',
      vesselName: 'MV OOCL SINGAPORE',
      voyageNo: 'V-304E',
      containerNumber: 'OOLU7841290 (40ft HC)',
      hsCode: '5205.23.00',
      goodsDescription: 'Combed Cotton Yarn 30/1 for Bonded Warehouse',
      invoiceCurrency: 'USD',
      invoiceValue: '92500.00',
      exchangeRate: '119.5000',
      serviceRevenueBdt: '76000.00',
      recoverableExpensesBdt: '185000.00',
      directCostsBdt: '19500.00',
      status: 'BE Submitted',
      etaDate: '2026-12-05',
      remarks: 'Bonded warehouse UD verification attached; awaiting appraiser review.',
    },
    {
      tenantId: tenant1.id,
      jobNumber: 'CTG-EXP-2026-0106',
      jobType: 'Export',
      clientId: t1Clients[1].id,
      portName: 'Chattogram Port',
      customsHouse: 'Custom House Chattogram',
      lcNumber: 'EXP-LC-UK-77210',
      blNumber: 'MSCUCTG2601842',
      beNumber: 'X-994120',
      vesselName: 'MV MSC COLOMBO',
      voyageNo: 'V-501W',
      containerNumber: 'MSCU4410982 (40ft HC)',
      hsCode: '6203.42.00',
      goodsDescription: 'Men Woven Denim Trousers — 32,000 PCS to Felixstowe',
      invoiceCurrency: 'USD',
      invoiceValue: '256000.00',
      exchangeRate: '119.2000',
      serviceRevenueBdt: '105000.00',
      recoverableExpensesBdt: '295000.00',
      directCostsBdt: '27000.00',
      status: 'Delivered',
      etaDate: '2026-11-22',
      remarks: 'Vessel sailed on schedule; original B/L handed to client.',
    },
  ]);

  // Tenant 2: Karnaphuli Logistics & C&F Agents (Independent Isolated Tenant!)
  const [tenant2] = await insertAndFetch(db, tenants, {
      companyCode: 'KLCF-002',
      name: 'Karnaphuli Logistics & C&F Agents',
      tradeName: 'Karnaphuli C&F Services',
      email: 'desk@karnaphulicnf.com.bd',
      phone: '+880 31-720411',
      status: 'trial',
      planId: stdPlan.id,
      trialEndsAt: thirtyDaysFromNow,
      subscriptionExpiresAt: thirtyDaysFromNow,
      timezone: 'Asia/Dhaka',
      baseCurrency: 'BDT',
    });

  await db.insert(tenantSubscriptions).values({
    tenantId: tenant2.id,
    planId: stdPlan.id,
    status: 'trial',
    billingCycle: 'monthly',
    amountBdt: '0.00',
    expiresAt: thirtyDaysFromNow,
    paymentRef: 'TRIAL-30D-INIT',
  });

  await db.insert(companies).values({
    tenantId: tenant2.id,
    registeredName: 'Karnaphuli Logistics & C&F Agents',
    tradeName: 'Karnaphuli C&F',
    address: '88 Strand Road, Majhirghat, Chattogram 4000, Bangladesh',
    city: 'Chattogram',
    phone: '+880 31-720411',
    email: 'desk@karnaphulicnf.com.bd',
    tradeLicenseNo: 'TRAD/CHTG/0078122/2025',
    binNumber: '004910283-0502',
    tinNumber: '339102948172',
    cnfLicenseNo: 'AIN-301992104 (Chattogram Customs)',
    customsRegRef: 'CHC-REG-2021-1094',
    authorizedPerson: 'Nizam Uddin Ahmed',
    bankName: 'Dutch-Bangla Bank PLC',
    bankBranch: 'Khatunganj Branch, Chattogram',
    bankAccountNo: '1151100048291',
    bankRoutingNo: '090152831',
    financialYearStart: '07-01',
    invoicePrefix: 'KLCF-INV-',
    jobPrefixImport: 'KL-IMP-',
    jobPrefixExport: 'KL-EXP-',
    defaultCurrency: 'BDT',
  });

  const t2Clients = await insertAndFetch(db, clients, [
      {
        tenantId: tenant2.id,
        clientCode: 'KL-C01',
        companyName: 'Bay Textile Spinning Mills Ltd.',
        category: 'Importer',
        contactPerson: 'Mahmudul Haque',
        phone: '+880 1715-209381',
        email: 'import@baytextile.com.bd',
        address: 'Sitakunda, Chattogram',
        binNumber: '005819204-0509',
        tinNumber: '918273645102',
        creditLimitBdt: '1500000.00',
        outstandingBalanceBdt: '140000.00',
        advanceBalanceBdt: '50000.00',
        paymentTermsDays: 30,
        status: 'active',
      },
      {
        tenantId: tenant2.id,
        clientCode: 'KL-C02',
        companyName: 'Sylhet Valley Tea Exporters Ltd.',
        category: 'Exporter',
        contactPerson: 'Rezaul Karim',
        phone: '+880 1817-904122',
        email: 'export@sylhettea-bd.com',
        address: 'Zindabazar, Sylhet',
        binNumber: '006192837-0801',
        tinNumber: '281930481722',
        creditLimitBdt: '900000.00',
        outstandingBalanceBdt: '75000.00',
        advanceBalanceBdt: '25000.00',
        paymentTermsDays: 15,
        status: 'active',
      },
    ]);

  await db.insert(jobs).values([
    {
      tenantId: tenant2.id,
      jobNumber: 'KL-IMP-2026-0001',
      jobType: 'Import',
      clientId: t2Clients[0].id,
      portName: 'Chattogram Port',
      customsHouse: 'Custom House Chattogram',
      lcNumber: 'DBBL-LC-2601948',
      blNumber: 'COSU639182741',
      beNumber: 'C-1844210',
      vesselName: 'MV COSCO CHITTAGONG',
      voyageNo: 'V-088E',
      containerNumber: 'CSNU7192834 (40ft HC)',
      hsCode: '5201.00.00',
      goodsDescription: 'Raw Cotton Bales — West African Origin (24 MT)',
      invoiceCurrency: 'USD',
      invoiceValue: '52800.00',
      exchangeRate: '119.5000',
      serviceRevenueBdt: '68000.00',
      recoverableExpensesBdt: '240000.00',
      directCostsBdt: '18000.00',
      status: 'IGM Filed',
      etaDate: '2026-12-06',
      remarks: 'Isolated tenant 2 consignment — visible only to Karnaphuli Logistics.',
    },
    {
      tenantId: tenant2.id,
      jobNumber: 'KL-EXP-2026-0002',
      jobType: 'Export',
      clientId: t2Clients[1].id,
      portName: 'Chattogram Port',
      customsHouse: 'Custom House Chattogram',
      lcNumber: 'EXP-TEA-2026-19',
      blNumber: 'ONEUCTG269182',
      beNumber: 'X-991048',
      vesselName: 'MV ONE HARMONY',
      voyageNo: 'V-141S',
      containerNumber: 'ONEU3829104 (20ft GP)',
      hsCode: '0902.40.00',
      goodsDescription: 'Black Tea CTC Grade — 12 MT to Dubai Jebel Ali',
      invoiceCurrency: 'USD',
      invoiceValue: '38400.00',
      exchangeRate: '119.2000',
      serviceRevenueBdt: '48000.00',
      recoverableExpensesBdt: '115000.00',
      directCostsBdt: '12500.00',
      status: 'Document Received',
      etaDate: '2026-12-09',
      remarks: 'Phytosanitary certificate verified; scheduling ICD stuffing.',
    },
  ]);

  await db.insert(auditLogs).values({
    tenantId: tenant1.id,
    userEmail: 'system',
    action: 'BOOTSTRAP',
    module: 'saas',
    resourceType: 'platform',
    resourceId: 'init',
    details: { message: 'Initialized ANZ C&F ERP plans, 12 RBAC roles, permissions, and 2 isolated C&F tenants.' },
  });

  await seedExtendedModules();
}

async function seedExtendedModules(): Promise<void> {
  const existingDecl = await db.select({ id: customsDeclarations.id }).from(customsDeclarations).limit(1);
  if (existingDecl.length > 0) return;

  const [t1] = await db.select().from(tenants).where(eq(tenants.companyCode, 'BMCF-001')).limit(1);
  if (!t1) return;

  const t1Jobs = await db.select().from(jobs).where(eq(jobs.tenantId, t1.id));
  if (t1Jobs.length === 0) return;

  const job1 = t1Jobs[0];
  const job2 = t1Jobs[1] || t1Jobs[0];
  const job3 = t1Jobs[2] || t1Jobs[0];

  // Seed M07 Customs Declarations (Manual ASYCUDA World B/E & B/X References)
  await db.insert(customsDeclarations).values([
    {
      tenantId: t1.id,
      jobId: job1.id,
      declarationType: 'Bill of Entry',
      beNumber: job1.beNumber || 'C-1849201',
      beDate: '2026-11-28',
      customsOffice: 'Custom House Chattogram',
      assessmentNumber: 'A-2026-90412',
      hsCode: job1.hsCode || '7204.49.00',
      assessableValueBdt: '17745750.00',
      customsDutyBdt: '887287.50',
      regulatoryDutyBdt: '0.00',
      supplementaryDutyBdt: '0.00',
      vatBdt: '532372.50',
      advanceTaxBdt: '266186.25',
      aitBdt: '156653.75',
      totalDutyTaxBdt: '1842500.00',
      assessmentStatus: 'Assessed',
      paymentChallanRef: 'SONALI-EPAY-881920',
      releaseOrderRef: 'Pending Duty Settlement',
      verificationStatus: 'Verified by Authorized Officer',
      queryRemarks: 'Scrap chemical composition certificate verified by Appraiser Group-4.',
    },
    {
      tenantId: t1.id,
      jobId: job2.id,
      declarationType: 'Bill of Export',
      beNumber: job2.beNumber || 'X-992841',
      beDate: '2026-11-29',
      customsOffice: 'Custom House Chattogram',
      assessmentNumber: 'EX-2026-44102',
      hsCode: job2.hsCode || '6109.10.00',
      assessableValueBdt: '25747200.00',
      customsDutyBdt: '0.00',
      regulatoryDutyBdt: '0.00',
      supplementaryDutyBdt: '0.00',
      vatBdt: '0.00',
      advanceTaxBdt: '0.00',
      aitBdt: '0.00',
      totalDutyTaxBdt: '0.00',
      assessmentStatus: 'Released',
      paymentChallanRef: 'EXEMPT-RMG-EXP',
      releaseOrderRef: 'CHC-EXP-REL-7721',
      verificationStatus: 'Verified by Authorized Officer',
      queryRemarks: '100% Export-oriented RMG consignment cleared at Esack ICD.',
    },
  ]);

  // Seed M08/M09 Port & Shipping Containers (Chattogram Port)
  await db.insert(portContainers).values([
    {
      tenantId: t1.id,
      jobId: job1.id,
      containerNumber: 'MSKU9048217',
      containerSizeType: '40ft HC',
      shippingLine: 'Maersk Bangladesh Ltd.',
      vesselName: 'MV MAERSK DHAKA',
      voyageNo: 'V-412E',
      portName: 'Chattogram Port',
      terminalName: 'New Mooring Container Terminal (NCT)',
      dischargeDate: '2026-11-27',
      deliveryOrderNo: 'DO-MAEU-261190',
      gatePassNo: '',
      portChargesBdt: '48500.00',
      demurrageBdt: '12000.00',
      detentionBdt: '0.00',
      movementStatus: 'At Port Yard',
    },
    {
      tenantId: t1.id,
      jobId: job3.id,
      containerNumber: 'CMAU5529104',
      containerSizeType: '20ft GP',
      shippingLine: 'CMA CGM Bangladesh',
      vesselName: 'MV CMA CGM BENGAL',
      voyageNo: 'V-118W',
      portName: 'Chattogram Port',
      terminalName: 'Chattogram Container Terminal (CCT)',
      dischargeDate: '2026-11-26',
      deliveryOrderNo: 'DO-CMDU-88412',
      gatePassNo: 'CPA-GP-2026-55901',
      portChargesBdt: '32400.00',
      demurrageBdt: '0.00',
      detentionBdt: '0.00',
      movementStatus: 'DO Issued',
    },
  ]);

  // Seed M10 Transport Trips
  await db.insert(transportTrips).values([
    {
      tenantId: t1.id,
      jobId: job3.id,
      challanNumber: 'TR-CH-2026-401',
      transporterName: 'Karnaphuli Prime Mover & Logistics',
      vehicleRegNo: 'CHATTA METRO-U-11-4892',
      driverName: 'Md. Jasim Uddin',
      driverPhone: '+880 1814-290184',
      pickupLocation: 'Chattogram Port CCT Gate-4',
      deliveryLocation: 'Tejgaon Industrial Area, Dhaka',
      tripRentBdt: '34000.00',
      fuelTollExpenseBdt: '6800.00',
      driverExpenseBdt: '2500.00',
      status: 'In Transit',
      dispatchDate: '2026-11-30',
    },
  ]);

  // Seed M13 Client Invoices (Service Revenue strictly separated from Recoverable Disbursements)
  await db.insert(invoices).values([
    {
      tenantId: t1.id,
      invoiceNumber: 'BMCF-INV-2026-0401',
      invoiceType: 'Service Invoice',
      clientId: job1.clientId,
      jobId: job1.id,
      invoiceDate: '2026-11-30',
      dueDate: '2026-12-30',
      serviceAmountBdt: '145000.00',
      recoverableAmountBdt: '1842500.00',
      vatAmountBdt: '21750.00',
      totalAmountBdt: '2009250.00',
      paidAmountBdt: '1500000.00',
      status: 'Partially Paid',
      notes: 'C&F Service Charge + VAT + Recoverable Customs Duty & Port Charges reimbursement.',
    },
    {
      tenantId: t1.id,
      invoiceNumber: 'BMCF-INV-2026-0402',
      invoiceType: 'Service Invoice',
      clientId: job2.clientId,
      jobId: job2.id,
      invoiceDate: '2026-11-29',
      dueDate: '2026-12-29',
      serviceAmountBdt: '98000.00',
      recoverableAmountBdt: '312000.00',
      vatAmountBdt: '14700.00',
      totalAmountBdt: '424700.00',
      paidAmountBdt: '424700.00',
      status: 'Paid',
      notes: 'Export C&F service & ICD stuffing reimbursement settled via EBL bank transfer.',
    },
  ]);

  // Seed M14 Balanced Double-Entry Journal Vouchers (Total Debit == Total Credit)
  const [jv1] = await insertAndFetch(db, journalVouchers, {
      tenantId: t1.id,
      voucherNumber: 'JV-2026-0001',
      voucherType: 'Journal',
      voucherDate: '2026-11-30',
      referenceNo: 'BMCF-INV-2026-0401',
      narration: 'Recognize C&F service revenue & recoverable client disbursement for CTG-IMP-2026-0101',
      totalDebitBdt: '2009250.00',
      totalCreditBdt: '2009250.00',
      status: 'Posted',
    });

  await db.insert(journalEntries).values([
    {
      tenantId: t1.id,
      voucherId: jv1.id,
      accountCode: '1200',
      accountName: 'Accounts Receivable — Clients',
      debitBdt: '2009250.00',
      creditBdt: '0.00',
      lineMemo: 'Client billable invoice BMCF-INV-2026-0401',
    },
    {
      tenantId: t1.id,
      voucherId: jv1.id,
      accountCode: '4010',
      accountName: 'C&F Service Charge Revenue',
      debitBdt: '0.00',
      creditBdt: '145000.00',
      lineMemo: 'Recognized agency service fee',
    },
    {
      tenantId: t1.id,
      voucherId: jv1.id,
      accountCode: '1350',
      accountName: 'Recoverable Client Disbursements (Duty/Port)',
      debitBdt: '0.00',
      creditBdt: '1842500.00',
      lineMemo: 'Reimbursable customs duty & port settlement',
    },
    {
      tenantId: t1.id,
      voucherId: jv1.id,
      accountCode: '2150',
      accountName: 'VAT Output Payable (NBR)',
      debitBdt: '0.00',
      creditBdt: '21750.00',
      lineMemo: '15% VAT on C&F service fee',
    },
  ]);

  await db.insert(jobStatusHistory).values({
    tenantId: t1.id,
    jobId: job1.id,
    stepNumber: 5,
    statusLabel: 'Customs Assessment & Duty',
    remarks: 'Bill of Entry assessed at Custom House Chattogram.',
    changedByEmail: 'system',
  });
}

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      console.error('Database seed failed:', err);
      throw err;
    });
  }
  return seedPromise;
}
