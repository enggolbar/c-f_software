export const JOB_STATUSES = [
  'Draft',
  'Document Received',
  'IGM Filed',
  'BE Submitted',
  'Customs Assessment',
  'Duty Paid',
  'Port Release',
  'Delivered',
  'Closed',
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

export const CLIENT_CATEGORIES = [
  'Importer',
  'Exporter',
  'Importer & Exporter',
  'Corporate Client',
] as const;

export const BANGLADESH_PORTS = [
  'Chattogram Port',
  'Mongla Port',
  'Payra Port',
  'Benapole Land Port',
  'Hazrat Shahjalal Int. Airport (Dhaka)',
  'Kamalapur ICD',
  'Pangaon ICT',
] as const;

export const CUSTOMS_HOUSES = [
  'Custom House Chattogram',
  'Custom House Dhaka',
  'Custom House Benapole',
  'Custom House Mongla',
  'Custom House ICD Kamalapur',
  'Custom House Pangaon',
] as const;

export interface JobFinancialsInput {
  serviceRevenueBdt: number | string;
  recoverableExpensesBdt: number | string;
  directCostsBdt: number | string;
}

export interface JobProfitBreakdown {
  serviceRevenueBdt: number;
  recoverableExpensesBdt: number;
  directCostsBdt: number;
  netProfitBdt: number;
  profitMarginPct: number;
  totalClientBillableBdt: number;
}

/**
 * Job Profit Formula (Section 16):
 * Job Profit = Recognized Service Revenue - Company Direct Job Costs.
 * Recoverable client disbursements (Customs Duty, Port Charges, Shipping Line Charges)
 * are strictly tracked separately and NEVER classified as company revenue or company expense.
 */
export function calculateJobProfit(input: JobFinancialsInput): JobProfitBreakdown {
  const serviceRevenueBdt = round2(Number(input.serviceRevenueBdt) || 0);
  const recoverableExpensesBdt = round2(Number(input.recoverableExpensesBdt) || 0);
  const directCostsBdt = round2(Number(input.directCostsBdt) || 0);

  const netProfitBdt = round2(serviceRevenueBdt - directCostsBdt);
  const profitMarginPct = serviceRevenueBdt > 0 ? round2((netProfitBdt / serviceRevenueBdt) * 100) : 0;
  const totalClientBillableBdt = round2(serviceRevenueBdt + recoverableExpensesBdt);

  return {
    serviceRevenueBdt,
    recoverableExpensesBdt,
    directCostsBdt,
    netProfitBdt,
    profitMarginPct,
    totalClientBillableBdt,
  };
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export class TenantIsolationError extends Error {
  statusCode = 403;
  constructor(message = 'Cross-tenant access denied') {
    super(message);
    this.name = 'TenantIsolationError';
  }
}

export function assertTenantOwnership(
  recordTenantId: number | null | undefined,
  activeTenantId: number | null | undefined
): void {
  if (!activeTenantId || !recordTenantId || recordTenantId !== activeTenantId) {
    throw new TenantIsolationError('Cross-tenant resource access is strictly prohibited.');
  }
}

export function hasPermission(
  userPermissions: Set<string> | string[],
  isSuperAdmin: boolean,
  requiredCode: string
): boolean {
  if (isSuperAdmin) return true;
  if (Array.isArray(userPermissions)) {
    return userPermissions.includes(requiredCode);
  }
  return userPermissions.has(requiredCode);
}

export interface PlanLimitCheck {
  allowed: boolean;
  reason?: string;
}

export function checkPlanQuota(
  currentCount: number,
  maxAllowed: number,
  resourceLabel: string
): PlanLimitCheck {
  if (currentCount >= maxAllowed) {
    return {
      allowed: false,
      reason: `Subscription plan limit reached: maximum ${maxAllowed} ${resourceLabel} allowed. Upgrade your plan to add more.`,
    };
  }
  return { allowed: true };
}
