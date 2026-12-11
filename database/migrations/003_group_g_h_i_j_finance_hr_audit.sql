-- ANZ C&F ERP — MySQL 8.x Migration 003
-- Logical Groups G (Documents), H (Billing & Accounting), I (HR & Payroll), J (SaaS Admin & Security)
USE `anz_cnf_erp`;
SET NAMES utf8mb4;

-- ============================================================================
-- GROUP G: DOCUMENT MANAGEMENT TABLES
-- ============================================================================

CREATE TABLE document_categories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL,
  is_mandatory TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE documents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED NULL,
  job_id BIGINT UNSIGNED NULL,
  client_id BIGINT UNSIGNED NULL,
  title VARCHAR(200) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  storage_key VARCHAR(255) NOT NULL UNIQUE,
  mime_type VARCHAR(120) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  expiry_date DATE NULL,
  approval_status ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending',
  uploaded_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_docs_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_docs_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE document_versions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  document_id BIGINT UNSIGNED NOT NULL,
  version_no INT UNSIGNED NOT NULL DEFAULT 1,
  storage_key VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_dv_tenant_doc (tenant_id, document_id),
  CONSTRAINT fk_dv_doc FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE document_access_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  document_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  action ENUM('VIEW','DOWNLOAD','UPLOAD','DELETE') NOT NULL,
  ip_address VARCHAR(64) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_dal_tenant_doc (tenant_id, document_id),
  CONSTRAINT fk_dal_doc FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- GROUP H: BILLING & DOUBLE-ENTRY ACCOUNTING TABLES
-- ============================================================================

