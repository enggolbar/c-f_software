import { db } from '../../db/index.ts';
import { auditLogs } from '../../db/schema.ts';

export interface AuditInput {
  tenantId?: number | null;
  userId?: number | null;
  userEmail?: string;
  action: string;
  module: string;
  resourceType?: string;
  resourceId?: string | number;
  ipAddress?: string;
  details?: Record<string, unknown>;
}

export async function writeAuditLog(input: AuditInput): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      tenantId: input.tenantId ?? null,
      userId: input.userId ?? null,
      userEmail: input.userEmail || 'system',
      action: input.action,
      module: input.module,
      resourceType: input.resourceType || '',
      resourceId: input.resourceId !== undefined ? String(input.resourceId) : '',
      ipAddress: input.ipAddress || '',
      details: input.details || {},
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}
