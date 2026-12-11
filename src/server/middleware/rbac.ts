import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth.ts';
import { hasPermission } from '../services/erp-logic.ts';
import { writeAuditLog } from '../lib/audit.ts';

export const requireSuperAdmin = async (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.authUser) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!req.authUser.isSuperAdmin) {
    await writeAuditLog({
      tenantId: req.authUser.tenantId,
      userId: req.authUser.id,
      userEmail: req.authUser.email,
      action: 'ACCESS_DENIED',
      module: 'saas',
      resourceType: 'super_admin_route',
      resourceId: req.path,
      ipAddress: req.ip || '',
      details: { reason: 'Non-SuperAdmin attempted SaaS Admin access' },
    });
    return res.status(403).json({ error: 'Super Admin authorization required.' });
  }
  return next();
};

export const requirePermission = (permissionCode: string) => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const permSet = req.userPermissions || new Set<string>();
    if (hasPermission(permSet, req.authUser.isSuperAdmin, permissionCode)) {
      return next();
    }

    await writeAuditLog({
      tenantId: req.activeTenantId ?? req.authUser.tenantId,
      userId: req.authUser.id,
      userEmail: req.authUser.email,
      action: 'ACCESS_DENIED',
      module: permissionCode.split(':')[0] || 'rbac',
      resourceType: 'permission',
      resourceId: permissionCode,
      ipAddress: req.ip || '',
      details: { requiredPermission: permissionCode, method: req.method, path: req.path },
    });

    return res.status(403).json({
      error: `Access denied: missing required permission (${permissionCode}).`,
    });
  };
};
