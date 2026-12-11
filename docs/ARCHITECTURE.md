# ANZ C&F ERP — Master Software Architecture Blueprint
**Brand Owner:** ANZ Hi-Tech Solutions  
**Domain:** Multi-Tenant Clearing & Forwarding (C&F) Management SaaS ERP — Bangladesh (Primary Port: Chattogram Port)  
**Timezone:** `Asia/Dhaka` | **Base Currency:** BDT (৳) | **Additional Currencies:** USD, EUR, GBP, CNY  
**Languages:** English (Primary) & Bangla / বাংলা (Secondary)

---

## A. Complete Software Architecture

```
+-------------------------------------------------------------------+
|                     React 19 + TypeScript + Vite                  |
|   Tailwind CSS v4 (Light/Dark) | EN/BN i18n | Recharts | Lucide   |
+---------------------------------+---------------------------------+
                                  | Authorization: Bearer <Token>
                                  | (In-Memory Token, Zero localStorage)
                                  v
+-------------------------------------------------------------------+
|                   Express.js REST API (/api/v1)                   |
|  1. Rate Limiting & Security Headers                              |
|  2. Authentication Middleware (Firebase ID Token + Local JWT)     |
|  3. Server-Side Tenant Resolution Middleware (Never trusts body)  |
|  4. Granular RBAC Permission Middleware (module:action)           |
|  5. Zod Request Validation & Centralized Sanitized Error Handler  |
+---------------------------------+---------------------------------+
                                  | Drizzle ORM (Parameterized SQL)
                                  v
+-------------------------------------------------------------------+
|        Relational Database (MySQL 8.x / InnoDB / utf8mb4)         |
|   Shared Schema + Strict tenant_id Isolation + Composite Indexes  |
|   DECIMAL(18,2) Monetary Precision + ACID Transactions            |
+-------------------------------------------------------------------+
```

---

## B. Project Folder Structure

```
/
├── server.ts                          # Express entry point + Vite dev middleware / static prod server
├── docs/
│   ├── ARCHITECTURE.md                # Full architecture blueprint (Sections A–H)
│   └── MYSQL_SCHEMA_AND_HOSTINGER_GUIDE.md  # MySQL 8.x InnoDB migration & Hostinger deployment guide
├── src/
│   ├── db/
│   │   ├── index.ts                   # mysql2 Pool + Drizzle MySQL client
│   │   ├── schema.ts                  # Normalized multi-tenant relational schema
│   │   ├── drizzle.config.ts          # Drizzle Kit admin migration config
│   │   └── seed.ts                    # Idempotent seed (Plans, 12 Roles, Permissions, 2 Demo Tenants)
│   ├── server/
│   │   ├── lib/
│   │   │   ├── firebase-admin.ts      # Static firebase-applet-config.json Firebase Admin verifier
│   │   │   ├── auth-utils.ts          # bcrypt password hashing, JWT sign/verify, token hashing
│   │   │   ├── audit.ts               # Immutable audit log writer
│   │   │   └── errors.ts              # Safe sanitized error wrapper (no stack/schema leaks)
│   │   ├── middleware/
│   │   │   ├── auth.ts                # Dual Firebase + Local JWT authentication + account lockout
│   │   │   ├── tenant.ts              # Strict server-side tenant resolution & audited Super Admin switch
│   │   │   ├── rbac.ts                # requirePermission(module, action) & requireSuperAdmin
│   │   │   └── rate-limit.ts          # In-memory sliding-window login & API rate limiter
│   │   ├── services/
│   │   │   └── erp-logic.ts           # Pure testable business logic (Job Profit formula, plan limits, RBAC)
│   │   └── routes/
│   │       ├── auth.ts                # /api/v1/auth/* (Google sync, local login, session revoke, /me)
│   │       ├── saas.ts                # /api/v1/saas/* (Super Admin KPIs, Tenants CRUD, Plans CRUD)
│   │       ├── company.ts             # /api/v1/company (Tenant company profile & branding settings)
│   │       ├── users.ts               # /api/v1/users & /api/v1/roles (RBAC matrix, user CRUD, sessions)
│   │       ├── clients.ts             # /api/v1/clients (CRM CRUD, credit limits, CSV export)
│   │       ├── jobs.ts                # /api/v1/jobs (Import/Export jobs, status workflow, job profit)
│   │       └── audit.ts               # /api/v1/audit-logs & /api/v1/dashboard (Metrics & audit stream)
│   ├── lib/
│   │   ├── firebase.ts                # Firebase Web SDK (Google Sign-In via signInWithPopup)
│   │   ├── api.ts                     # Typed API client with in-memory Bearer token & tenant header
│   │   └── i18n.ts                    # Complete English & Bangla (বাংলা) dictionary
│   ├── contexts/
│   │   └── AuthContext.tsx            # Auth state, Google + local login, tenant switching, permissions
│   ├── components/
│   │   ├── Layout.tsx                 # Responsive 260px sidebar + 3-zone top bar + EN/BN + Dark mode
│   │   ├── AuthScreen.tsx             # Enterprise sign-in (Google OAuth + Company Email/Password)
│   │   ├── Toast.tsx                  # Non-blocking notification toast stack
│   │   └── ConfirmDialog.tsx          # Accessible confirmation modal
│   └── pages/
│       ├── DashboardPage.tsx          # Company Operations & Financial KPI Dashboard + Recharts
│       ├── SaasAdminPage.tsx          # Super Admin Control Plane (Tenants, Plans, MRR, Usage)
│       ├── CompanySettingsPage.tsx    # Company Profile, Licenses, Bank & Numbering Settings
│       ├── UsersRolesPage.tsx         # User Management, Role Assignment & Permission Matrix
│       ├── ClientsPage.tsx            # Client CRM with search, category filter, modals & CSV export
│       ├── JobsPage.tsx               # Import/Export Job Register, Chattogram Port Tracking & Profit
│       └── AuditLogsPage.tsx          # Immutable Security & Activity Audit Log Viewer
└── tests/
    └── erp.test.ts                    # Automated Vitest suite (Auth, Tenant Isolation, RBAC, Profit)
```

