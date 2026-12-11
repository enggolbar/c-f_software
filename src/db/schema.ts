import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  decimal,
  foreignKey,
  index,
  int,
  json,
  longtext,
  mysqlTable,
  text,
  varchar,
  datetime,
  uniqueIndex,
} from 'drizzle-orm/mysql-core';

const serial = (name: string) => int(name).autoincrement();
const timestamp = (name: string) => datetime(name, { mode: 'date', fsp: 3 });

// ============================================================================
// A. SAAS PLATFORM TABLES (M01)
// ============================================================================

export const subscriptionPlans = mysqlTable(
  'subscription_plans',
  {
    id: serial('id').primaryKey(),
    code: varchar('code', { length: 191 }).notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    monthlyPriceBdt: decimal('monthly_price_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    annualPriceBdt: decimal('annual_price_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    maxUsers: int('max_users').notNull().default(5),
    maxJobs: int('max_jobs').notNull().default(100),
    storageQuotaMb: int('storage_quota_mb').notNull().default(1024),
    documentUploadLimit: int('document_upload_limit').notNull().default(500),
    durationDays: int('duration_days').notNull().default(30),
    enabledModules: json('enabled_modules').$type<string[]>().notNull().default([]),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [uniqueIndex('uq_subscription_plans_code').on(table.code)]
);

export const tenants = mysqlTable(
  'tenants',
  {
    id: serial('id').primaryKey(),
    companyCode: varchar('company_code', { length: 191 }).notNull().unique(),
    name: text('name').notNull(),
    tradeName: text('trade_name').notNull().default(''),
    email: varchar('email', { length: 191 }).notNull(),
    phone: text('phone').notNull().default(''),
    status: varchar('status', { length: 191 }).notNull().default('trial'),
    planId: int('plan_id')
      .references(() => subscriptionPlans.id)
      .notNull(),
    trialEndsAt: timestamp('trial_ends_at'),
    subscriptionExpiresAt: timestamp('subscription_expires_at'),
    timezone: text('timezone').notNull().default('Asia/Dhaka'),
    baseCurrency: text('base_currency').notNull().default('BDT'),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [
    uniqueIndex('uq_tenants_company_code').on(table.companyCode),
    index('idx_tenants_status').on(table.status),
  ]
);

export const tenantSubscriptions = mysqlTable(
  'tenant_subscriptions',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    planId: int('plan_id')
      .references(() => subscriptionPlans.id)
      .notNull(),
    status: varchar('status', { length: 191 }).notNull().default('active'),
    billingCycle: text('billing_cycle').notNull().default('monthly'),
    amountBdt: decimal('amount_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    startedAt: timestamp('started_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    paymentRef: text('payment_ref').notNull().default(''),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [index('idx_tenant_subscriptions_tenant_status').on(table.tenantId, table.status)]
);

// ============================================================================
// B. IDENTITY, RBAC & SESSION MANAGEMENT (M03)
// ============================================================================

export const roles = mysqlTable(
  'roles',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    slug: varchar('slug', { length: 191 }).notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    isSystem: boolean('is_system').notNull().default(false),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [index('idx_roles_tenant_slug').on(table.tenantId, table.slug)]
);

export const permissions = mysqlTable(
  'permissions',
  {
    id: serial('id').primaryKey(),
    module: text('module').notNull(),
    action: varchar('action', { length: 191 }).notNull(),
    code: varchar('code', { length: 191 }).notNull(),
    description: text('description').notNull().default(''),
  },
  (table) => [uniqueIndex('uq_permissions_code').on(table.code)]
);

export const rolePermissions = mysqlTable(
  'role_permissions',
  {
    id: serial('id').primaryKey(),
    roleId: int('role_id')
      .references(() => roles.id, { onDelete: 'cascade' })
      .notNull(),
    permissionId: int('permission_id')
      .references(() => permissions.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [uniqueIndex('uq_role_permissions_pair').on(table.roleId, table.permissionId)]
);

export const users = mysqlTable(
  'users',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    firebaseUid: varchar('firebase_uid', { length: 191 }).unique(),
    email: varchar('email', { length: 191 }).notNull(),
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull().default(''),
    designation: text('designation').notNull().default(''),
    passwordHash: text('password_hash'),
    isSuperAdmin: boolean('is_super_admin').notNull().default(false),
    status: varchar('status', { length: 191 }).notNull().default('active'),
    failedLoginAttempts: int('failed_login_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until'),
    lastLoginAt: timestamp('last_login_at'),
    preferredLanguage: text('preferred_language').notNull().default('en'),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [
    index('idx_users_tenant_status').on(table.tenantId, table.status),
    uniqueIndex('uq_users_email').on(table.email),
  ]
);

export const userRoles = mysqlTable(
  'user_roles',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    userId: int('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    roleId: int('role_id')
      .references(() => roles.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [
    uniqueIndex('uq_user_roles_pair').on(table.userId, table.roleId),
    index('idx_user_roles_tenant_user').on(table.tenantId, table.userId),
  ]
);

export const loginSessions = mysqlTable(
  'login_sessions',
  {
    id: serial('id').primaryKey(),
    userId: int('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tenantId: int('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 191 }).notNull().unique(),
    authProvider: text('auth_provider').notNull().default('local'),
    ipAddress: text('ip_address').notNull().default(''),
    userAgent: text('user_agent').notNull().default(''),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [index('idx_login_sessions_user_revoked').on(table.userId, table.revokedAt)]
);

// ============================================================================
// C. COMPANY & CLIENT TABLES (M02, M04)
// ============================================================================

export const companies = mysqlTable(
  'companies',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    registeredName: text('registered_name').notNull(),
    tradeName: text('trade_name').notNull().default(''),
    logoUrl: text('logo_url').notNull().default(''),
    address: text('address').notNull().default(''),
    city: text('city').notNull().default('Chattogram'),
    phone: text('phone').notNull().default(''),
    email: varchar('email', { length: 191 }).notNull().default(''),
    website: text('website').notNull().default(''),
    tradeLicenseNo: text('trade_license_no').notNull().default(''),
    binNumber: text('bin_number').notNull().default(''),
    tinNumber: text('tin_number').notNull().default(''),
    cnfLicenseNo: text('cnf_license_no').notNull().default(''),
    customsRegRef: text('customs_reg_ref').notNull().default(''),
    authorizedPerson: text('authorized_person').notNull().default(''),
    bankName: text('bank_name').notNull().default(''),
    bankBranch: text('bank_branch').notNull().default(''),
    bankAccountNo: text('bank_account_no').notNull().default(''),
    bankRoutingNo: text('bank_routing_no').notNull().default(''),
    financialYearStart: text('financial_year_start').notNull().default('07-01'),
    invoicePrefix: text('invoice_prefix').notNull().default('INV-'),
    jobPrefixImport: text('job_prefix_import').notNull().default('IMP-'),
    jobPrefixExport: text('job_prefix_export').notNull().default('EXP-'),
    defaultCurrency: text('default_currency').notNull().default('BDT'),
    updatedBy: int('updated_by').references(() => users.id),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [uniqueIndex('uq_companies_tenant').on(table.tenantId)]
);

export const clients = mysqlTable(
  'clients',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    clientCode: varchar('client_code', { length: 191 }).notNull(),
    companyName: text('company_name').notNull(),
    category: varchar('category', { length: 191 }).notNull().default('Importer'),
    contactPerson: text('contact_person').notNull().default(''),
    phone: text('phone').notNull().default(''),
    email: varchar('email', { length: 191 }).notNull().default(''),
    address: text('address').notNull().default(''),
    binNumber: text('bin_number').notNull().default(''),
    tinNumber: text('tin_number').notNull().default(''),
    ircNumber: text('irc_number').notNull().default(''),
    ercNumber: text('erc_number').notNull().default(''),
    tradeLicenseNo: text('trade_license_no').notNull().default(''),
    bankInfo: text('bank_info').notNull().default(''),
    creditLimitBdt: decimal('credit_limit_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    outstandingBalanceBdt: decimal('outstanding_balance_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    advanceBalanceBdt: decimal('advance_balance_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    paymentTermsDays: int('payment_terms_days').notNull().default(30),
    followUpNotes: text('follow_up_notes').notNull().default(''),
    status: varchar('status', { length: 191 }).notNull().default('active'),
    createdBy: int('created_by').references(() => users.id),
    updatedBy: int('updated_by').references(() => users.id),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [
    uniqueIndex('uq_clients_tenant_code').on(table.tenantId, table.clientCode),
    uniqueIndex('uq_clients_tenant_id').on(table.tenantId, table.id),
    index('idx_clients_tenant_status').on(table.tenantId, table.status),
    index('idx_clients_tenant_category').on(table.tenantId, table.category),
  ]
);

// ============================================================================
// D. IMPORT & EXPORT OPERATIONS (M05, M06)
// ============================================================================

export const jobs = mysqlTable(
  'jobs',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    jobNumber: varchar('job_number', { length: 191 }).notNull(),
    jobType: text('job_type').notNull().default('Import'),
    clientId: int('client_id')
      .references(() => clients.id)
      .notNull(),
    portName: text('port_name').notNull().default('Chattogram Port'),
    customsHouse: text('customs_house').notNull().default('Custom House Chattogram'),
    lcNumber: text('lc_number').notNull().default(''),
    blNumber: text('bl_number').notNull().default(''),
    commercialInvoiceNo: text('commercial_invoice_no').notNull().default(''),
    commercialInvoiceDate: text('commercial_invoice_date').notNull().default(''),
    packingListNo: text('packing_list_no').notNull().default(''),
    lcPaymentTerms: text('lc_payment_terms').notNull().default(''),
    paymentMethod: text('payment_method').notNull().default(''),
    beNumber: text('be_number').notNull().default(''),
    deliveryOrderNo: text('delivery_order_no').notNull().default(''),
    finalDeliveryDate: text('final_delivery_date').notNull().default(''),
    shippingBillNo: text('shipping_bill_no').notNull().default(''),
    leoNumber: text('leo_number').notNull().default(''),
    examinationStatus: text('examination_status').notNull().default('Pending'),
    vesselName: text('vessel_name').notNull().default(''),
    voyageNo: text('voyage_no').notNull().default(''),
    containerNumber: text('container_number').notNull().default(''),
    hsCode: text('hs_code').notNull().default(''),
    goodsDescription: text('goods_description').notNull().default(''),
    invoiceCurrency: text('invoice_currency').notNull().default('USD'),
    invoiceValue: decimal('invoice_value', { precision: 18, scale: 2 }).notNull().default('0.00'),
    exchangeRate: decimal('exchange_rate', { precision: 12, scale: 4 }).notNull().default('119.5000'),
    serviceRevenueBdt: decimal('service_revenue_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    recoverableExpensesBdt: decimal('recoverable_expenses_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    directCostsBdt: decimal('direct_costs_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    status: varchar('status', { length: 191 }).notNull().default('Job Opening & Client Authorization'),
    workflowStep: int('workflow_step').notNull().default(1),
    igmReference: text('igm_reference').notNull().default(''),
    expReference: text('exp_reference').notNull().default(''),
    etaDate: text('eta_date').notNull().default(''),
    assignedUserId: int('assigned_user_id').references(() => users.id),
    remarks: text('remarks').notNull().default(''),
    createdBy: int('created_by').references(() => users.id),
    updatedBy: int('updated_by').references(() => users.id),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [
    uniqueIndex('uq_jobs_tenant_id').on(table.tenantId, table.id),
    uniqueIndex('uq_jobs_tenant_number').on(table.tenantId, table.jobNumber),
    index('idx_jobs_tenant_status').on(table.tenantId, table.status),
    index('idx_jobs_tenant_client').on(table.tenantId, table.clientId),
  ]
);

export const jobStatusHistory = mysqlTable(
  'job_status_history',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    jobId: int('job_id')
      .references(() => jobs.id, { onDelete: 'cascade' })
      .notNull(),
    stepNumber: int('step_number').notNull().default(1),
    statusLabel: text('status_label').notNull(),
    remarks: text('remarks').notNull().default(''),
    changedBy: int('changed_by').references(() => users.id),
    changedByEmail: text('changed_by_email').notNull().default('system'),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [index('idx_job_status_history_tenant_job').on(table.tenantId, table.jobId)]
);

// ============================================================================
// E. CUSTOMS MANAGEMENT (M07 — Manual Reference & Authorized Verification)
// ============================================================================

export const customsDeclarations = mysqlTable(
  'customs_declarations',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    jobId: int('job_id')
      .references(() => jobs.id, { onDelete: 'cascade' })
      .notNull(),
    declarationType: text('declaration_type').notNull().default('Bill of Entry'), // Bill of Entry, Bill of Export
    beNumber: text('be_number').notNull(),
    beDate: text('be_date').notNull().default(''),
    customsOffice: text('customs_office').notNull().default('Custom House Chattogram'),
    assessmentNumber: text('assessment_number').notNull().default(''),
    hsCode: text('hs_code').notNull().default(''),
    assessableValueBdt: decimal('assessable_value_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    customsDutyBdt: decimal('customs_duty_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    regulatoryDutyBdt: decimal('regulatory_duty_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    supplementaryDutyBdt: decimal('supplementary_duty_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    vatBdt: decimal('vat_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    advanceTaxBdt: decimal('advance_tax_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    aitBdt: decimal('ait_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    totalDutyTaxBdt: decimal('total_duty_tax_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    assessmentStatus: varchar('assessment_status', { length: 191 }).notNull().default('Prepared'), // Prepared, Submitted, Queried, Assessed, Duty Paid, Released
    paymentChallanRef: text('payment_challan_ref').notNull().default(''),
    releaseOrderRef: text('release_order_ref').notNull().default(''),
    verificationStatus: text('verification_status').notNull().default('Pending Verification'), // Pending Verification, Verified by Authorized Officer
    queryRemarks: text('query_remarks').notNull().default(''),
    createdBy: int('created_by').references(() => users.id),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [
    index('idx_customs_decl_tenant_job').on(table.tenantId, table.jobId),
    index('idx_customs_decl_tenant_status').on(table.tenantId, table.assessmentStatus),
  ]
);

// ============================================================================
// F. PORT, SHIPPING & CONTAINER MANAGEMENT (M08, M09)
// ============================================================================

export const portContainers = mysqlTable(
  'port_containers',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    jobId: int('job_id')
      .references(() => jobs.id, { onDelete: 'cascade' })
      .notNull(),
    containerNumber: text('container_number').notNull(),
    containerSizeType: text('container_size_type').notNull().default('40ft HC'),
    shippingLine: text('shipping_line').notNull().default(''),
    vesselName: text('vessel_name').notNull().default(''),
    voyageNo: text('voyage_no').notNull().default(''),
    portName: text('port_name').notNull().default('Chattogram Port'),
    terminalName: text('terminal_name').notNull().default('New Mooring Container Terminal (NCT)'),
    dischargeDate: text('discharge_date').notNull().default(''),
    deliveryOrderNo: text('delivery_order_no').notNull().default(''),
    gatePassNo: text('gate_pass_no').notNull().default(''),
    portChargesBdt: decimal('port_charges_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    demurrageBdt: decimal('demurrage_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    detentionBdt: decimal('detention_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    emptyReturnDate: text('empty_return_date').notNull().default(''),
    movementStatus: varchar('movement_status', { length: 191 }).notNull().default('At Port Yard'), // Arrived, Discharged, At Port Yard, DO Issued, Gate Out, Delivered, Empty Returned
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [
    index('idx_port_containers_tenant_job').on(table.tenantId, table.jobId),
    index('idx_port_containers_tenant_status').on(table.tenantId, table.movementStatus),
  ]
);

// ============================================================================
// G. TRANSPORT MANAGEMENT (M10)
// ============================================================================

export const transportTrips = mysqlTable(
  'transport_trips',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    jobId: int('job_id')
      .references(() => jobs.id, { onDelete: 'cascade' })
      .notNull(),
    challanNumber: text('challan_number').notNull(),
    transporterName: text('transporter_name').notNull(),
    vehicleRegNo: text('vehicle_reg_no').notNull(),
    driverName: text('driver_name').notNull(),
    driverPhone: text('driver_phone').notNull().default(''),
    pickupLocation: text('pickup_location').notNull().default('Chattogram Port NCT Gate'),
    deliveryLocation: text('delivery_location').notNull(),
    tripRentBdt: decimal('trip_rent_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    fuelTollExpenseBdt: decimal('fuel_toll_expense_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    driverExpenseBdt: decimal('driver_expense_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    status: varchar('status', { length: 191 }).notNull().default('Scheduled'), // Scheduled, Dispatched, In Transit, Delivered
    dispatchDate: text('dispatch_date').notNull().default(''),
    deliveryDate: text('delivery_date').notNull().default(''),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [index('idx_transport_trips_tenant_job').on(table.tenantId, table.jobId)]
);

// ============================================================================
// H. BILLING & DOUBLE-ENTRY ACCOUNTING (M12, M13, M14)
// ============================================================================

export const invoices = mysqlTable(
  'invoices',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    invoiceNumber: varchar('invoice_number', { length: 191 }).notNull(),
    invoiceType: text('invoice_type').notNull().default('Service Invoice'), // Service Invoice, Expense Reimbursement, Proforma Invoice
    clientId: int('client_id')
      .references(() => clients.id)
      .notNull(),
    jobId: int('job_id'),
    invoiceDate: text('invoice_date').notNull(),
    dueDate: varchar('due_date', { length: 191 }).notNull().default(''),
    serviceAmountBdt: decimal('service_amount_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    recoverableAmountBdt: decimal('recoverable_amount_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    vatAmountBdt: decimal('vat_amount_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    totalAmountBdt: decimal('total_amount_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    paidAmountBdt: decimal('paid_amount_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    status: varchar('status', { length: 191 }).notNull().default('Issued'), // Draft, Issued, Partially Paid, Paid, Cancelled
    notes: text('notes').notNull().default(''),
    createdBy: int('created_by').references(() => users.id),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [
    uniqueIndex('uq_invoices_tenant_number').on(table.tenantId, table.invoiceNumber),
    uniqueIndex('uq_invoices_tenant_id').on(table.tenantId, table.id),
    index('idx_invoices_tenant_client').on(table.tenantId, table.clientId),
  ]
);

export const journalVouchers = mysqlTable(
  'journal_vouchers',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    voucherNumber: varchar('voucher_number', { length: 191 }).notNull(),
    voucherType: text('voucher_type').notNull().default('Journal'), // Journal, Payment, Receipt, Contra
    voucherDate: varchar('voucher_date', { length: 191 }).notNull(),
    referenceNo: text('reference_no').notNull().default(''),
    narration: text('narration').notNull(),
    totalDebitBdt: decimal('total_debit_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    totalCreditBdt: decimal('total_credit_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    status: varchar('status', { length: 191 }).notNull().default('Posted'), // Draft, Posted, Reversed
    createdBy: int('created_by').references(() => users.id),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [
    uniqueIndex('uq_journal_vouchers_tenant_no').on(table.tenantId, table.voucherNumber),
    index('idx_journal_vouchers_tenant_date').on(table.tenantId, table.voucherDate),
  ]
);

export const journalEntries = mysqlTable(
  'journal_entries',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id')
      .references(() => tenants.id, { onDelete: 'cascade' })
      .notNull(),
    voucherId: int('voucher_id')
      .references(() => journalVouchers.id, { onDelete: 'cascade' })
      .notNull(),
    accountCode: text('account_code').notNull(),
    accountName: text('account_name').notNull(),
    debitBdt: decimal('debit_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    creditBdt: decimal('credit_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    lineMemo: text('line_memo').notNull().default(''),
  },
  (table) => [index('idx_journal_entries_tenant_voucher').on(table.tenantId, table.voucherId)]
);

export const vendors = mysqlTable(
  'vendors',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }).notNull(),
    vendorCode: varchar('vendor_code', { length: 191 }).notNull(),
    companyName: text('company_name').notNull(),
    category: varchar('category', { length: 191 }).notNull().default('General Supplier'),
    contactPerson: text('contact_person').notNull().default(''),
    phone: text('phone').notNull().default(''),
    email: varchar('email', { length: 191 }).notNull().default(''),
    address: text('address').notNull().default(''),
    binNumber: text('bin_number').notNull().default(''),
    tinNumber: text('tin_number').notNull().default(''),
    bankInfo: text('bank_info').notNull().default(''),
    paymentTermsDays: int('payment_terms_days').notNull().default(30),
    status: varchar('status', { length: 191 }).notNull().default('active'),
    createdBy: int('created_by').references(() => users.id),
    updatedBy: int('updated_by').references(() => users.id),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [
    uniqueIndex('uq_vendors_tenant_code').on(table.tenantId, table.vendorCode),
    uniqueIndex('uq_vendors_tenant_id').on(table.tenantId, table.id),
    index('idx_vendors_tenant_status').on(table.tenantId, table.status),
  ]
);

export const supplierBills = mysqlTable(
  'supplier_bills',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }).notNull(),
    billNumber: varchar('bill_number', { length: 191 }).notNull(),
    supplierInvoiceNumber: text('supplier_invoice_number').notNull().default(''),
    supplierName: text('supplier_name').notNull(),
    supplierPhone: text('supplier_phone').notNull().default(''),
    vendorId: int('vendor_id'),
    billDate: text('bill_date').notNull(),
    dueDate: varchar('due_date', { length: 191 }).notNull().default(''),
    description: text('description').notNull(),
    jobId: int('job_id').references(() => jobs.id),
    expenseAccountCode: text('expense_account_code').notNull(),
    expenseAccountName: text('expense_account_name').notNull(),
    netAmountBdt: decimal('net_amount_bdt', { precision: 18, scale: 2 }).notNull(),
    vatAmountBdt: decimal('vat_amount_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    totalAmountBdt: decimal('total_amount_bdt', { precision: 18, scale: 2 }).notNull(),
    paidAmountBdt: decimal('paid_amount_bdt', { precision: 18, scale: 2 }).notNull().default('0.00'),
    status: varchar('status', { length: 191 }).notNull().default('Unpaid'),
    voucherId: int('voucher_id').references(() => journalVouchers.id),
    createdBy: int('created_by').references(() => users.id),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
    updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [
    uniqueIndex('uq_supplier_bills_tenant_number').on(table.tenantId, table.billNumber),
    uniqueIndex('uq_supplier_bills_tenant_id').on(table.tenantId, table.id),
    index('idx_supplier_bills_tenant_due').on(table.tenantId, table.dueDate, table.status),
    foreignKey({ columns: [table.tenantId, table.jobId], foreignColumns: [jobs.tenantId, jobs.id] }).onDelete('restrict'),
    foreignKey({ columns: [table.tenantId, table.vendorId], foreignColumns: [vendors.tenantId, vendors.id] }).onDelete('restrict'),
  ]
);

export const clientInvoicePayments = mysqlTable(
  'client_invoice_payments',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }).notNull(),
    invoiceId: int('invoice_id').notNull(),
    voucherId: int('voucher_id').references(() => journalVouchers.id).notNull(),
    paymentDate: text('payment_date').notNull(),
    amountBdt: decimal('amount_bdt', { precision: 18, scale: 2 }).notNull(),
    paymentAccountCode: text('payment_account_code').notNull(),
    paymentAccountName: text('payment_account_name').notNull(),
    referenceNo: text('reference_no').notNull().default(''),
    createdBy: int('created_by').references(() => users.id),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [
    index('idx_client_invoice_payments_tenant_invoice').on(table.tenantId, table.invoiceId),
    foreignKey({ columns: [table.tenantId, table.invoiceId], foreignColumns: [invoices.tenantId, invoices.id], name: 'fk_client_invoice_payments_tenant_invoice' }).onDelete('cascade'),
  ]
);

export const invoiceAdjustments = mysqlTable('invoice_adjustments', {
  id: serial('id').primaryKey(),
  tenantId: int('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }).notNull(),
  invoiceId: int('invoice_id').notNull(),
  noteNumber: varchar('note_number', { length: 191 }).notNull(),
  noteType: text('note_type').notNull(),
  noteDate: text('note_date').notNull(),
  amountBdt: decimal('amount_bdt', { precision: 18, scale: 2 }).notNull(),
  reason: text('reason').notNull(),
  voucherId: int('voucher_id').references(() => journalVouchers.id).notNull(),
  createdBy: int('created_by').references(() => users.id),
  createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
}, (table) => [
  uniqueIndex('uq_invoice_adjustments_tenant_number').on(table.tenantId, table.noteNumber),
  index('idx_invoice_adjustments_tenant_invoice').on(table.tenantId, table.invoiceId),
  foreignKey({ columns: [table.tenantId, table.invoiceId], foreignColumns: [invoices.tenantId, invoices.id], name: 'fk_invoice_adjustments_invoice' }).onDelete('cascade'),
]);

export const supplierBillPayments = mysqlTable(
  'supplier_bill_payments',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }).notNull(),
    billId: int('bill_id').notNull(),
    voucherId: int('voucher_id').references(() => journalVouchers.id).notNull(),
    paymentDate: text('payment_date').notNull(),
    amountBdt: decimal('amount_bdt', { precision: 18, scale: 2 }).notNull(),
    paymentAccountCode: text('payment_account_code').notNull(),
    paymentAccountName: text('payment_account_name').notNull(),
    referenceNo: text('reference_no').notNull().default(''),
    createdBy: int('created_by').references(() => users.id),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [
    index('idx_supplier_bill_payments_tenant_bill').on(table.tenantId, table.billId),
    foreignKey({ columns: [table.tenantId, table.billId], foreignColumns: [supplierBills.tenantId, supplierBills.id], name: 'fk_supplier_bill_payments_tenant_bill' }).onDelete('cascade'),
  ]
);

// ============================================================================
// I. IMMUTABLE AUDIT LOGS (M18)
// ============================================================================

export const auditLogs = mysqlTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    tenantId: int('tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
    userId: int('user_id').references(() => users.id, { onDelete: 'set null' }),
    userEmail: text('user_email').notNull().default('system'),
    action: varchar('action', { length: 191 }).notNull(),
    module: text('module').notNull(),
    resourceType: text('resource_type').notNull().default(''),
    resourceId: text('resource_id').notNull().default(''),
    ipAddress: text('ip_address').notNull().default(''),
    details: json('details').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  },
  (table) => [
    index('idx_audit_logs_tenant_created').on(table.tenantId, table.createdAt),
    index('idx_audit_logs_action').on(table.action),
  ]
);

// Tenant scoped records for configurable operational workflows.
export const workflowRecords = mysqlTable('workflow_records', {
  id: serial('id').primaryKey(),
  tenantId: int('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }).notNull(),
  moduleKey: varchar('module_key', { length: 191 }).notNull(),
  data: json('data').$type<Record<string, unknown>>().notNull().default({}),
  createdBy: int('created_by').references(() => users.id),
  createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
  updatedAt: timestamp('updated_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
}, (table) => [index('idx_workflow_records_tenant_module').on(table.tenantId, table.moduleKey)]);

// Small operational documents are stored with tenant-scoped metadata and content.
export const documentAssets = mysqlTable('document_assets', {
  id: serial('id').primaryKey(),
  tenantId: int('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }).notNull(),
  clientId: int('client_id'),
  jobId: int('job_id'),
  title: text('title').notNull(),
  documentType: text('document_type').notNull().default('Other'),
  reference: text('reference').notNull().default(''),
  jobNumber: varchar('job_number', { length: 191 }).notNull().default(''),
  clientName: text('client_name').notNull().default(''),
  expiryDate: text('expiry_date').notNull().default(''),
  verificationStatus: text('verification_status').notNull().default('Pending Verification'),
  verifiedBy: int('verified_by').references(() => users.id),
  verifiedAt: timestamp('verified_at'),
  verificationRemarks: text('verification_remarks').notNull().default(''),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: int('size_bytes').notNull(),
  fileDataBase64: longtext('file_data_base64').notNull(),
  uploadedBy: int('uploaded_by').references(() => users.id),
  createdAt: timestamp('created_at').default(sql`CURRENT_TIMESTAMP(3)`).notNull(),
}, (table) => [
  index('idx_document_assets_tenant_created').on(table.tenantId, table.createdAt),
  index('idx_document_assets_tenant_job').on(table.tenantId, table.jobId),
  foreignKey({ columns: [table.tenantId, table.clientId], foreignColumns: [clients.tenantId, clients.id], name: 'fk_document_assets_client' }).onDelete('restrict'),
  foreignKey({ columns: [table.tenantId, table.jobId], foreignColumns: [jobs.tenantId, jobs.id], name: 'fk_document_assets_job' }).onDelete('restrict'),
]);

// ============================================================================
// DRIZZLE RELATIONS
// ============================================================================

export const tenantsRelations = relations(tenants, ({ one, many }) => ({
  plan: one(subscriptionPlans, {
    fields: [tenants.planId],
    references: [subscriptionPlans.id],
  }),
  company: one(companies, {
    fields: [tenants.id],
    references: [companies.tenantId],
  }),
  users: many(users),
  clients: many(clients),
  jobs: many(jobs),
  subscriptions: many(tenantSubscriptions),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [users.tenantId],
    references: [tenants.id],
  }),
  userRoles: many(userRoles),
}));

export const rolesRelations = relations(roles, ({ many }) => ({
  rolePermissions: many(rolePermissions),
  userRoles: many(userRoles),
}));

export const jobsRelations = relations(jobs, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [jobs.tenantId],
    references: [tenants.id],
  }),
  client: one(clients, {
    fields: [jobs.clientId],
    references: [clients.id],
  }),
  statusHistory: many(jobStatusHistory),
  customsDeclarations: many(customsDeclarations),
  portContainers: many(portContainers),
  transportTrips: many(transportTrips),
}));

export const journalVouchersRelations = relations(journalVouchers, ({ many }) => ({
  entries: many(journalEntries),
}));
