ALTER TABLE document_assets
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'Pending Verification',
  ADD COLUMN IF NOT EXISTS verified_by INTEGER REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS verification_remarks TEXT NOT NULL DEFAULT '';
