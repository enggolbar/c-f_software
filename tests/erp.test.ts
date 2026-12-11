import { describe, expect, it } from 'vitest';
import {
  hashPassword,
  hashToken,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from '../src/server/lib/auth-utils.ts';
import {
  assertTenantOwnership,
  calculateJobProfit,
  checkPlanQuota,
  hasPermission,
  TenantIsolationError,
} from '../src/server/services/erp-logic.ts';
import {
  calculateCustomsTotalDuty,
  EXPORT_WORKFLOW_STEPS,
  getWorkflowSteps,
  IMPORT_WORKFLOW_STEPS,
  validateDoubleEntryVoucher,
} from '../backend/src/services/workflow-and-finance.ts';

describe('ANZ C&F ERP — Authentication & Session Security', () => {
  it('hashes passwords securely with bcrypt and verifies valid/invalid passwords', async () => {
    const raw = 'Chattogram#2026!';
    const hash1 = await hashPassword(raw);
    const hash2 = await hashPassword(raw);

    expect(hash1).not.toBe(raw);
    expect(hash1).not.toBe(hash2); // unique salt per hash
    expect(await verifyPassword(raw, hash1)).toBe(true);
    expect(await verifyPassword('WrongPassword!', hash1)).toBe(false);
  });

  it('signs and verifies JWT access tokens and rejects tampered tokens', () => {
    const { token, jti, expiresAt } = signAccessToken({
      sub: 42,
      email: 'ops@bengalmaritime-cnf.com.bd',
      tenantId: 1,
      isSuperAdmin: false,
    });

    expect(jti).toBeTruthy();
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now());

    const decoded = verifyAccessToken(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.sub).toBe(42);
    expect(decoded?.tenantId).toBe(1);
    expect(decoded?.isSuperAdmin).toBe(false);

    // Tampered token must fail verification
    const tampered = `${token.slice(0, -4)}AAAA`;
    expect(verifyAccessToken(tampered)).toBeNull();
  });

  it('produces deterministic SHA-256 hashes for server-side session revocation', () => {
    const h1 = hashToken('sample-token-abc');
    const h2 = hashToken('sample-token-abc');
    const h3 = hashToken('sample-token-xyz');
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toHaveLength(64);
  });
});

describe('ANZ C&F ERP — Multi-Tenant Isolation Guard', () => {
  it('allows access when record tenant_id matches authenticated tenant_id', () => {
    expect(() => assertTenantOwnership(1, 1)).not.toThrow();
  });

  it('blocks Tenant A from accessing Tenant B records', () => {
    expect(() => assertTenantOwnership(2, 1)).toThrow(TenantIsolationError);
    expect(() => assertTenantOwnership(1, 2)).toThrow(TenantIsolationError);
  });

  it('blocks access when tenant context is missing or null', () => {
    expect(() => assertTenantOwnership(1, null)).toThrow(TenantIsolationError);
    expect(() => assertTenantOwnership(null, 1)).toThrow(TenantIsolationError);
  });
});

describe('ANZ C&F ERP — Granular RBAC Permission Checks', () => {
  it('enforces read-only user boundaries', () => {
    const readOnlyPerms = new Set(['clients:view', 'jobs:view', 'reports:view']);
    expect(hasPermission(readOnlyPerms, false, 'jobs:view')).toBe(true);
    expect(hasPermission(readOnlyPerms, false, 'jobs:create')).toBe(false);
    expect(hasPermission(readOnlyPerms, false, 'clients:delete')).toBe(false);
    expect(hasPermission(readOnlyPerms, false, 'saas:view')).toBe(false);
  });

  it('prevents Company Admin from accessing Super Admin SaaS controls', () => {
    const companyAdminPerms = new Set(['company:edit', 'users:create', 'clients:delete', 'jobs:approve']);
    expect(hasPermission(companyAdminPerms, false, 'clients:delete')).toBe(true);
    expect(hasPermission(companyAdminPerms, false, 'saas:edit')).toBe(false);
  });

  it('grants platform Super Admin full authorization', () => {
    expect(hasPermission(new Set(), true, 'saas:edit')).toBe(true);
    expect(hasPermission(new Set(), true, 'audit:view')).toBe(true);
  });
});

describe('ANZ C&F ERP — Dynamic Subscription Plan Quotas', () => {
  it('permits creating resources under plan limit and blocks when quota is reached', () => {
    expect(checkPlanQuota(4, 5, 'users').allowed).toBe(true);
    const blocked = checkPlanQuota(5, 5, 'users');
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toContain('maximum 5 users');
  });
});

