CREATE TABLE IF NOT EXISTS invoice_adjustments (
  id SERIAL PRIMARY KEY,
  tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  invoice_id INTEGER NOT NULL,
  note_number TEXT NOT NULL,
  note_type TEXT NOT NULL CHECK (note_type IN ('Credit Note', 'Debit Note')),
  note_date TEXT NOT NULL,
  amount_bdt NUMERIC(18,2) NOT NULL CHECK (amount_bdt > 0),
  reason TEXT NOT NULL,
  voucher_id INTEGER NOT NULL REFERENCES journal_vouchers(id),
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_invoice_adjustments_tenant_number UNIQUE (tenant_id, note_number),
  CONSTRAINT fk_invoice_adjustments_invoice FOREIGN KEY (tenant_id, invoice_id)
    REFERENCES invoices(tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_invoice_adjustments_tenant_invoice ON invoice_adjustments (tenant_id, invoice_id);
