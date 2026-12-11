# ANZ C&F ERP — Administrator & Operations User Manual

## 1. Getting Started & First-Run Setup
1. **Super Admin Bootstrap:** On a fresh deployment, click **First-Run Admin Setup** (or sign in with Google) to initialize the Platform Super Admin account.
2. **Company Staff Sign-In:** Company users created under **M03 Users & RBAC** sign in with their company email and password on the **Company Staff Sign-In** tab.
3. **Bilingual & Theme Controls:** Use the top-bar **EN / বাংলা** toggle to switch between English and Bangla at any time, and click the Moon/Sun icon for Dark or Light mode.

## 2. Platform Super Admin Guide (M01)
- Open **SaaS Admin (M01)** to onboard new C&F companies, assign subscription plans (`Starter`, `Professional`, `Enterprise`), or suspend/reactivate accounts.
- Use the **Company Workspace** dropdown in the sidebar to inspect any company's isolated environment. An amber banner confirms active workspace inspection, and all actions are recorded in **M18 Audit Logs**.

## 3. Daily Clearing & Forwarding Operations (M04–M10)
1. **Register Importer/Exporter Clients (M04):** Create client profiles with BIN, TIN, IRC/ERC, and credit limits.
2. **Open Import or Export Jobs (M05–M06):**
   - Select **Import** to activate the **10-Step Import Workflow** (Job Opening → LC/B/L → IGM → B/E → Assessment → Examination → Port/DO → Delivery → Billing → Closing).
   - Select **Export** to activate the **9-Step Export Workflow** (Job Opening → Authorization → Invoice/Packing → Shipping Bill → Examination → Stuffing → Docs → Billing → Closing).
   - Advance stages directly from the table dropdown; click the clock icon to inspect the immutable workflow audit trail.
3. **Customs Management (M07):** Record official ASYCUDA World Bill of Entry / Shipping Bill numbers, HS codes, and itemized CD/RD/SD/VAT/AT/AIT duties. Once verified against official NBR documents, an authorized officer clicks **Mark Verified**.
4. **Port & Shipping (M08–M09):** Register containers at Chattogram Port terminals (NCT, CCT, GCB, PCT), record Delivery Order (DO) and Gate Pass references, and track demurrage/detention exposure.
5. **Transport Dispatch (M10):** Assign prime movers or covered vans, issue Delivery Challans, log trip rent/toll/driver expenses, and update road delivery status (`Scheduled` → `Dispatched` → `In Transit` → `Delivered`).

## 4. Billing & Double-Entry Accounting (M12–M14)
1. **Job Costing Separation (M12):** Always record C&F agency commission under **Service Revenue**, internal company costs under **Direct Costs**, and client customs/port outlays under **Recoverable Expenses**.
2. **Client Invoicing (M13):** Issue Service Invoices or Expense Reimbursement invoices and record partial or full collections via **Collect**.
3. **General Ledger & Trial Balance (M14):** Post balanced Journal, Payment, Receipt, or Contra vouchers. The system enforces `Total Debit = Total Credit` both in the form and inside the database transaction, and updates the **Live Trial Balance** immediately.

## 5. MySQL 8.x Deployment (Hostinger / VPS)
Run the SQL migration scripts in order on MySQL 8.x (`InnoDB`, `utf8mb4`):
1. `database/migrations/001_group_a_b_saas_company_clients.sql`
2. `database/migrations/002_group_c_d_e_f_operations.sql`
3. `database/migrations/003_group_g_h_i_j_finance_hr_audit.sql`
4. `database/seeders/001_seed_anz_cnf_erp.sql`