describe('ANZ C&F ERP — Job Costing & Profitability Formula (M12)', () => {
  it('calculates Job Profit strictly as Service Revenue minus Direct Costs, excluding recoverable Customs duty', () => {
    const result = calculateJobProfit({
      serviceRevenueBdt: '145000.00',
      recoverableExpensesBdt: '1842500.00',
      directCostsBdt: '42000.00',
    });

    expect(result.serviceRevenueBdt).toBe(145000);
    expect(result.directCostsBdt).toBe(42000);
    expect(result.recoverableExpensesBdt).toBe(1842500);
    expect(result.netProfitBdt).toBe(103000);
    expect(result.profitMarginPct).toBe(71.03);
    expect(result.totalClientBillableBdt).toBe(1987500);
  });

  it('handles zero revenue safely without NaN profit margin', () => {
    const result = calculateJobProfit({
      serviceRevenueBdt: 0,
      recoverableExpensesBdt: 500000,
      directCostsBdt: 15000,
    });
    expect(result.netProfitBdt).toBe(-15000);
    expect(result.profitMarginPct).toBe(0);
  });
});

describe('ANZ C&F ERP — Bangladesh Import/Export Workflows', () => {
  it('defines exact 10-step Import workflow and 9-step Export workflow aligned with NBR/ASYCUDA', () => {
    expect(IMPORT_WORKFLOW_STEPS).toHaveLength(10);
    expect(IMPORT_WORKFLOW_STEPS[0].label).toBe('Job Opening & Client Authorization');
    expect(IMPORT_WORKFLOW_STEPS[3].label).toBe('Bill of Entry Preparation');
    expect(IMPORT_WORKFLOW_STEPS[9].label).toBe('Job Closing & Profit/Loss');

    expect(EXPORT_WORKFLOW_STEPS).toHaveLength(9);
    expect(EXPORT_WORKFLOW_STEPS[0].label).toBe('Export Job Opening');
    expect(EXPORT_WORKFLOW_STEPS[3].label).toBe('Shipping Bill / Export Declaration');
    expect(EXPORT_WORKFLOW_STEPS[8].label).toBe('Job Closing & Profit/Loss');

    expect(getWorkflowSteps('Import')).toHaveLength(10);
    expect(getWorkflowSteps('Export')).toHaveLength(9);
  });
});

describe('ANZ C&F ERP — M07 Customs Duty & M14 Double-Entry Accounting Integrity', () => {
  it('sums CD, RD, SD, VAT, AT, and AIT accurately to 2 decimals', () => {
    const total = calculateCustomsTotalDuty({
      customsDutyBdt: 450000.25,
      regulatoryDutyBdt: 35000.5,
      supplementaryDutyBdt: 0,
      vatBdt: 285000.1,
      advanceTaxBdt: 92000.15,
      aitBdt: 95000,
    });
    expect(total).toBe(957001);
  });

  it('accepts a balanced multi-line double-entry voucher (Total Debit === Total Credit)', () => {
    const res = validateDoubleEntryVoucher([
      { accountCode: '1020', accountName: 'Bank A/C', debitBdt: 145000, creditBdt: 0 },
      { accountCode: '4010', accountName: 'C&F Service Revenue', debitBdt: 0, creditBdt: 126086.96 },
      { accountCode: '2100', accountName: 'VAT Output Payable', debitBdt: 0, creditBdt: 18913.04 },
    ]);
    expect(res.balanced).toBe(true);
    expect(res.totalDebitBdt).toBe(145000);
    expect(res.totalCreditBdt).toBe(145000);
    expect(res.differenceBdt).toBe(0);
  });

  it('rejects unbalanced, negative, single-line, or dual-sided ledger entries', () => {
    const unbalanced = validateDoubleEntryVoucher([
      { accountCode: '1020', accountName: 'Bank', debitBdt: 50000, creditBdt: 0 },
      { accountCode: '4010', accountName: 'Revenue', debitBdt: 0, creditBdt: 49000 },
    ]);
    expect(unbalanced.balanced).toBe(false);
    expect(unbalanced.differenceBdt).toBe(1000);

    const dualSided = validateDoubleEntryVoucher([
      { accountCode: '1020', accountName: 'Bank', debitBdt: 1000, creditBdt: 1000 },
      { accountCode: '4010', accountName: 'Revenue', debitBdt: 0, creditBdt: 0 },
    ]);
    expect(dualSided.balanced).toBe(false);

    const negative = validateDoubleEntryVoucher([
      { accountCode: '1020', accountName: 'Bank', debitBdt: -500, creditBdt: 0 },
      { accountCode: '4010', accountName: 'Revenue', debitBdt: 0, creditBdt: -500 },
    ]);
    expect(negative.balanced).toBe(false);
  });
});
