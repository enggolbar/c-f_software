CREATE TABLE `audit_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int,
	`user_id` int,
	`user_email` text NOT NULL DEFAULT ('system'),
	`action` varchar(191) NOT NULL,
	`module` text NOT NULL,
	`resource_type` text NOT NULL DEFAULT (''),
	`resource_id` text NOT NULL DEFAULT (''),
	`ip_address` text NOT NULL DEFAULT (''),
	`details` json NOT NULL DEFAULT ('{}'),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `client_invoice_payments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`invoice_id` int NOT NULL,
	`voucher_id` int NOT NULL,
	`payment_date` text NOT NULL,
	`amount_bdt` decimal(18,2) NOT NULL,
	`payment_account_code` text NOT NULL,
	`payment_account_name` text NOT NULL,
	`reference_no` text NOT NULL DEFAULT (''),
	`created_by` int,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `client_invoice_payments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `clients` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`client_code` varchar(191) NOT NULL,
	`company_name` text NOT NULL,
	`category` varchar(191) NOT NULL DEFAULT 'Importer',
	`contact_person` text NOT NULL DEFAULT (''),
	`phone` text NOT NULL DEFAULT (''),
	`email` varchar(191) NOT NULL DEFAULT '',
	`address` text NOT NULL DEFAULT (''),
	`bin_number` text NOT NULL DEFAULT (''),
	`tin_number` text NOT NULL DEFAULT (''),
	`irc_number` text NOT NULL DEFAULT (''),
	`erc_number` text NOT NULL DEFAULT (''),
	`trade_license_no` text NOT NULL DEFAULT (''),
	`bank_info` text NOT NULL DEFAULT (''),
	`credit_limit_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`outstanding_balance_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`advance_balance_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`payment_terms_days` int NOT NULL DEFAULT 30,
	`follow_up_notes` text NOT NULL DEFAULT (''),
	`status` varchar(191) NOT NULL DEFAULT 'active',
	`created_by` int,
	`updated_by` int,
	`deleted_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `clients_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_clients_tenant_code` UNIQUE(`tenant_id`,`client_code`),
	CONSTRAINT `uq_clients_tenant_id` UNIQUE(`tenant_id`,`id`)
);
--> statement-breakpoint
CREATE TABLE `companies` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`registered_name` text NOT NULL,
	`trade_name` text NOT NULL DEFAULT (''),
	`logo_url` text NOT NULL DEFAULT (''),
	`address` text NOT NULL DEFAULT (''),
	`city` text NOT NULL DEFAULT ('Chattogram'),
	`phone` text NOT NULL DEFAULT (''),
	`email` varchar(191) NOT NULL DEFAULT '',
	`website` text NOT NULL DEFAULT (''),
	`trade_license_no` text NOT NULL DEFAULT (''),
	`bin_number` text NOT NULL DEFAULT (''),
	`tin_number` text NOT NULL DEFAULT (''),
	`cnf_license_no` text NOT NULL DEFAULT (''),
	`customs_reg_ref` text NOT NULL DEFAULT (''),
	`authorized_person` text NOT NULL DEFAULT (''),
	`bank_name` text NOT NULL DEFAULT (''),
	`bank_branch` text NOT NULL DEFAULT (''),
	`bank_account_no` text NOT NULL DEFAULT (''),
	`bank_routing_no` text NOT NULL DEFAULT (''),
	`financial_year_start` text NOT NULL DEFAULT ('07-01'),
	`invoice_prefix` text NOT NULL DEFAULT ('INV-'),
	`job_prefix_import` text NOT NULL DEFAULT ('IMP-'),
	`job_prefix_export` text NOT NULL DEFAULT ('EXP-'),
	`default_currency` text NOT NULL DEFAULT ('BDT'),
	`updated_by` int,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `companies_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_companies_tenant` UNIQUE(`tenant_id`)
);
--> statement-breakpoint
CREATE TABLE `customs_declarations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`job_id` int NOT NULL,
	`declaration_type` text NOT NULL DEFAULT ('Bill of Entry'),
	`be_number` text NOT NULL,
	`be_date` text NOT NULL DEFAULT (''),
	`customs_office` text NOT NULL DEFAULT ('Custom House Chattogram'),
	`assessment_number` text NOT NULL DEFAULT (''),
	`hs_code` text NOT NULL DEFAULT (''),
	`assessable_value_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`customs_duty_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`regulatory_duty_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`supplementary_duty_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`vat_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`advance_tax_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`ait_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`total_duty_tax_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`assessment_status` varchar(191) NOT NULL DEFAULT 'Prepared',
	`payment_challan_ref` text NOT NULL DEFAULT (''),
	`release_order_ref` text NOT NULL DEFAULT (''),
	`verification_status` text NOT NULL DEFAULT ('Pending Verification'),
	`query_remarks` text NOT NULL DEFAULT (''),
	`created_by` int,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `customs_declarations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `document_assets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`client_id` int,
	`job_id` int,
	`title` text NOT NULL,
	`document_type` text NOT NULL DEFAULT ('Other'),
	`reference` text NOT NULL DEFAULT (''),
	`job_number` varchar(191) NOT NULL DEFAULT '',
	`client_name` text NOT NULL DEFAULT (''),
	`expiry_date` text NOT NULL DEFAULT (''),
	`verification_status` text NOT NULL DEFAULT ('Pending Verification'),
	`verified_by` int,
	`verified_at` datetime(3),
	`verification_remarks` text NOT NULL DEFAULT (''),
	`file_name` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` int NOT NULL,
	`file_data_base64` longtext NOT NULL,
	`uploaded_by` int,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `document_assets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `invoice_adjustments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`invoice_id` int NOT NULL,
	`note_number` varchar(191) NOT NULL,
	`note_type` text NOT NULL,
	`note_date` text NOT NULL,
	`amount_bdt` decimal(18,2) NOT NULL,
	`reason` text NOT NULL,
	`voucher_id` int NOT NULL,
	`created_by` int,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `invoice_adjustments_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_invoice_adjustments_tenant_number` UNIQUE(`tenant_id`,`note_number`)
);
--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`invoice_number` varchar(191) NOT NULL,
	`invoice_type` text NOT NULL DEFAULT ('Service Invoice'),
	`client_id` int NOT NULL,
	`job_id` int,
	`invoice_date` text NOT NULL,
	`due_date` varchar(191) NOT NULL DEFAULT '',
	`service_amount_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`recoverable_amount_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`vat_amount_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`total_amount_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`paid_amount_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`status` varchar(191) NOT NULL DEFAULT 'Issued',
	`notes` text NOT NULL DEFAULT (''),
	`created_by` int,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `invoices_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_invoices_tenant_number` UNIQUE(`tenant_id`,`invoice_number`),
	CONSTRAINT `uq_invoices_tenant_id` UNIQUE(`tenant_id`,`id`)
);
--> statement-breakpoint
CREATE TABLE `job_status_history` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`job_id` int NOT NULL,
	`step_number` int NOT NULL DEFAULT 1,
	`status_label` text NOT NULL,
	`remarks` text NOT NULL DEFAULT (''),
	`changed_by` int,
	`changed_by_email` text NOT NULL DEFAULT ('system'),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `job_status_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`job_number` varchar(191) NOT NULL,
	`job_type` text NOT NULL DEFAULT ('Import'),
	`client_id` int NOT NULL,
	`port_name` text NOT NULL DEFAULT ('Chattogram Port'),
	`customs_house` text NOT NULL DEFAULT ('Custom House Chattogram'),
	`lc_number` text NOT NULL DEFAULT (''),
	`bl_number` text NOT NULL DEFAULT (''),
	`commercial_invoice_no` text NOT NULL DEFAULT (''),
	`commercial_invoice_date` text NOT NULL DEFAULT (''),
	`packing_list_no` text NOT NULL DEFAULT (''),
	`lc_payment_terms` text NOT NULL DEFAULT (''),
	`payment_method` text NOT NULL DEFAULT (''),
	`be_number` text NOT NULL DEFAULT (''),
	`delivery_order_no` text NOT NULL DEFAULT (''),
	`final_delivery_date` text NOT NULL DEFAULT (''),
	`shipping_bill_no` text NOT NULL DEFAULT (''),
	`leo_number` text NOT NULL DEFAULT (''),
	`examination_status` text NOT NULL DEFAULT ('Pending'),
	`vessel_name` text NOT NULL DEFAULT (''),
	`voyage_no` text NOT NULL DEFAULT (''),
	`container_number` text NOT NULL DEFAULT (''),
	`hs_code` text NOT NULL DEFAULT (''),
	`goods_description` text NOT NULL DEFAULT (''),
	`invoice_currency` text NOT NULL DEFAULT ('USD'),
	`invoice_value` decimal(18,2) NOT NULL DEFAULT '0.00',
	`exchange_rate` decimal(12,4) NOT NULL DEFAULT '119.5000',
	`service_revenue_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`recoverable_expenses_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`direct_costs_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`status` varchar(191) NOT NULL DEFAULT 'Job Opening & Client Authorization',
	`workflow_step` int NOT NULL DEFAULT 1,
	`igm_reference` text NOT NULL DEFAULT (''),
	`exp_reference` text NOT NULL DEFAULT (''),
	`eta_date` text NOT NULL DEFAULT (''),
	`assigned_user_id` int,
	`remarks` text NOT NULL DEFAULT (''),
	`created_by` int,
	`updated_by` int,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `jobs_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_jobs_tenant_id` UNIQUE(`tenant_id`,`id`),
	CONSTRAINT `uq_jobs_tenant_number` UNIQUE(`tenant_id`,`job_number`)
);
--> statement-breakpoint
CREATE TABLE `journal_entries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`voucher_id` int NOT NULL,
	`account_code` text NOT NULL,
	`account_name` text NOT NULL,
	`debit_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`credit_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`line_memo` text NOT NULL DEFAULT (''),
	CONSTRAINT `journal_entries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `journal_vouchers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`voucher_number` varchar(191) NOT NULL,
	`voucher_type` text NOT NULL DEFAULT ('Journal'),
	`voucher_date` varchar(191) NOT NULL,
	`reference_no` text NOT NULL DEFAULT (''),
	`narration` text NOT NULL,
	`total_debit_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`total_credit_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`status` varchar(191) NOT NULL DEFAULT 'Posted',
	`created_by` int,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `journal_vouchers_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_journal_vouchers_tenant_no` UNIQUE(`tenant_id`,`voucher_number`)
);
--> statement-breakpoint
CREATE TABLE `login_sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`tenant_id` int,
	`token_hash` varchar(191) NOT NULL,
	`auth_provider` text NOT NULL DEFAULT ('local'),
	`ip_address` text NOT NULL DEFAULT (''),
	`user_agent` text NOT NULL DEFAULT (''),
	`expires_at` datetime(3) NOT NULL,
	`revoked_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `login_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `login_sessions_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `permissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`module` text NOT NULL,
	`action` varchar(191) NOT NULL,
	`code` varchar(191) NOT NULL,
	`description` text NOT NULL DEFAULT (''),
	CONSTRAINT `permissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_permissions_code` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `port_containers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`job_id` int NOT NULL,
	`container_number` text NOT NULL,
	`container_size_type` text NOT NULL DEFAULT ('40ft HC'),
	`shipping_line` text NOT NULL DEFAULT (''),
	`vessel_name` text NOT NULL DEFAULT (''),
	`voyage_no` text NOT NULL DEFAULT (''),
	`port_name` text NOT NULL DEFAULT ('Chattogram Port'),
	`terminal_name` text NOT NULL DEFAULT ('New Mooring Container Terminal (NCT)'),
	`discharge_date` text NOT NULL DEFAULT (''),
	`delivery_order_no` text NOT NULL DEFAULT (''),
	`gate_pass_no` text NOT NULL DEFAULT (''),
	`port_charges_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`demurrage_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`detention_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`empty_return_date` text NOT NULL DEFAULT (''),
	`movement_status` varchar(191) NOT NULL DEFAULT 'At Port Yard',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `port_containers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `role_permissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`role_id` int NOT NULL,
	`permission_id` int NOT NULL,
	CONSTRAINT `role_permissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_role_permissions_pair` UNIQUE(`role_id`,`permission_id`)
);
--> statement-breakpoint
CREATE TABLE `roles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int,
	`slug` varchar(191) NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL DEFAULT (''),
	`is_system` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `roles_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `subscription_plans` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(191) NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL DEFAULT (''),
	`monthly_price_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`annual_price_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`max_users` int NOT NULL DEFAULT 5,
	`max_jobs` int NOT NULL DEFAULT 100,
	`storage_quota_mb` int NOT NULL DEFAULT 1024,
	`document_upload_limit` int NOT NULL DEFAULT 500,
	`duration_days` int NOT NULL DEFAULT 30,
	`enabled_modules` json NOT NULL DEFAULT ('[]'),
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `subscription_plans_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_subscription_plans_code` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `supplier_bill_payments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`bill_id` int NOT NULL,
	`voucher_id` int NOT NULL,
	`payment_date` text NOT NULL,
	`amount_bdt` decimal(18,2) NOT NULL,
	`payment_account_code` text NOT NULL,
	`payment_account_name` text NOT NULL,
	`reference_no` text NOT NULL DEFAULT (''),
	`created_by` int,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `supplier_bill_payments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `supplier_bills` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`bill_number` varchar(191) NOT NULL,
	`supplier_invoice_number` text NOT NULL DEFAULT (''),
	`supplier_name` text NOT NULL,
	`supplier_phone` text NOT NULL DEFAULT (''),
	`vendor_id` int,
	`bill_date` text NOT NULL,
	`due_date` varchar(191) NOT NULL DEFAULT '',
	`description` text NOT NULL,
	`job_id` int,
	`expense_account_code` text NOT NULL,
	`expense_account_name` text NOT NULL,
	`net_amount_bdt` decimal(18,2) NOT NULL,
	`vat_amount_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`total_amount_bdt` decimal(18,2) NOT NULL,
	`paid_amount_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`status` varchar(191) NOT NULL DEFAULT 'Unpaid',
	`voucher_id` int,
	`created_by` int,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `supplier_bills_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_supplier_bills_tenant_number` UNIQUE(`tenant_id`,`bill_number`),
	CONSTRAINT `uq_supplier_bills_tenant_id` UNIQUE(`tenant_id`,`id`)
);
--> statement-breakpoint
CREATE TABLE `tenant_subscriptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`plan_id` int NOT NULL,
	`status` varchar(191) NOT NULL DEFAULT 'active',
	`billing_cycle` text NOT NULL DEFAULT ('monthly'),
	`amount_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`started_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`expires_at` datetime(3) NOT NULL,
	`payment_ref` text NOT NULL DEFAULT (''),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `tenant_subscriptions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tenants` (
	`id` int AUTO_INCREMENT NOT NULL,
	`company_code` varchar(191) NOT NULL,
	`name` text NOT NULL,
	`trade_name` text NOT NULL DEFAULT (''),
	`email` varchar(191) NOT NULL,
	`phone` text NOT NULL DEFAULT (''),
	`status` varchar(191) NOT NULL DEFAULT 'trial',
	`plan_id` int NOT NULL,
	`trial_ends_at` datetime(3),
	`subscription_expires_at` datetime(3),
	`timezone` text NOT NULL DEFAULT ('Asia/Dhaka'),
	`base_currency` text NOT NULL DEFAULT ('BDT'),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `tenants_id` PRIMARY KEY(`id`),
	CONSTRAINT `tenants_company_code_unique` UNIQUE(`company_code`),
	CONSTRAINT `uq_tenants_company_code` UNIQUE(`company_code`)
);
--> statement-breakpoint
CREATE TABLE `transport_trips` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`job_id` int NOT NULL,
	`challan_number` text NOT NULL,
	`transporter_name` text NOT NULL,
	`vehicle_reg_no` text NOT NULL,
	`driver_name` text NOT NULL,
	`driver_phone` text NOT NULL DEFAULT (''),
	`pickup_location` text NOT NULL DEFAULT ('Chattogram Port NCT Gate'),
	`delivery_location` text NOT NULL,
	`trip_rent_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`fuel_toll_expense_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`driver_expense_bdt` decimal(18,2) NOT NULL DEFAULT '0.00',
	`status` varchar(191) NOT NULL DEFAULT 'Scheduled',
	`dispatch_date` text NOT NULL DEFAULT (''),
	`delivery_date` text NOT NULL DEFAULT (''),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `transport_trips_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_roles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int,
	`user_id` int NOT NULL,
	`role_id` int NOT NULL,
	CONSTRAINT `user_roles_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_user_roles_pair` UNIQUE(`user_id`,`role_id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int,
	`firebase_uid` varchar(191),
	`email` varchar(191) NOT NULL,
	`full_name` text NOT NULL,
	`phone` text NOT NULL DEFAULT (''),
	`designation` text NOT NULL DEFAULT (''),
	`password_hash` text,
	`is_super_admin` boolean NOT NULL DEFAULT false,
	`status` varchar(191) NOT NULL DEFAULT 'active',
	`failed_login_attempts` int NOT NULL DEFAULT 0,
	`locked_until` datetime(3),
	`last_login_at` datetime(3),
	`preferred_language` text NOT NULL DEFAULT ('en'),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_firebase_uid_unique` UNIQUE(`firebase_uid`),
	CONSTRAINT `uq_users_email` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `vendors` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`vendor_code` varchar(191) NOT NULL,
	`company_name` text NOT NULL,
	`category` varchar(191) NOT NULL DEFAULT 'General Supplier',
	`contact_person` text NOT NULL DEFAULT (''),
	`phone` text NOT NULL DEFAULT (''),
	`email` varchar(191) NOT NULL DEFAULT '',
	`address` text NOT NULL DEFAULT (''),
	`bin_number` text NOT NULL DEFAULT (''),
	`tin_number` text NOT NULL DEFAULT (''),
	`bank_info` text NOT NULL DEFAULT (''),
	`payment_terms_days` int NOT NULL DEFAULT 30,
	`status` varchar(191) NOT NULL DEFAULT 'active',
	`created_by` int,
	`updated_by` int,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `vendors_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_vendors_tenant_code` UNIQUE(`tenant_id`,`vendor_code`),
	CONSTRAINT `uq_vendors_tenant_id` UNIQUE(`tenant_id`,`id`)
);
--> statement-breakpoint
CREATE TABLE `workflow_records` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`module_key` varchar(191) NOT NULL,
	`data` json NOT NULL DEFAULT ('{}'),
	`created_by` int,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `workflow_records_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `client_invoice_payments` ADD CONSTRAINT `client_invoice_payments_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `client_invoice_payments` ADD CONSTRAINT `client_invoice_payments_voucher_id_journal_vouchers_id_fk` FOREIGN KEY (`voucher_id`) REFERENCES `journal_vouchers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `client_invoice_payments` ADD CONSTRAINT `client_invoice_payments_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `client_invoice_payments` ADD CONSTRAINT `client_invoice_payments_tenant_id_invoice_id_invoices_tenant_id_id_fk` FOREIGN KEY (`tenant_id`,`invoice_id`) REFERENCES `invoices`(`tenant_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `clients` ADD CONSTRAINT `clients_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `clients` ADD CONSTRAINT `clients_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `clients` ADD CONSTRAINT `clients_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `companies` ADD CONSTRAINT `companies_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `companies` ADD CONSTRAINT `companies_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `customs_declarations` ADD CONSTRAINT `customs_declarations_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `customs_declarations` ADD CONSTRAINT `customs_declarations_job_id_jobs_id_fk` FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `customs_declarations` ADD CONSTRAINT `customs_declarations_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `document_assets` ADD CONSTRAINT `document_assets_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `document_assets` ADD CONSTRAINT `document_assets_verified_by_users_id_fk` FOREIGN KEY (`verified_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `document_assets` ADD CONSTRAINT `document_assets_uploaded_by_users_id_fk` FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `document_assets` ADD CONSTRAINT `fk_document_assets_client` FOREIGN KEY (`tenant_id`,`client_id`) REFERENCES `clients`(`tenant_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `document_assets` ADD CONSTRAINT `fk_document_assets_job` FOREIGN KEY (`tenant_id`,`job_id`) REFERENCES `jobs`(`tenant_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invoice_adjustments` ADD CONSTRAINT `invoice_adjustments_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invoice_adjustments` ADD CONSTRAINT `invoice_adjustments_voucher_id_journal_vouchers_id_fk` FOREIGN KEY (`voucher_id`) REFERENCES `journal_vouchers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invoice_adjustments` ADD CONSTRAINT `invoice_adjustments_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invoice_adjustments` ADD CONSTRAINT `fk_invoice_adjustments_invoice` FOREIGN KEY (`tenant_id`,`invoice_id`) REFERENCES `invoices`(`tenant_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_client_id_clients_id_fk` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `job_status_history` ADD CONSTRAINT `job_status_history_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `job_status_history` ADD CONSTRAINT `job_status_history_job_id_jobs_id_fk` FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `job_status_history` ADD CONSTRAINT `job_status_history_changed_by_users_id_fk` FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `jobs` ADD CONSTRAINT `jobs_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `jobs` ADD CONSTRAINT `jobs_client_id_clients_id_fk` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `jobs` ADD CONSTRAINT `jobs_assigned_user_id_users_id_fk` FOREIGN KEY (`assigned_user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `jobs` ADD CONSTRAINT `jobs_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `jobs` ADD CONSTRAINT `jobs_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `journal_entries` ADD CONSTRAINT `journal_entries_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `journal_entries` ADD CONSTRAINT `journal_entries_voucher_id_journal_vouchers_id_fk` FOREIGN KEY (`voucher_id`) REFERENCES `journal_vouchers`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `journal_vouchers` ADD CONSTRAINT `journal_vouchers_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `journal_vouchers` ADD CONSTRAINT `journal_vouchers_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `login_sessions` ADD CONSTRAINT `login_sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `login_sessions` ADD CONSTRAINT `login_sessions_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `port_containers` ADD CONSTRAINT `port_containers_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `port_containers` ADD CONSTRAINT `port_containers_job_id_jobs_id_fk` FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permission_id_permissions_id_fk` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `roles` ADD CONSTRAINT `roles_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `supplier_bill_payments` ADD CONSTRAINT `supplier_bill_payments_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `supplier_bill_payments` ADD CONSTRAINT `supplier_bill_payments_voucher_id_journal_vouchers_id_fk` FOREIGN KEY (`voucher_id`) REFERENCES `journal_vouchers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `supplier_bill_payments` ADD CONSTRAINT `supplier_bill_payments_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `supplier_bill_payments` ADD CONSTRAINT `supplier_bill_payments_tenant_id_bill_id_supplier_bills_tenant_id_id_fk` FOREIGN KEY (`tenant_id`,`bill_id`) REFERENCES `supplier_bills`(`tenant_id`,`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `supplier_bills` ADD CONSTRAINT `supplier_bills_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `supplier_bills` ADD CONSTRAINT `supplier_bills_job_id_jobs_id_fk` FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `supplier_bills` ADD CONSTRAINT `supplier_bills_voucher_id_journal_vouchers_id_fk` FOREIGN KEY (`voucher_id`) REFERENCES `journal_vouchers`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `supplier_bills` ADD CONSTRAINT `supplier_bills_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `supplier_bills` ADD CONSTRAINT `supplier_bills_tenant_id_job_id_jobs_tenant_id_id_fk` FOREIGN KEY (`tenant_id`,`job_id`) REFERENCES `jobs`(`tenant_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `supplier_bills` ADD CONSTRAINT `supplier_bills_tenant_id_vendor_id_vendors_tenant_id_id_fk` FOREIGN KEY (`tenant_id`,`vendor_id`) REFERENCES `vendors`(`tenant_id`,`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tenant_subscriptions` ADD CONSTRAINT `tenant_subscriptions_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tenant_subscriptions` ADD CONSTRAINT `tenant_subscriptions_plan_id_subscription_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `subscription_plans`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tenants` ADD CONSTRAINT `tenants_plan_id_subscription_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `subscription_plans`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `transport_trips` ADD CONSTRAINT `transport_trips_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `transport_trips` ADD CONSTRAINT `transport_trips_job_id_jobs_id_fk` FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vendors` ADD CONSTRAINT `vendors_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vendors` ADD CONSTRAINT `vendors_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vendors` ADD CONSTRAINT `vendors_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `workflow_records` ADD CONSTRAINT `workflow_records_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `workflow_records` ADD CONSTRAINT `workflow_records_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_audit_logs_tenant_created` ON `audit_logs` (`tenant_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_logs_action` ON `audit_logs` (`action`);--> statement-breakpoint
CREATE INDEX `idx_client_invoice_payments_tenant_invoice` ON `client_invoice_payments` (`tenant_id`,`invoice_id`);--> statement-breakpoint
CREATE INDEX `idx_clients_tenant_status` ON `clients` (`tenant_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_clients_tenant_category` ON `clients` (`tenant_id`,`category`);--> statement-breakpoint
CREATE INDEX `idx_customs_decl_tenant_job` ON `customs_declarations` (`tenant_id`,`job_id`);--> statement-breakpoint
CREATE INDEX `idx_customs_decl_tenant_status` ON `customs_declarations` (`tenant_id`,`assessment_status`);--> statement-breakpoint
CREATE INDEX `idx_document_assets_tenant_created` ON `document_assets` (`tenant_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_document_assets_tenant_job` ON `document_assets` (`tenant_id`,`job_id`);--> statement-breakpoint
CREATE INDEX `idx_invoice_adjustments_tenant_invoice` ON `invoice_adjustments` (`tenant_id`,`invoice_id`);--> statement-breakpoint
CREATE INDEX `idx_invoices_tenant_client` ON `invoices` (`tenant_id`,`client_id`);--> statement-breakpoint
CREATE INDEX `idx_job_status_history_tenant_job` ON `job_status_history` (`tenant_id`,`job_id`);--> statement-breakpoint
CREATE INDEX `idx_jobs_tenant_status` ON `jobs` (`tenant_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_jobs_tenant_client` ON `jobs` (`tenant_id`,`client_id`);--> statement-breakpoint
CREATE INDEX `idx_journal_entries_tenant_voucher` ON `journal_entries` (`tenant_id`,`voucher_id`);--> statement-breakpoint
CREATE INDEX `idx_journal_vouchers_tenant_date` ON `journal_vouchers` (`tenant_id`,`voucher_date`);--> statement-breakpoint
CREATE INDEX `idx_login_sessions_user_revoked` ON `login_sessions` (`user_id`,`revoked_at`);--> statement-breakpoint
CREATE INDEX `idx_port_containers_tenant_job` ON `port_containers` (`tenant_id`,`job_id`);--> statement-breakpoint
CREATE INDEX `idx_port_containers_tenant_status` ON `port_containers` (`tenant_id`,`movement_status`);--> statement-breakpoint
CREATE INDEX `idx_roles_tenant_slug` ON `roles` (`tenant_id`,`slug`);--> statement-breakpoint
CREATE INDEX `idx_supplier_bill_payments_tenant_bill` ON `supplier_bill_payments` (`tenant_id`,`bill_id`);--> statement-breakpoint
CREATE INDEX `idx_supplier_bills_tenant_due` ON `supplier_bills` (`tenant_id`,`due_date`,`status`);--> statement-breakpoint
CREATE INDEX `idx_tenant_subscriptions_tenant_status` ON `tenant_subscriptions` (`tenant_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_tenants_status` ON `tenants` (`status`);--> statement-breakpoint
CREATE INDEX `idx_transport_trips_tenant_job` ON `transport_trips` (`tenant_id`,`job_id`);--> statement-breakpoint
CREATE INDEX `idx_user_roles_tenant_user` ON `user_roles` (`tenant_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `idx_users_tenant_status` ON `users` (`tenant_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_vendors_tenant_status` ON `vendors` (`tenant_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_workflow_records_tenant_module` ON `workflow_records` (`tenant_id`,`module_key`);