CREATE TABLE chart_of_accounts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  account_code VARCHAR(30) NOT NULL,
  account_name VARCHAR(160) NOT NULL,
  account_type ENUM('Asset','Liability','Equity','Revenue','Expense') NOT NULL,
  parent_id BIGINT UNSIGNED NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_coa_tenant_code (tenant_id, account_code),
  CONSTRAINT fk_coa_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE fiscal_years (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(40) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_closed TINYINT(1) NOT NULL DEFAULT 0,
  INDEX idx_fy_tenant (tenant_id),
  CONSTRAINT fk_fy_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE accounting_periods (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  fiscal_year_id BIGINT UNSIGNED NOT NULL,
  period_name VARCHAR(40) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_locked TINYINT(1) NOT NULL DEFAULT 0,
  INDEX idx_ap_tenant_fy (tenant_id, fiscal_year_id),
  CONSTRAINT fk_ap_fy FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE journal_vouchers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  voucher_number VARCHAR(60) NOT NULL,
  voucher_type ENUM('Journal','Payment','Receipt','Contra') NOT NULL DEFAULT 'Journal',
  voucher_date DATE NOT NULL,
  reference_no VARCHAR(80) NOT NULL DEFAULT '',
  narration VARCHAR(400) NOT NULL,
  total_debit_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  total_credit_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  status ENUM('Draft','Posted','Reversed') NOT NULL DEFAULT 'Posted',
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_jv_tenant_no (tenant_id, voucher_number),
  INDEX idx_jv_tenant_date (tenant_id, voucher_date),
  CONSTRAINT fk_jv_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE journal_entries (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  voucher_id BIGINT UNSIGNED NOT NULL,
  account_code VARCHAR(30) NOT NULL,
  account_name VARCHAR(160) NOT NULL,
  debit_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  credit_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  line_memo VARCHAR(240) NOT NULL DEFAULT '',
  INDEX idx_je_tenant_voucher (tenant_id, voucher_id),
  CONSTRAINT fk_je_voucher FOREIGN KEY (voucher_id) REFERENCES journal_vouchers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payment_vouchers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  voucher_id BIGINT UNSIGNED NOT NULL,
  payee_name VARCHAR(180) NOT NULL,
  payment_method ENUM('Cash','Bank','Cheque','BEFTN','RTGS') NOT NULL DEFAULT 'Bank',
  amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_pv_tenant (tenant_id),
  CONSTRAINT fk_pv_jv FOREIGN KEY (voucher_id) REFERENCES journal_vouchers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE receipt_vouchers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  voucher_id BIGINT UNSIGNED NOT NULL,
  payer_name VARCHAR(180) NOT NULL,
  receipt_method ENUM('Cash','Bank','Cheque','BEFTN','RTGS') NOT NULL DEFAULT 'Bank',
  amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_rv_tenant (tenant_id),
  CONSTRAINT fk_rv_jv FOREIGN KEY (voucher_id) REFERENCES journal_vouchers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE contra_vouchers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  voucher_id BIGINT UNSIGNED NOT NULL,
  from_account_code VARCHAR(30) NOT NULL,
  to_account_code VARCHAR(30) NOT NULL,
  amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_cv_tenant (tenant_id),
  CONSTRAINT fk_cv_jv FOREIGN KEY (voucher_id) REFERENCES journal_vouchers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE invoices (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  invoice_number VARCHAR(60) NOT NULL,
  invoice_type ENUM('Service Invoice','Expense Reimbursement','Proforma Invoice','Debit Note','Credit Note') NOT NULL DEFAULT 'Service Invoice',
  client_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NULL,
  invoice_date DATE NOT NULL,
  due_date DATE NULL,
  service_amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  recoverable_amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  vat_amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  total_amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  paid_amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  status ENUM('Draft','Issued','Partially Paid','Paid','Cancelled') NOT NULL DEFAULT 'Issued',
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_tenant_no (tenant_id, invoice_number),
  INDEX idx_inv_tenant_client (tenant_id, client_id),
  CONSTRAINT fk_inv_client FOREIGN KEY (tenant_id, client_id) REFERENCES clients(tenant_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE invoice_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  invoice_id BIGINT UNSIGNED NOT NULL,
  category VARCHAR(80) NOT NULL,
  description VARCHAR(300) NOT NULL,
  is_recoverable TINYINT(1) NOT NULL DEFAULT 0,
  amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_ii_tenant_inv (tenant_id, invoice_id),
  CONSTRAINT fk_ii_inv FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  client_id BIGINT UNSIGNED NOT NULL,
  receipt_no VARCHAR(60) NOT NULL,
  payment_date DATE NOT NULL,
  amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  method VARCHAR(40) NOT NULL DEFAULT 'Bank Transfer',
  INDEX idx_pay_tenant_client (tenant_id, client_id),
  CONSTRAINT fk_pay_client FOREIGN KEY (tenant_id, client_id) REFERENCES clients(tenant_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payment_allocations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  payment_id BIGINT UNSIGNED NOT NULL,
  invoice_id BIGINT UNSIGNED NOT NULL,
  allocated_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_pa_tenant (tenant_id, payment_id),
  CONSTRAINT fk_pa_pay FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE,
  CONSTRAINT fk_pa_inv FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE expense_categories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  cost_class ENUM('Recoverable Client Expense','Company Direct Cost','Company Indirect Cost') NOT NULL,
  INDEX idx_ec_tenant (tenant_id),
  CONSTRAINT fk_ec_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE expenses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NULL,
  expense_date DATE NOT NULL,
  amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  description VARCHAR(300) NOT NULL DEFAULT '',
  INDEX idx_exp_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_exp_cat FOREIGN KEY (category_id) REFERENCES expense_categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE bank_accounts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  bank_name VARCHAR(150) NOT NULL,
  branch_name VARCHAR(150) NOT NULL DEFAULT '',
  account_number VARCHAR(80) NOT NULL,
  current_balance_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_ba_tenant (tenant_id),
  CONSTRAINT fk_ba_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE cash_accounts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  account_name VARCHAR(120) NOT NULL,
  current_balance_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_ca_tenant (tenant_id),
  CONSTRAINT fk_cash_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE client_ledger_entries (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  client_id BIGINT UNSIGNED NOT NULL,
  entry_date DATE NOT NULL,
  ref_no VARCHAR(80) NOT NULL DEFAULT '',
  debit_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  credit_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_cle_tenant_client (tenant_id, client_id),
  CONSTRAINT fk_cle_client FOREIGN KEY (tenant_id, client_id) REFERENCES clients(tenant_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vendor_ledger_entries (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  vendor_name VARCHAR(180) NOT NULL,
  entry_date DATE NOT NULL,
  ref_no VARCHAR(80) NOT NULL DEFAULT '',
  debit_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  credit_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_vle_tenant (tenant_id),
  CONSTRAINT fk_vle_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- GROUP I: HR & PAYROLL TABLES
-- ============================================================================

CREATE TABLE departments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  INDEX idx_dept_tenant (tenant_id),
  CONSTRAINT fk_dept_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE employees (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  department_id BIGINT UNSIGNED NULL,
  employee_code VARCHAR(40) NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  designation VARCHAR(120) NOT NULL DEFAULT '',
  joining_date DATE NULL,
  status ENUM('active','resigned','suspended') NOT NULL DEFAULT 'active',
  UNIQUE KEY uq_emp_tenant_code (tenant_id, employee_code),
  CONSTRAINT fk_emp_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE attendance (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  employee_id BIGINT UNSIGNED NOT NULL,
  work_date DATE NOT NULL,
  status ENUM('Present','Absent','Late','Leave') NOT NULL DEFAULT 'Present',
  UNIQUE KEY uq_att_emp_date (tenant_id, employee_id, work_date),
  CONSTRAINT fk_att_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE salary_structures (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  employee_id BIGINT UNSIGNED NOT NULL,
  basic_salary_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  allowances_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  deductions_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_ss_tenant_emp (tenant_id, employee_id),
  CONSTRAINT fk_ss_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payrolls (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  employee_id BIGINT UNSIGNED NOT NULL,
  payroll_month CHAR(7) NOT NULL,
  net_payable_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  paid_status ENUM('Pending','Paid') NOT NULL DEFAULT 'Pending',
  INDEX idx_payr_tenant_month (tenant_id, payroll_month),
  CONSTRAINT fk_payr_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE leave_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  employee_id BIGINT UNSIGNED NOT NULL,
  leave_type VARCHAR(60) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending',
  INDEX idx_lr_tenant_emp (tenant_id, employee_id),
  CONSTRAINT fk_lr_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE employee_assignments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  employee_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  assigned_role VARCHAR(80) NOT NULL DEFAULT 'Port Representative',
  INDEX idx_ea_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_ea_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_ea_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- GROUP J: SAAS ADMINISTRATION & SECURITY TABLES
-- ============================================================================

CREATE TABLE audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NULL,
  user_id BIGINT UNSIGNED NULL,
  user_email VARCHAR(190) NOT NULL DEFAULT 'system',
  action VARCHAR(60) NOT NULL,
  module VARCHAR(60) NOT NULL,
  resource_type VARCHAR(80) NOT NULL DEFAULT '',
  resource_id VARCHAR(80) NOT NULL DEFAULT '',
  ip_address VARCHAR(64) NOT NULL DEFAULT '',
  details JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_tenant_created (tenant_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE notifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_tenant_user (tenant_id, user_id, is_read),
  CONSTRAINT fk_notif_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE email_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NULL,
  recipient VARCHAR(190) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  status ENUM('Queued','Sent','Failed') NOT NULL DEFAULT 'Queued',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE api_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NULL,
  method VARCHAR(10) NOT NULL,
  endpoint VARCHAR(255) NOT NULL,
  status_code SMALLINT UNSIGNED NOT NULL,
  latency_ms INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_apilogs_tenant (tenant_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE system_settings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  setting_key VARCHAR(120) NOT NULL UNIQUE,
  setting_value TEXT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE backup_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  backup_name VARCHAR(180) NOT NULL,
  storage_location VARCHAR(255) NOT NULL,
  checksum_sha256 CHAR(64) NOT NULL DEFAULT '',
  status ENUM('Success','Failed') NOT NULL DEFAULT 'Success',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE failed_jobs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  job_name VARCHAR(120) NOT NULL,
  payload JSON NULL,
  error_message TEXT NOT NULL,
  failed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
