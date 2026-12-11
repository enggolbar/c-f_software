# ANZ C&F ERP

ANZ C&F ERP is a multi-tenant clearing and forwarding workspace for Bangladesh operations. The interface is organized around daily operational work, finance, reporting, and company administration.

> **Database runtime: MySQL 8.x.** The API, Drizzle schema, and generated initial migration now use MySQL (`mysql2`). A fresh Hostinger MySQL database must be migrated with `npm run db:migrate` before the app starts. The code has not yet been exercised against your actual Hostinger database, so verify migration and login on a fresh database before entering live business records. See [Hostinger MySQL deployment guide](docs/MYSQL_SCHEMA_AND_HOSTINGER_GUIDE.md).

The active schema is [src/db/schema.ts](src/db/schema.ts); its initial MySQL migration and Drizzle migration journal live in `src/db/migrations/mysql/`. Apply pending schema migrations with `npm run db:migrate`. The old `.postgres.sql` files are historical and are not used by the application.

## Current application areas

| Area | Available screens | What they cover |
| --- | --- | --- |
| Business areas | 16 proposed menus and their submenu options | Each option opens an existing operational screen or a tenant-scoped workflow register with create, search, edit, and delete actions |
| Existing operational screens | Dashboard, Clients, Import / Export Jobs, Customs, Port & Shipping, Transport, Billing, Vendor Management, Accounting, Reports, Company Profile & System Settings, Users & Roles, Audit | Existing purpose-built modules remain available under the related business area |
| Configurable workflow registers | HR, Tasks, port/customs reference lists, HS codes, tax profiles, individual document, shipment, cost and tracking registers | Store tenant-scoped workflow data in MySQL `workflow_records`; HR and task screens provide linked operational registers |

The sidebar expands to show each submenu. Existing screens use their current permission checks; configurable workflow records require module-specific view, create, edit and delete permissions. In the demo workspace, workflow records are held in demo memory and reset after reload. In the MySQL runtime, records are tenant-scoped. Production initialization creates only global plans, permissions and roles; it does not seed demo companies or transactions. The Reports page builds date-filtered operational, customs, collection, receivables, income/expense, client, employee performance, profitability and monthly/yearly summaries from tenant-scoped records, with CSV export. It does not replace a full accounting or statutory reporting suite.

The Bank Reconciliation screen imports CSV statement rows, matches them against posted account 1020 ledger entries, and stores tenant-scoped snapshots through migration 005. It is a review workflow; it does not yet calculate bank fees, interest, cheque timing differences, or certify a period close. Payroll and leave decisions use dedicated actor/time-stamped approval actions; approved payroll can be paid from cash or bank through an atomic payroll-record and balanced-ledger voucher transaction; tax withholding, benefits and statutory returns are not automated. Employee advances support request, approval, cash/bank disbursement and partial recovery, with each financial posting updating the employee advance receivable account and workflow record in one transaction. Task approvals use a dedicated server-side decision action that records the approver, timestamp and activity event; users cannot change approval state through ordinary task edits. Credit/debit notes adjust service-fee revenue and receivables with a balanced journal entry; tax and recoverable duty/port portions are intentionally excluded from note amounts. Client ledgers display note-adjusted invoice balances and receipt history.

## Important scope boundaries

The document archive supports tenant-scoped PDF/JPEG/PNG upload and download up to 1 MB per file. Uploads link to tenant-owned clients and shipments. Automated use of reference tax profiles in customs calculations, background alert delivery, advanced vendor payment workflows, configurable chart of accounts, statement bank-feed integrations, period close, and automated customs/port integrations are not complete production modules. In-app alerts are generated from active tenant shipment, customs, document, invoice, container and task records; they do not send email, SMS or push notifications. Supplier profiles are tenant-scoped and linked to supplier bills and payable ledgers; supplier bills post to a limited built-in account list. They must not be treated as complete statutory accounting just because the workflow posts balanced entries. Branch Management currently maintains a branch directory only; operational records are not yet restricted by branch. Customs and CPA PCS/TOS references are manually recorded; the software does not submit declarations to government or port systems.

## Project folders

- `frontend/` — React interface, navigation, feature screens and API client
- `backend/` — Express API routes, middleware and services
- `src/db/` — current runtime schema, MySQL driver/configuration, migrations, and seed data
- `database/migrations/` — planned MySQL schema migrations
- `docs/` — API, architecture, manuals and production-readiness notes
- `tests/` — automated test suite

## Development commands

- `npm run dev` — development server
- `npm run build` — production bundle
- `npm run lint` — typecheck
- `npm test` — automated test suite
