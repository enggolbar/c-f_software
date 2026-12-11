# ANZ C&F ERP — Current Application Architecture

## Application navigation

The interface exposes the requested 16 business areas and their submenu options. Existing purpose-built screens are reused where available; remaining options use tenant-scoped workflow registers (`workflow_records`) with create, search, edit, and delete actions. These registers manage records and statuses but do not imply customs submissions, payroll calculations, scheduled notifications, document storage, or journal posting unless a purpose-built module already provides it.

## Current feature boundaries

- Jobs provide import/export registration and job-costing fields.
- Customs declarations, duties, port references, and delivery details are tracked manually. The application does not file declarations or synchronize with NBR/ASYCUDA or CPA systems.
- Reports currently summarize job records and export the filtered list to CSV. They are not a substitute for audited statements or a complete statutory reporting system.
- Issued customer invoices post receivables, service income, recoverable disbursements, and output VAT as balanced entries. Client receipts post to cash/bank and receivables. Supplier bills post expense/input-VAT and accounts-payable entries; supplier payments post payable settlement against cash/bank. The account ledger derives opening, period, and running balances from posted voucher lines.
- Finance currently has a limited built-in account list and bill-level supplier details. Configurable chart of accounts, supplier master records, bank reconciliation, period close, and tax filing remain future work.
- Automated document storage/verification, HR/payroll calculations, scheduled notifications, vendor payment posting, and complete finance period-close workflows remain future work. Configurable registers provide fields and statuses for these areas, not the above automation.
- Demo access supports sandbox entry/edit actions against sample data in browser memory; reloading resets changes and no demo mutation reaches the database.

## Multi-tenant isolation model

The application is designed for shared database and shared schema tenancy, with tenant ownership enforced in authenticated server context. Tenant-owned queries must be scoped to the authenticated tenant, and cross-tenant administration must remain restricted and auditable.

## Database status

The active API runtime, Drizzle schema, and migration tool now target MySQL 8.x. A generated initial migration is checked in under `src/db/migrations/mysql/`; apply it with `npm run db:migrate`. The conversion compiles, but it has not yet been run against the destination Hostinger MySQL instance. Validate a fresh-database migration, route smoke tests, tenant boundaries, backup/restore, and security hardening before production records are entered. Historical SQL drafts are not used by the app.
