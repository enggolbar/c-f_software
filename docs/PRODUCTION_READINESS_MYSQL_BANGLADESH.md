# ANZ C&F ERP: MySQL Production Readiness Plan

**Decision:** MySQL 8.0+ / InnoDB / `utf8mb4` is the target production database. The active application must not be deployed until its runtime, migrations, and operational procedures all use this same database.

## Current implementation status (updated 2 December 2026)

- The active API now uses `mysql2`, Drizzle's MySQL schema/runtime, and MySQL query behavior. PostgreSQL-only `RETURNING`, `ON CONFLICT`, `ILIKE`, and numeric cast usage has been removed from active API routes.
- The authoritative 27-table schema is `src/db/schema.ts`; Drizzle generated a fresh MySQL migration under `src/db/migrations/mysql/`. `npm run db:migrate` applies it. Historical SQL drafts in `database/migrations/` are not wired to the runtime.
- Insert/update/delete routes read affected rows through MySQL-compatible helpers. Production initialization now seeds only global plans, permissions, and roles, not sample business companies or transactions.
- TypeScript compile passes after the conversion. A MySQL server was not available in this workspace, so clean-database migration execution, route smoke tests, concurrency behavior, and Hostinger connectivity remain unverified.
- Initial-admin claim atomicity, full accounting and payment-allocation controls, tenant-composite constraints on every relationship, backup/restore verification, and security review remain production-readiness tasks.

## Implementation order

### P0 — MySQL runtime and deployment gate

- [x] Replace PostgreSQL runtime/schema/config with MySQL 8.x, environment-backed connection settings, a generated MySQL schema migration, and MySQL-compatible route/seeder queries.
- [ ] Run migrations against a clean MySQL database and complete route smoke tests and production build against the target deployment environment.
- Add a migration journal, forward-only migration policy, least-privilege runtime database user, TLS in production, connection-pool limits, readiness/liveness checks, and a tested backup/restore runbook.
- Never seed fictitious companies, credentials, or sample transactions on a production boot. Provide a separate explicit development/demo seed command.

### P0 — Identity, tenant isolation, and audit

- Make initial administrator claiming a one-time atomic operation (database uniqueness/lock plus transaction); never attach a new first-run administrator to a randomly selected customer tenant.
- Add composite tenant keys/foreign keys to every tenant-owned relationship, and validate that the referenced client, job, invoice, payment, document, voucher, employee, and account belong to the same tenant.
- Add MySQL integration tests for cross-tenant reads/writes, object-ID tampering, role changes, disabled users, revoked/expired sessions, tenant suspension, and super-admin switching.
- Protect posted financial records with an append-only correction/reversal flow. Record actor, timestamp, before/after values, and reason; restrict direct audit-log mutation at the database-account level.

### P1 — Bangladesh C&F operational workflow

- Model Import and Export as configurable, timestamped milestones with owner, required documents, references, notes, exceptions, and an immutable transition history. Keep NBR/ASYCUDA identifiers as recorded references; do not imply that this ERP is integrated with ASYCUDA unless an authorized, tested interface exists.
- Maintain master data for customs offices, ports/ICDs/off-docks, shipping lines, vessels/voyages, transporters, vehicles, drivers, package/weight units, and currencies. Keep tenant-specific overrides separate from global reference data.
- Track master/house B/L, IGM/manifest, LC and commercial invoice, Bill of Entry/export and assessment references, customs queries/examinations, duty challans and confirmations, release order, delivery order, gate pass, container events, truck dispatch, proof of delivery, demurrage/detention, and job close-out.
- Capture an auditable checklist for required permits/certificates based on commodity and declaration; make the checklist configurable and reviewed by C&F operations staff.

### P1 — Tariff and customs assessment

- Replace the single unversioned HS-code rate assumption with tariff imports by fiscal year/effective date and source publication, HS code, description, unit, CD/RD/SD/VAT/AT/AIT rates, TTI, exemptions/SRO references, verification status, importer-specific concessions, and change history.
- Preserve the tariff version and each declared line's customs value, currency, exchange rate, quantity/unit, origin, rate snapshot, formula inputs, rounding, and manually confirmed assessment on the job. A later tariff import must never rewrite an existing assessment.
- Treat the system's duty result as an estimate until matched to the assessed Bill of Entry/Export. Keep assessment, payment, bank confirmation, and release as distinct states with supporting references.

### P1 — Client billing and finance