---

## C. Database ER Diagram (Mermaid)

```mermaid
erDiagram
    subscription_plans ||--o{ tenants : "limits"
    tenants ||--o{ tenant_subscriptions : "billing"
    tenants ||--|| companies : "profile"
    tenants ||--o{ users : "employs"
    tenants ||--o{ roles : "defines"
    tenants ||--o{ clients : "serves"
    tenants ||--o{ jobs : "executes"
    tenants ||--o{ audit_logs : "records"

    users ||--o{ user_roles : "assigned"
    roles ||--o{ user_roles : "granted_to"
    roles ||--o{ role_permissions : "includes"
    permissions ||--o{ role_permissions : "mapped_to"
    users ||--o{ login_sessions : "authenticates"
    clients ||--o{ jobs : "owns"
```

---

## E. Tenant Security Architecture (12 Mandatory Safeguards)

1. **Zero Trust on Client `tenant_id`**: Backend ignores any `tenant_id` in request bodies or query strings.
2. **Server-Side Identity Resolution**: `req.tenantId` is resolved strictly from the authenticated `users.tenant_id` column in SQL.
3. **Scoped Queries Everywhere**: Every read, update, and delete on tenant-owned tables includes `WHERE tenant_id = req.tenantId`.
4. **Anti-IDOR Enforcement**: Accessing an ID belonging to another tenant returns `404` and records an `ACCESS_DENIED` audit event.
5. **Audited Super Admin Switching**: Only verified `isSuperAdmin === true` users may target another tenant via `X-SuperAdmin-Tenant-Id`, which is validated against `tenants` and logged to `audit_logs`.
6. **Granular RBAC**: Every route checks `requirePermission(module, action)` against `user_roles -> role_permissions -> permissions`.
7. **Account Lockout & Rate Limiting**: 5 consecutive failed logins lock the account for 15 minutes; auth endpoints are rate-limited.
8. **Session Revocation**: Local JWT sessions are tracked by SHA-256 hash in `login_sessions` and can be revoked instantly.
9. **In-Memory Tokens**: Auth tokens stay strictly in React memory — never persisted to `localStorage` or `sessionStorage`.
10. **Parameterized ORM Queries**: Drizzle ORM enforces typed parameterized queries, eliminating SQL injection.
11. **Sanitized Error Boundary**: Raw DB errors and stack traces are logged server-side only; clients receive safe HTTP messages.
12. **Automated Isolation Testing**: Vitest verifies cross-tenant denial and RBAC boundaries.

