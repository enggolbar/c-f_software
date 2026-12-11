-- Apply to the current PostgreSQL runtime before enabling Finance workflows.
CREATE UNIQUE INDEX IF NOT EXISTS uq_invoices_tenant_id ON invoices (tenant_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_jobs_tenant_id ON jobs (tenant_id, id);

CREATE TABLE IF NOT EXISTS supplier_bills (
  id SERIAL PRIMARY KEY,
  tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  bill_number TEXT NOT NULL,
  supplier_invoice_number TEXT NOT NULL DEFAULT '',
  supplier_name TEXT NOT NULL,
  supplier_phone TEXT NOT NULL DEFAULT '',
  bill_date TEXT NOT NULL,
  due_date TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  job_id INTEGER REFERENCES jobs(id),
  expense_account_code TEXT NOT NULL,
  expense_account_name TEXT NOT NULL,
  net_amount_bdt NUMERIC(18,2) NOT NULL CHECK (net_amount_bdt > 0),
  vat_amount_bdt NUMERIC(18,2) NOT NULL DEFAULT 0.00 CHECK (vat_amount_bdt >= 0),
  total_amount_bdt NUMERIC(18,2) NOT NULL CHECK (total_amount_bdt > 0),
  paid_amount_bdt NUMERIC(18,2) NOT NULL DEFAULT 0.00 CHECK (paid_amount_bdt >= 0 AND paid_amount_bdt <= total_amount_bdt),
  status TEXT NOT NULL DEFAULT 'Unpaid',
  voucher_id INTEGER REFERENCES journal_vouchers(id),
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_supplier_bills_tenant_number UNIQUE (tenant_id, bill_number),
  CONSTRAINT uq_supplier_bills_tenant_id UNIQUE (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS idx_supplier_bills_tenant_due ON supplier_bills (tenant_id, due_date, status);

CREATE TABLE IF NOT EXISTS supplier_bill_payments (
  id SERIAL PRIMARY KEY,
  tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  bill_id INTEGER NOT NULL,
  voucher_id INTEGER NOT NULL REFERENCES journal_vouchers(id),
  payment_date TEXT NOT NULL,
  amount_bdt NUMERIC(18,2) NOT NULL CHECK (amount_bdt > 0),
  payment_account_code TEXT NOT NULL,
  payment_account_name TEXT NOT NULL,
  reference_no TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_supplier_bill_payments_bill FOREIGN KEY (tenant_id, bill_id)
    REFERENCES supplier_bills(tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_supplier_bill_payments_tenant_bill ON supplier_bill_payments (tenant_id, bill_id);

CREATE TABLE IF NOT EXISTS client_invoice_payments (
  id SERIAL PRIMARY KEY,
  tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  invoice_id INTEGER NOT NULL,
  voucher_id INTEGER NOT NULL REFERENCES journal_vouchers(id),
  payment_date TEXT NOT NULL,
  amount_bdt NUMERIC(18,2) NOT NULL CHECK (amount_bdt > 0),
  payment_account_code TEXT NOT NULL,
  payment_account_name TEXT NOT NULL,
  reference_no TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_client_invoice_payments_invoice FOREIGN KEY (tenant_id, invoice_id)
    REFERENCES invoices(tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_client_invoice_payments_tenant_invoice ON client_invoice_payments (tenant_id, invoice_id);
