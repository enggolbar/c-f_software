CREATE TABLE IF NOT EXISTS vendors (
  id SERIAL PRIMARY KEY,
  tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  vendor_code TEXT NOT NULL,
  company_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General Supplier',
  contact_person TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  bin_number TEXT NOT NULL DEFAULT '',
  tin_number TEXT NOT NULL DEFAULT '',
  bank_info TEXT NOT NULL DEFAULT '',
  payment_terms_days INTEGER NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'active',
  created_by INTEGER REFERENCES users(id),
  updated_by INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_vendors_tenant_code UNIQUE (tenant_id, vendor_code),
  CONSTRAINT uq_vendors_tenant_id UNIQUE (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS idx_vendors_tenant_status ON vendors (tenant_id, status);

ALTER TABLE supplier_bills ADD COLUMN IF NOT EXISTS vendor_id INTEGER;
DO $$ BEGIN
  ALTER TABLE supplier_bills ADD CONSTRAINT fk_supplier_bills_tenant_vendor
    FOREIGN KEY (tenant_id, vendor_id) REFERENCES vendors(tenant_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
CREATE INDEX IF NOT EXISTS idx_supplier_bills_tenant_vendor ON supplier_bills (tenant_id, vendor_id);