- Make collection a transaction: create a uniquely numbered receipt/payment, record date/method/bank or cash account/reference, allocate to one or more invoices, prevent over-allocation, update balances atomically, and post corresponding double-entry lines. Add idempotency protection for retries and concurrent payments.
- Support draft/issued/part-paid/paid/overdue/cancelled/credit-note states; cancellation and corrections must reverse through an authorized audit trail rather than erase posted data.
- Separate service income, recoverable disbursements, direct costs, client funds/advances, vendor payables, tax/VAT liabilities, and company cash/bank. Tie job costing, invoices, expenses, receipts, vouchers, client/vendor ledgers, and trial balance to the same posted ledger.
- Add period closing/locking, chart-of-account controls, voucher numbering, cash/bank reconciliation, aged receivables/payables, job profitability, trial balance, P&L, balance sheet, and exportable audit-ready reports.
- Implement configurable tax/invoice templates only after review by a Bangladesh VAT practitioner. Preserve the fields and sequential numbering needed for applicable Mushak forms and keep tax rules effective-dated.

### P1 — Documents and privacy

- Implement private object storage outside the public web root, per-tenant authorization, random object keys, MIME/content validation, size limits, malware scanning, versioning, download logging, retention and deletion policy, and expiry alerts.
- Store document type, issuer, number, issue/expiry dates, linked job/client, verification state, and uploader. Ensure archived versions cannot be silently overwritten.

### P2 — SaaS and service operations

- Enforce plan limits and enabled modules server-side; implement subscription lifecycle, invoice/payment records for SaaS billing, suspension/grace behavior, tenant data export, and tenant offboarding/retention policy.
- Add job queues for reliable email/SMS/in-app reminders, retries, delivery logs, unsubscribe/consent controls, and alert deduplication.
- Add monitoring for errors, database health, queue backlog, storage use, failed login/authorization events, and scheduled backup verification. Document incident response and restore objectives.
- Complete bilingual UI review, accessible keyboard flows, print/PDF templates, search/filter/pagination, timezone/date handling, and role-specific navigation.

## Release acceptance checklist

- [ ] Fresh MySQL database migrates from zero without manual SQL edits; repeated deploy does not reapply migrations.
- [x] All active routes and seeders use MySQL-compatible queries; no PostgreSQL runtime dependency/config remains.
- [ ] No demo tenant or demo financial data appears in production initialization.
- [ ] CI runs typecheck, production build, unit tests, and integration tests against disposable MySQL 8.0+.
- [ ] Tenant-isolation and financial invariants pass under concurrent requests.
- [ ] Payment receipt, allocation, invoice balance, ledger voucher, and audit event commit or roll back together.
- [ ] A production-like backup has been restored to a clean environment and the result reconciled.
- [ ] C&F staff and a Bangladesh VAT/accounting reviewer sign off on actual forms, milestone names, reports, and tariff rules.
- [ ] ASYCUDA, customs payment, bank, SMS, and email integrations are described as manual/reference-only unless a real authorized integration has passed end-to-end testing.

## Official references reviewed

- Bangladesh Customs currently lists FY 2026–27 operative tariff, Bill of Entry/Export tracking, container tracking, online tariff, and customs reference services: [Bangladesh Customs](https://customs.gov.bd/index.jsf), [Bill of Entry/Export tracking](https://customs.gov.bd/portal/services/billTracking/billTracking.jsf), [Harmonised Tariff](https://customs.gov.bd/portal/services/tariff/index.jsf).
- Customs publishes ASYCUDA World manifest procedures and e-payment guidance; these describe external workflows and do not establish an API available to this application: [General Manifest Procedure](https://awproddc.customs.gov.bd/files/General_Manifest_Procedure.pdf), [Customs e-Payment brochure](https://awproddc.customs.gov.bd/files/e-PaymentBrochureV2.pdf).
- NBR's VAT Rules and compliance guidance identify Mushak 6.3 invoices and record-keeping requirements. Applicable obligations and the exact invoice fields should be confirmed with a qualified local tax adviser before release: [VAT Rules 2016 (amended)](https://nbr.gov.bd/uploads/rules/Authentic_English_Text_VAT_Rules_2016.pdf), [NBR taxpayer responsibilities](https://nbr.gov.bd/taxtypes/vat-compliance-guides/details/8/eng).

## Implementation note

The code-level MySQL conversion is complete, but production deployment remains gated on the unchecked items above—especially applying the migration to a clean MySQL database, route/integration checks, production bootstrap review, and backup/restore verification. Keep live business data out until those checks pass.
