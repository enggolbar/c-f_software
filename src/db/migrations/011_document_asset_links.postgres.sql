ALTER TABLE document_assets
  ADD COLUMN IF NOT EXISTS client_id INTEGER,
  ADD COLUMN IF NOT EXISTS job_id INTEGER;

CREATE INDEX IF NOT EXISTS idx_document_assets_tenant_job
  ON document_assets (tenant_id, job_id);

-- Preserve existing shipment references where the tenant's job number uniquely resolves.
UPDATE document_assets AS asset
SET job_id = job.id,
    client_id = job.client_id,
    client_name = client.company_name
FROM jobs AS job
JOIN clients AS client
  ON client.tenant_id = job.tenant_id
 AND client.id = job.client_id
WHERE asset.tenant_id = job.tenant_id
  AND asset.job_number = job.job_number
  AND asset.job_id IS NULL;

DO $$ BEGIN
  ALTER TABLE document_assets
    ADD CONSTRAINT fk_document_assets_client
    FOREIGN KEY (tenant_id, client_id) REFERENCES clients (tenant_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE document_assets
    ADD CONSTRAINT fk_document_assets_job
    FOREIGN KEY (tenant_id, job_id) REFERENCES jobs (tenant_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
