import { Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { tenants, users, userRoles } from '../../db/schema.ts';
import { AuthRequest } from './auth.ts';
import { writeAuditLog } from '../lib/audit.ts';
import { ensurePlatformTenant } from '../lib/platform-tenant.ts';

/**
 * Mandatory Server-Side Tenant Resolution Middleware:
 * - NEVER trusts tenant_id from req.body or req.query.
 * - Derives tenant scope exclusively from authenticated user's DB record.
 * - Allows Super Admin explicit audited switching via X-SuperAdmin-Tenant-Id header.
 * - Rejects and logs unauthorized cross-tenant header spoofing attempts.
 */
export const resolveTenant = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const requestedSwitchHeader = req.headers['x-superadmin-tenant-id'];
    let resolvedTenantId = req.authUser.tenantId;
    if (!resolvedTenantId && req.authUser.isSuperAdmin) {
      const platformTenant = await ensurePlatformTenant(req.authUser.email);
      await db.update(users).set({ tenantId: platformTenant.id, updatedAt: new Date() }).where(eq(users.id, req.authUser.id));
      await db.update(userRoles).set({ tenantId: platformTenant.id }).where(eq(userRoles.userId, req.authUser.id));
      req.authUser.tenantId = platformTenant.id;
      resolvedTenantId = platformTenant.id;
    }
    let isImpersonated = false;

    if (requestedSwitchHeader !== undefined && String(requestedSwitchHeader).trim() !== '') {
      const targetId = Number(requestedSwitchHeader);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'Invalid tenant context header.' });
      }

      if (!req.authUser.isSuperAdmin && targetId !== req.authUser.tenantId) {
        await writeAuditLog({
          tenantId: req.authUser.tenantId,
          userId: req.authUser.id,
          userEmail: req.authUser.email,
          action: 'ACCESS_DENIED',
          module: 'security',
          resourceType: 'tenant',
          resourceId: targetId,
          ipAddress: req.ip || '',
          details: { reason: 'Non-SuperAdmin attempted cross-tenant context header spoofing' },
        });
        return res.status(403).json({ error: 'Forbidden: Cross-tenant access is not allowed.' });
      }

      if (req.authUser.isSuperAdmin) {
        const [targetTenant] = await db
          .select()
          .from(tenants)
          .where(eq(tenants.id, targetId))
          .limit(1);

        if (!targetTenant) {
          return res.status(404).json({ error: 'Target company tenant not found.' });
        }

        resolvedTenantId = targetTenant.id;
        isImpersonated = targetTenant.id !== req.authUser.tenantId;
      }
    }

    if (!resolvedTenantId) {
      return res.status(403).json({ error: 'No active company tenant assigned to this account.' });
    }

    // Verify tenant subscription status for non-super-admins
    const [tenantRecord] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.id, resolvedTenantId))
      .limit(1);

    if (!tenantRecord) {
      return res.status(404).json({ error: 'Assigned company tenant does not exist.' });
    }

    if (!req.authUser.isSuperAdmin && (tenantRecord.status === 'pending' || tenantRecord.status === 'rejected')) {
      return res.status(403).json({ error: tenantRecord.status === 'pending' ? 'Company account is waiting for Super Admin approval.' : 'Company account registration was not approved.' });
    }

    if (!req.authUser.isSuperAdmin && (tenantRecord.status === 'suspended' || tenantRecord.status === 'expired')) {
      return res.status(403).json({
        error: `Company account is currently ${tenantRecord.status}. Please contact ANZ Hi-Tech Solutions support.`,
      });
    }

    req.activeTenantId = resolvedTenantId;
    req.isTenantImpersonated = isImpersonated;
    return next();
  } catch (error) {
    console.error('Tenant resolution failed:', error);
    return res.status(500).json({ error: 'Failed to resolve company workspace context.' });
  }
};