---

## F. Versioned REST API Architecture (`/api/v1`)

| Prefix | Purpose | Auth & RBAC |
| --- | --- | --- |
| `GET /api/v1/health` | Health check (uptime, server status) | Public |
| `POST /api/v1/auth/login` | Local email/password login (bcrypt + JWT + lockout) | Public (Rate-limited) |
| `POST /api/v1/auth/firebase-sync` | Verify Firebase Google ID token & load ERP identity | Firebase Bearer |
| `GET /api/v1/auth/me` | Current user, tenant context, permissions & active plan | Authenticated |
| `POST /api/v1/auth/logout` | Revoke active server-side session | Authenticated |
| `GET/POST/PATCH /api/v1/saas/tenants` | Super Admin tenant lifecycle & usage stats | Super Admin |
| `GET/POST/PATCH /api/v1/saas/plans` | Configurable subscription plan limits & pricing | Super Admin |
| `GET /api/v1/saas/overview` | Platform MRR, tenant counts, plan distribution | Super Admin |
| `GET/PUT /api/v1/company` | Active tenant company profile, BIN/TIN/C&F license | `company:view/edit` |
| `GET/POST/PATCH /api/v1/users` | Tenant user management & plan `maxUsers` check | `users:view/create/edit` |
| `GET/PUT /api/v1/roles` | 12-role RBAC directory & granular permission toggles | `roles:view/edit` |
| `GET/POST/PUT/DELETE /api/v1/clients` | Client CRM, credit limits, soft-delete, search/filter | `clients:*` |
| `GET/POST/PUT/PATCH /api/v1/jobs` | Import/Export jobs, status workflow, job profit | `jobs:*` |
| `GET /api/v1/dashboard` | Tenant KPI summary & monthly analytics | Authenticated |
| `GET /api/v1/audit-logs` | Tenant-scoped (or global Super Admin) audit trail | `audit:view` |

---

## G. UI Component Architecture

- **Design System**: Navy (`#0F294A`) + Maritime Cobalt (`#1D4ED8`) + Cool Slate Neutral Surfaces (`#FFFFFF` / `#F8FAFC` light; `#0B1120` / `#111827` dark).
- **Typography**: `Plus Jakarta Sans` (headings/nav), `Public Sans` (tables/forms), `JetBrains Mono` (`tabular-nums` for BDT ৳, BIN/TIN, LC, B/L, BE numbers), `Noto Sans Bengali` for Bangla mode.
- **Layout**: Fixed 260px collapsible left sidebar + 1-row Top Bar (Breadcrumb · Language/Theme · Account) + Full-width enterprise workspace.

---

## H. Phase-Wise Implementation Checklist

- [x] **Phase 1**: Project setup, MySQL 8.x schema and runtime, authentication (Firebase Google + Local JWT/bcrypt + lockout + sessions), server-side tenant isolation middleware, 12-role granular RBAC, and audit logging.
- [x] **Phase 2**: SaaS Administration Dashboard (Super Admin KPIs, Tenants CRUD, Configurable Subscription Plans), Company Profile Management, User & Role Permission Management, Complete Client CRM.
- [x] **Phase 3 (Foundation Live)**: Import/Export Job Register for Chattogram Port & Bangladesh Customs with LC/BL/BE tracking, workflow status transitions, and live Job Profitability (`Service Revenue - Direct Costs`, excluding recoverable disbursements).
- [ ] **Phase 4 (Next)**: Dedicated Customs HS Code Rate Tables, Vessel/Voyage/Container Movement Ledger, Demurrage/Detention & Transport Trip Challan Management.
- [ ] **Phase 5 (Next)**: Secure Document Center (MIME validation, versioning, expiry alerts) & Billing/Invoicing (Service Invoice, Expense Reimbursement Statement, Money Receipts, PDF/Excel).
- [ ] **Phase 6 (Next)**: Full Double-Entry Accounting (Chart of Accounts, Journal/Payment/Receipt/Contra Vouchers, Trial Balance, P&L, Balance Sheet, Period Locking).
- [ ] **Phase 7 (Next)**: HR, Attendance, Leave & Payroll Processing + Cron Notification Engine.
- [ ] **Phase 8–9 (Next)**: Automated Backup Verification, Load Testing & Hostinger Production Deployment.
