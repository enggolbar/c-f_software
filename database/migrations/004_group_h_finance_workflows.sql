-- Finance workflow additions (MySQL 8.x blueprint).
-- The running application still uses PostgreSQL until the planned runtime conversion.

ALTER TABLE invoices ADD UNIQUE KEY uq_invoice_tenant_id (tenant_id, id);

CREATE TABLE supplier_bills (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  bill_number VARCHAR(60) NOT NULL,
  supplier_invoice_number VARCHAR(80) NOT NULL DEFAULT '',
  supplier_name VARCHAR(180) NOT NULL,
  supplier_phone VARCHAR(40) NOT NULL DEFAULT '',
  bill_date DATE NOT NULL,
  due_date DATE NULL,
  description VARCHAR(500) NOT NULL,
  job_id BIGINT UNSIGNED NULL,
  expense_account_code VARCHAR(30) NOT NULL,
  expense_account_name VARCHAR(160) NOT NULL,
  net_amount_bdt DECIMAL(18,2) NOT NULL,
  vat_amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  total_amount_bdt DECIMAL(18,2) NOT NULL,
  paid_amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(24) NOT NULL DEFAULT 'Unpaid',
  voucher_id BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_supplier_bills_tenant_number (tenant_id, bill_number),
  UNIQUE KEY uq_supplier_bills_tenant_id (tenant_id, id),
  INDEX idx_supplier_bills_tenant_due (tenant_id, due_date, status),
  CONSTRAINT fk_supplier_bills_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_supplier_bills_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id),
  CONSTRAINT fk_supplier_bills_voucher FOREIGN KEY (voucher_id) REFERENCES journal_vouchers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE supplier_bill_payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  bill_id BIGINT UNSIGNED NOT NULL,
  voucher_id BIGINT UNSIGNED NOT NULL,
  payment_date DATE NOT NULL,
  amount_bdt DECIMAL(18,2) NOT NULL,
  payment_account_code VARCHAR(30) NOT NULL,
  payment_account_name VARCHAR(160) NOT NULL,
  reference_no VARCHAR(80) NOT NULL DEFAULT '',
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_supplier_bill_payments_tenant_bill (tenant_id, bill_id),
  CONSTRAINT fk_supplier_bill_payments_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_supplier_bill_payments_bill FOREIGN KEY (tenant_id, bill_id) REFERENCES supplier_bills(tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_supplier_bill_payments_voucher FOREIGN KEY (voucher_id) REFERENCES journal_vouchers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE client_invoice_payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  invoice_id BIGINT UNSIGNED NOT NULL,
  voucher_id BIGINT UNSIGNED NOT NULL,
  payment_date DATE NOT NULL,
  amount_bdt DECIMAL(18,2) NOT NULL,
  payment_account_code VARCHAR(30) NOT NULL,
  payment_account_name VARCHAR(160) NOT NULL,
  reference_no VARCHAR(80) NOT NULL DEFAULT '',
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_client_invoice_payments_tenant_invoice (tenant_id, invoice_id),
  CONSTRAINT fk_client_invoice_payments_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_client_invoice_payments_invoice FOREIGN KEY (tenant_id, invoice_id) REFERENCES invoices(tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_client_invoice_payments_voucher FOREIGN KEY (voucher_id) REFERENCES journal_vouchers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
