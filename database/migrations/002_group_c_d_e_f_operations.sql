-- ANZ C&F ERP — MySQL 8.x Migration 002
-- Logical Groups C (Import/Export), D (Customs), E (Port/Shipping), F (Transport)
USE `anz_cnf_erp`;
SET NAMES utf8mb4;

-- ============================================================================
-- GROUP C: IMPORT & EXPORT TABLES
-- ============================================================================

CREATE TABLE job_statuses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NULL,
  job_type ENUM('Import','Export') NOT NULL,
  step_number TINYINT UNSIGNED NOT NULL,
  code VARCHAR(30) NOT NULL,
  label_en VARCHAR(160) NOT NULL,
  label_bn VARCHAR(200) NOT NULL DEFAULT '',
  UNIQUE KEY uq_job_status_step (tenant_id, job_type, step_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE jobs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_number VARCHAR(60) NOT NULL,
  job_type ENUM('Import','Export') NOT NULL DEFAULT 'Import',
  client_id BIGINT UNSIGNED NOT NULL,
  port_name VARCHAR(120) NOT NULL DEFAULT 'Chattogram Port',
  customs_house VARCHAR(160) NOT NULL DEFAULT 'Custom House Chattogram',
  workflow_step TINYINT UNSIGNED NOT NULL DEFAULT 1,
  status VARCHAR(120) NOT NULL DEFAULT 'Job Opening & Client Authorization',
  invoice_currency CHAR(3) NOT NULL DEFAULT 'USD',
  invoice_value DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  exchange_rate DECIMAL(12,4) NOT NULL DEFAULT 119.5000,
  service_revenue_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  recoverable_expenses_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  direct_costs_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  eta_date DATE NULL,
  remarks TEXT NULL,
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_jobs_tenant_id (tenant_id, id),
  UNIQUE KEY uq_jobs_tenant_number (tenant_id, job_number),
  INDEX idx_jobs_tenant_status (tenant_id, status),
  CONSTRAINT fk_jobs_tenant_client FOREIGN KEY (tenant_id, client_id) REFERENCES clients(tenant_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE import_jobs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  importer_name VARCHAR(220) NOT NULL,
  supplier_name VARCHAR(220) NOT NULL DEFAULT '',
  country_of_origin VARCHAR(100) NOT NULL DEFAULT '',
  igm_reference VARCHAR(100) NOT NULL DEFAULT '',
  manifest_reference VARCHAR(100) NOT NULL DEFAULT '',
  master_bl_no VARCHAR(100) NOT NULL DEFAULT '',
  house_bl_no VARCHAR(100) NOT NULL DEFAULT '',
  actual_arrival_date DATE NULL,
  UNIQUE KEY uq_import_jobs_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_import_jobs_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE export_jobs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  exporter_name VARCHAR(220) NOT NULL,
  buyer_name VARCHAR(220) NOT NULL DEFAULT '',
  buyer_country VARCHAR(100) NOT NULL DEFAULT '',
  exp_reference VARCHAR(100) NOT NULL DEFAULT '',
  stuffing_date DATE NULL,
  shipment_date DATE NULL,
  UNIQUE KEY uq_export_jobs_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_export_jobs_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE job_status_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  step_number TINYINT UNSIGNED NOT NULL,
  status_label VARCHAR(160) NOT NULL,
  remarks VARCHAR(400) NOT NULL DEFAULT '',
  changed_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_jsh_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_jsh_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE job_assignments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  role_label VARCHAR(80) NOT NULL DEFAULT 'C&F Operator',
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_job_assign_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_job_assign_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE lc_details (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  lc_number VARCHAR(100) NOT NULL,
  lc_date DATE NULL,
  lc_bank VARCHAR(160) NOT NULL DEFAULT '',
  proforma_invoice_no VARCHAR(100) NOT NULL DEFAULT '',
  commercial_invoice_no VARCHAR(100) NOT NULL DEFAULT '',
  lc_currency CHAR(3) NOT NULL DEFAULT 'USD',
  lc_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_lc_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_lc_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE shipment_details (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  vessel_name VARCHAR(140) NOT NULL DEFAULT '',
  voyage_no VARCHAR(60) NOT NULL DEFAULT '',
  shipping_line_name VARCHAR(160) NOT NULL DEFAULT '',
  package_qty INT UNSIGNED NOT NULL DEFAULT 0,
  gross_weight_kg DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  net_weight_kg DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  INDEX idx_ship_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_ship_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE job_commodities (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  hs_code VARCHAR(30) NOT NULL DEFAULT '',
  goods_description VARCHAR(300) NOT NULL,
  quantity DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  unit VARCHAR(30) NOT NULL DEFAULT 'PCS',
  invoice_value DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_comm_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_comm_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE import_documents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  document_type VARCHAR(100) NOT NULL,
  reference_no VARCHAR(120) NOT NULL DEFAULT '',
  is_received TINYINT(1) NOT NULL DEFAULT 0,
  received_at DATETIME NULL,
  INDEX idx_imp_docs_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_imp_docs_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE export_documents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  document_type VARCHAR(100) NOT NULL,
  reference_no VARCHAR(120) NOT NULL DEFAULT '',
  is_completed TINYINT(1) NOT NULL DEFAULT 0,
  completed_at DATETIME NULL,
  INDEX idx_exp_docs_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_exp_docs_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE bills_of_entry (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  be_number VARCHAR(80) NOT NULL,
  be_reg_date DATE NULL,
  customs_office VARCHAR(160) NOT NULL DEFAULT 'Custom House Chattogram',
  assessment_no VARCHAR(80) NOT NULL DEFAULT '',
  assessable_value_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  total_duty_tax_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  assessment_status VARCHAR(50) NOT NULL DEFAULT 'Prepared',
  release_ref VARCHAR(100) NOT NULL DEFAULT '',
  INDEX idx_be_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_be_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE bills_of_export (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  shipping_bill_no VARCHAR(80) NOT NULL,
  bill_date DATE NULL,
  customs_office VARCHAR(160) NOT NULL DEFAULT 'Custom House Chattogram',
  fob_value_usd DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  approval_status VARCHAR(50) NOT NULL DEFAULT 'Prepared',
  INDEX idx_bx_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_bx_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- GROUP D: CUSTOMS TABLES (Global Master + Tenant-Owned Tracking)
-- ============================================================================

CREATE TABLE customs_offices (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(30) NOT NULL UNIQUE,
  name VARCHAR(180) NOT NULL,
  office_type ENUM('Seaport','Airport','Land Customs Station','ICD') NOT NULL DEFAULT 'Seaport',
  district VARCHAR(80) NOT NULL DEFAULT 'Chattogram'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE hs_codes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NULL,
  hs_code VARCHAR(30) NOT NULL,
  description VARCHAR(400) NOT NULL,
  cd_rate_pct DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  rd_rate_pct DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  sd_rate_pct DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  vat_rate_pct DECIMAL(6,2) NOT NULL DEFAULT 15.00,
  at_rate_pct DECIMAL(6,2) NOT NULL DEFAULT 5.00,
  ait_rate_pct DECIMAL(6,2) NOT NULL DEFAULT 5.00,
  effective_from DATE NOT NULL,
  effective_to DATE NULL,
  legal_reference VARCHAR(200) NOT NULL DEFAULT '',
  verification_status ENUM('Draft','Verified') NOT NULL DEFAULT 'Draft',
  INDEX idx_hs_code (tenant_id, hs_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE customs_assessments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  assessment_no VARCHAR(80) NOT NULL,
  assessment_date DATE NULL,
  assessable_value_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  verified_by BIGINT UNSIGNED NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'Pending Verification',
  INDEX idx_ca_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_ca_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE customs_duty_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  assessment_id BIGINT UNSIGNED NOT NULL,
  duty_head ENUM('CD','RD','SD','VAT','AT','AIT','OTHER') NOT NULL,
  rate_pct DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_cdi_tenant_assess (tenant_id, assessment_id),
  CONSTRAINT fk_cdi_assess FOREIGN KEY (assessment_id) REFERENCES customs_assessments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE customs_payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  challan_ref VARCHAR(100) NOT NULL,
  bank_name VARCHAR(120) NOT NULL DEFAULT 'Sonali Bank PLC',
  paid_amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  payment_date DATE NOT NULL,
  INDEX idx_cp_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_cp_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE customs_examinations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  examination_date DATE NULL,
  officer_name VARCHAR(140) NOT NULL DEFAULT '',
  findings TEXT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'Scheduled',
  INDEX idx_ce_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_ce_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE customs_releases (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  release_order_no VARCHAR(100) NOT NULL,
  release_date DATE NOT NULL,
  remarks VARCHAR(400) NOT NULL DEFAULT '',
  INDEX idx_cr_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_cr_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE customs_queries (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  query_text TEXT NOT NULL,
  reply_text TEXT NULL,
  status ENUM('Open','Replied','Resolved') NOT NULL DEFAULT 'Open',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cq_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_cq_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- GROUP E: PORT & SHIPPING TABLES
-- ============================================================================

CREATE TABLE ports (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  port_type ENUM('Seaport','Land Port','ICD','Airport') NOT NULL DEFAULT 'Seaport'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE shipping_lines (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(180) NOT NULL,
  agent_name VARCHAR(180) NOT NULL DEFAULT '',
  phone VARCHAR(50) NOT NULL DEFAULT '',
  INDEX idx_sl_tenant (tenant_id),
  CONSTRAINT fk_sl_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vessels (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  vessel_name VARCHAR(160) NOT NULL,
  imo_number VARCHAR(40) NOT NULL DEFAULT '',
  INDEX idx_vessels_tenant (tenant_id),
  CONSTRAINT fk_vessels_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE voyages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  vessel_id BIGINT UNSIGNED NOT NULL,
  voyage_no VARCHAR(60) NOT NULL,
  eta_date DATE NULL,
  ata_date DATE NULL,
  INDEX idx_voyages_tenant (tenant_id),
  CONSTRAINT fk_voyages_vessel FOREIGN KEY (vessel_id) REFERENCES vessels(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE containers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  container_no VARCHAR(40) NOT NULL,
  size_type VARCHAR(30) NOT NULL DEFAULT '40ft HC',
  UNIQUE KEY uq_container_tenant_no (tenant_id, container_no),
  CONSTRAINT fk_containers_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE job_containers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  container_id BIGINT UNSIGNED NOT NULL,
  terminal_name VARCHAR(120) NOT NULL DEFAULT 'NCT',
  discharge_date DATE NULL,
  empty_return_date DATE NULL,
  INDEX idx_jc_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_jc_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_jc_container FOREIGN KEY (container_id) REFERENCES containers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE container_movements (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_container_id BIGINT UNSIGNED NOT NULL,
  movement_status VARCHAR(60) NOT NULL,
  location_name VARCHAR(140) NOT NULL DEFAULT '',
  recorded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cm_tenant (tenant_id, job_container_id),
  CONSTRAINT fk_cm_jc FOREIGN KEY (job_container_id) REFERENCES job_containers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE delivery_orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  do_number VARCHAR(80) NOT NULL,
  valid_until DATE NULL,
  gate_pass_no VARCHAR(80) NOT NULL DEFAULT '',
  INDEX idx_do_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_do_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE port_charges (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  charge_head VARCHAR(120) NOT NULL,
  amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  receipt_ref VARCHAR(100) NOT NULL DEFAULT '',
  INDEX idx_pc_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_pc_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE demurrage_records (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  charge_type ENUM('Port Demurrage','Shipping Detention') NOT NULL,
  days_overdue INT UNSIGNED NOT NULL DEFAULT 0,
  amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_dem_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_dem_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- GROUP F: TRANSPORT TABLES
-- ============================================================================

CREATE TABLE transporters (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(180) NOT NULL,
  phone VARCHAR(50) NOT NULL DEFAULT '',
  INDEX idx_trans_tenant (tenant_id),
  CONSTRAINT fk_trans_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vehicles (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  transporter_id BIGINT UNSIGNED NULL,
  reg_number VARCHAR(60) NOT NULL,
  vehicle_type VARCHAR(60) NOT NULL DEFAULT 'Prime Mover',
  INDEX idx_veh_tenant (tenant_id),
  CONSTRAINT fk_veh_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE drivers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(50) NOT NULL DEFAULT '',
  license_no VARCHAR(80) NOT NULL DEFAULT '',
  INDEX idx_drv_tenant (tenant_id),
  CONSTRAINT fk_drv_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE trips (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  challan_no VARCHAR(60) NOT NULL,
  vehicle_id BIGINT UNSIGNED NULL,
  driver_id BIGINT UNSIGNED NULL,
  pickup_location VARCHAR(160) NOT NULL,
  delivery_location VARCHAR(200) NOT NULL,
  trip_rent_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  status ENUM('Scheduled','Dispatched','In Transit','Delivered') NOT NULL DEFAULT 'Scheduled',
  INDEX idx_trips_tenant_job (tenant_id, job_id),
  CONSTRAINT fk_trips_job FOREIGN KEY (tenant_id, job_id) REFERENCES jobs(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE trip_expenses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  trip_id BIGINT UNSIGNED NOT NULL,
  expense_type ENUM('Fuel','Toll','Driver Allowance','Other') NOT NULL,
  amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_te_tenant_trip (tenant_id, trip_id),
  CONSTRAINT fk_te_trip FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE delivery_records (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  trip_id BIGINT UNSIGNED NOT NULL,
  received_by VARCHAR(150) NOT NULL,
  delivered_at DATETIME NOT NULL,
  remarks VARCHAR(400) NOT NULL DEFAULT '',
  INDEX idx_dr_tenant_trip (tenant_id, trip_id),
  CONSTRAINT fk_dr_trip FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
