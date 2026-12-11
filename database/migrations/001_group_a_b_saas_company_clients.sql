-- ANZ C&F ERP — MySQL 8.x Migration 001
-- Logical Groups A (SaaS & Tenant) and B (Company & Client)
-- Development Database: anz_cnf_erp | Timezone: Asia/Dhaka (+06:00)

CREATE DATABASE IF NOT EXISTS `anz_cnf_erp`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE `anz_cnf_erp`;

SET NAMES utf8mb4;
SET time_zone = '+06:00';

-- ============================================================================
-- GROUP A: SAAS & TENANT TABLES
-- ============================================================================

CREATE TABLE subscription_plans (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(400) NOT NULL DEFAULT '',
  monthly_price_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  annual_price_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  max_users INT UNSIGNED NOT NULL DEFAULT 5,
  max_jobs INT UNSIGNED NOT NULL DEFAULT 100,
  storage_quota_mb INT UNSIGNED NOT NULL DEFAULT 1024,
  document_upload_limit INT UNSIGNED NOT NULL DEFAULT 500,
  duration_days INT UNSIGNED NOT NULL DEFAULT 30,
  enabled_modules JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tenants (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(200) NOT NULL,
  trade_name VARCHAR(200) NOT NULL DEFAULT '',
  email VARCHAR(190) NOT NULL,
  phone VARCHAR(50) NOT NULL DEFAULT '',
  status ENUM('active','trial','suspended','expired') NOT NULL DEFAULT 'trial',
  plan_id BIGINT UNSIGNED NOT NULL,
  trial_ends_at DATETIME NULL,
  subscription_expires_at DATETIME NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Dhaka',
  base_currency CHAR(3) NOT NULL DEFAULT 'BDT',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tenants_status (status),
  CONSTRAINT fk_tenants_plan FOREIGN KEY (plan_id) REFERENCES subscription_plans(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tenant_subscriptions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  plan_id BIGINT UNSIGNED NOT NULL,
  status ENUM('active','trial','expired','cancelled') NOT NULL DEFAULT 'active',
  billing_cycle ENUM('monthly','annual') NOT NULL DEFAULT 'monthly',
  amount_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  payment_ref VARCHAR(120) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tenant_subs_tenant_status (tenant_id, status),
  CONSTRAINT fk_tenant_subs_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_tenant_subs_plan FOREIGN KEY (plan_id) REFERENCES subscription_plans(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tenant_settings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  setting_key VARCHAR(120) NOT NULL,
  setting_value TEXT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tenant_settings_key (tenant_id, setting_key),
  CONSTRAINT fk_tenant_settings_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tenant_domains (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  domain_name VARCHAR(190) NOT NULL UNIQUE,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  ssl_verified TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tenant_domains_tenant (tenant_id),
  CONSTRAINT fk_tenant_domains_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE roles (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NULL,
  slug VARCHAR(80) NOT NULL,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(300) NOT NULL DEFAULT '',
  is_system TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_roles_tenant_slug (tenant_id, slug),
  CONSTRAINT fk_roles_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE permissions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  module VARCHAR(60) NOT NULL,
  action VARCHAR(40) NOT NULL,
  code VARCHAR(100) NOT NULL UNIQUE,
  description VARCHAR(255) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE role_permissions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_id BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_role_perm (role_id, permission_id),
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_perm FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NULL,
  firebase_uid VARCHAR(128) NULL UNIQUE,
  email VARCHAR(190) NOT NULL UNIQUE,
  full_name VARCHAR(160) NOT NULL,
  phone VARCHAR(50) NOT NULL DEFAULT '',
  designation VARCHAR(120) NOT NULL DEFAULT '',
  password_hash VARCHAR(255) NULL,
  is_super_admin TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('active','inactive','locked') NOT NULL DEFAULT 'active',
  failed_login_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  last_login_at DATETIME NULL,
  preferred_language ENUM('en','bn') NOT NULL DEFAULT 'en',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_tenant_status (tenant_id, status),
  CONSTRAINT fk_users_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_roles (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  role_id BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_user_role (user_id, role_id),
  INDEX idx_user_roles_tenant_user (tenant_id, user_id),
  CONSTRAINT fk_ur_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_ur_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ur_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE login_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  tenant_id BIGINT UNSIGNED NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  auth_provider ENUM('local','firebase') NOT NULL DEFAULT 'local',
  ip_address VARCHAR(64) NOT NULL DEFAULT '',
  user_agent VARCHAR(255) NOT NULL DEFAULT '',
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_login_sessions_user_revoked (user_id, revoked_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_sessions_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- GROUP B: COMPANY & CLIENT TABLES
-- ============================================================================

CREATE TABLE companies (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL UNIQUE,
  registered_name VARCHAR(220) NOT NULL,
  trade_name VARCHAR(220) NOT NULL DEFAULT '',
  logo_url VARCHAR(500) NOT NULL DEFAULT '',
  address TEXT NULL,
  city VARCHAR(100) NOT NULL DEFAULT 'Chattogram',
  phone VARCHAR(50) NOT NULL DEFAULT '',
  email VARCHAR(190) NOT NULL DEFAULT '',
  website VARCHAR(200) NOT NULL DEFAULT '',
  trade_license_no VARCHAR(100) NOT NULL DEFAULT '',
  bin_number VARCHAR(80) NOT NULL DEFAULT '',
  tin_number VARCHAR(80) NOT NULL DEFAULT '',
  cnf_license_no VARCHAR(120) NOT NULL DEFAULT '',
  customs_reg_ref VARCHAR(120) NOT NULL DEFAULT '',
  authorized_person VARCHAR(160) NOT NULL DEFAULT '',
  bank_name VARCHAR(150) NOT NULL DEFAULT '',
  bank_branch VARCHAR(150) NOT NULL DEFAULT '',
  bank_account_no VARCHAR(80) NOT NULL DEFAULT '',
  bank_routing_no VARCHAR(40) NOT NULL DEFAULT '',
  financial_year_start VARCHAR(10) NOT NULL DEFAULT '07-01',
  invoice_prefix VARCHAR(20) NOT NULL DEFAULT 'INV-',
  job_prefix_import VARCHAR(20) NOT NULL DEFAULT 'IMP-',
  job_prefix_export VARCHAR(20) NOT NULL DEFAULT 'EXP-',
  default_currency CHAR(3) NOT NULL DEFAULT 'BDT',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_companies_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE clients (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  client_code VARCHAR(40) NOT NULL,
  company_name VARCHAR(220) NOT NULL,
  category ENUM('Importer','Exporter','Importer & Exporter','Corporate Client') NOT NULL DEFAULT 'Importer',
  contact_person VARCHAR(160) NOT NULL DEFAULT '',
  phone VARCHAR(50) NOT NULL DEFAULT '',
  email VARCHAR(190) NOT NULL DEFAULT '',
  address TEXT NULL,
  bin_number VARCHAR(80) NOT NULL DEFAULT '',
  tin_number VARCHAR(80) NOT NULL DEFAULT '',
  trade_license_no VARCHAR(100) NOT NULL DEFAULT '',
  bank_info VARCHAR(255) NOT NULL DEFAULT '',
  credit_limit_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  outstanding_balance_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  advance_balance_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  payment_terms_days INT UNSIGNED NOT NULL DEFAULT 30,
  follow_up_notes TEXT NULL,
  status ENUM('active','inactive','on_hold') NOT NULL DEFAULT 'active',
  deleted_at DATETIME NULL,
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_clients_tenant_id (tenant_id, id),
  UNIQUE KEY uq_clients_tenant_code (tenant_id, client_code),
  INDEX idx_clients_tenant_status (tenant_id, status),
  CONSTRAINT fk_clients_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE client_contacts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  client_id BIGINT UNSIGNED NOT NULL,
  contact_name VARCHAR(150) NOT NULL,
  designation VARCHAR(100) NOT NULL DEFAULT '',
  phone VARCHAR(50) NOT NULL DEFAULT '',
  email VARCHAR(190) NOT NULL DEFAULT '',
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_client_contacts_tenant_client (tenant_id, client_id),
  CONSTRAINT fk_client_contacts_client FOREIGN KEY (tenant_id, client_id) REFERENCES clients(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE client_documents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  client_id BIGINT UNSIGNED NOT NULL,
  doc_type ENUM('Trade License','BIN','TIN','IRC','ERC','Authorization','Other') NOT NULL,
  reference_no VARCHAR(120) NOT NULL DEFAULT '',
  storage_key VARCHAR(255) NOT NULL,
  expiry_date DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_client_docs_tenant_client (tenant_id, client_id),
  CONSTRAINT fk_client_docs_client FOREIGN KEY (tenant_id, client_id) REFERENCES clients(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE client_addresses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  client_id BIGINT UNSIGNED NOT NULL,
  address_type ENUM('Office','Billing','Factory','Warehouse') NOT NULL DEFAULT 'Office',
  street_address TEXT NOT NULL,
  city VARCHAR(100) NOT NULL DEFAULT 'Chattogram',
  postal_code VARCHAR(20) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_client_addr_tenant_client (tenant_id, client_id),
  CONSTRAINT fk_client_addr_client FOREIGN KEY (tenant_id, client_id) REFERENCES clients(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE client_credit_limits (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  client_id BIGINT UNSIGNED NOT NULL,
  credit_limit_bdt DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  effective_from DATE NOT NULL,
  approved_by BIGINT UNSIGNED NULL,
  remarks VARCHAR(300) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_client_credit_tenant_client (tenant_id, client_id),
  CONSTRAINT fk_client_credit_client FOREIGN KEY (tenant_id, client_id) REFERENCES clients(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE client_ledger_settings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id BIGINT UNSIGNED NOT NULL,
  client_id BIGINT UNSIGNED NOT NULL,
  receivable_account_code VARCHAR(30) NOT NULL DEFAULT '1200',
  advance_account_code VARCHAR(30) NOT NULL DEFAULT '2200',
  disbursement_account_code VARCHAR(30) NOT NULL DEFAULT '1350',
  UNIQUE KEY uq_client_ledger_cfg (tenant_id, client_id),
  CONSTRAINT fk_client_ledger_cfg_client FOREIGN KEY (tenant_id, client_id) REFERENCES clients(tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
