import { Request, Response, NextFunction } from 'express';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { db, updateAndFetch } from '../../db/index.ts';
import {
  loginSessions,
  permissions,
  rolePermissions,
  roles,
  tenants,
  userRoles,
  users,
} from '../../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { hashToken, verifyAccessToken } from '../lib/auth-utils.ts';
import { ensureSeeded } from '../../db/seed.ts';

export interface AuthenticatedUser {
  id: number;
  tenantId: number | null;
  firebaseUid: string | null;
  email: string;
  fullName: string;
  designation: string;
  isSuperAdmin: boolean;
  status: string;
  preferredLanguage: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
  userRoles?: { id: number; slug: string; name: string }[];
  userPermissions?: Set<string>;
  activeTenantId?: number | null;
  isTenantImpersonated?: boolean;
  sessionId?: number | null;
}

export async function loadUserRolesAndPermissions(userId: number) {
  const assignedRoles = await db
    .select({
      id: roles.id,
      slug: roles.slug,
      name: roles.name,
    })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, userId));

  const permRows = await db
    .select({
      code: permissions.code,
    })
    .from(userRoles)
    .innerJoin(rolePermissions, eq(userRoles.roleId, rolePermissions.roleId))
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(eq(userRoles.userId, userId));

  return {
    roleList: assignedRoles,
    permSet: new Set(permRows.map((p) => p.code)),
  };
}

export async function syncFirebaseUserToDb(uid: string, email: string, displayName?: string) {
  const normalizedEmail = email.trim().toLowerCase();

  // Check if user already exists by firebaseUid or email
  const existingByUid = await db
    .select()
    .from(users)
    .where(eq(users.firebaseUid, uid))
    .limit(1);

  if (existingByUid.length > 0) {
    const [updated] = await updateAndFetch(db, users, eq(users.id, existingByUid[0].id), {
        email: normalizedEmail,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      });
    return updated;
  }

  const existingByEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existingByEmail.length > 0) {
    const [linked] = await updateAndFetch(db, users, eq(users.id, existingByEmail[0].id), {
        firebaseUid: uid,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      });
    return linked;
  }

  // First-time Google sign-in: attach to primary tenant and check if any super admin exists
  const [defaultTenant] = await db.select().from(tenants).orderBy(tenants.id).limit(1);
  const existingSuperAdmins = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.isSuperAdmin, true))
    .limit(1);

  const shouldBeSuperAdmin =
    normalizedEmail === 'enggolbar@gmail.com' || existingSuperAdmins.length === 0;

  // Use safe upsert on firebaseUid to handle concurrent requests cleanly
  await db
    .insert(users)
    .values({
      tenantId: defaultTenant ? defaultTenant.id : null,
      firebaseUid: uid,
      email: normalizedEmail,
      fullName: displayName || normalizedEmail.split('@')[0],
      designation: shouldBeSuperAdmin ? 'Platform Super Admin' : 'Company Administrator',
      isSuperAdmin: shouldBeSuperAdmin,
      status: 'active',
      lastLoginAt: new Date(),
    })
    .onDuplicateKeyUpdate({ set: {
        email: normalizedEmail,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      } });
  const [created] = await db.select().from(users).where(eq(users.firebaseUid, uid)).limit(1);
  if (!created) throw new Error('Unable to load the signed-in MySQL user after insert.');

  // Assign appropriate default role
  const targetSlug = shouldBeSuperAdmin ? 'super_admin' : 'company_admin';
  const [roleRow] = await db.select().from(roles).where(eq(roles.slug, targetSlug)).limit(1);
  if (roleRow) {
    await db
      .insert(userRoles)
      .values({
        tenantId: created.tenantId,
        userId: created.id,
        roleId: roleRow.id,
      })
      .onDuplicateKeyUpdate({ set: { userId: sql`user_id` } });
  }

  return created;
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await ensureSeeded();

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      return res.status(401).json({ error: 'Missing authentication token.' });
    }

    // 1. Try local ERP JWT first (with server-side session revocation verification)
    const localPayload = verifyAccessToken(token);
    if (localPayload) {
      const hashed = hashToken(token);
      const [session] = await db
        .select()
        .from(loginSessions)
        .where(
          and(
            eq(loginSessions.tokenHash, hashed),
            eq(loginSessions.userId, localPayload.sub),
            isNull(loginSessions.revokedAt),
            gt(loginSessions.expiresAt, new Date())
          )
        )
        .limit(1);

      if (!session) {
        return res.status(401).json({ error: 'Session expired or revoked. Please sign in again.' });
      }

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.id, localPayload.sub))
        .limit(1);

      if (!user || user.status !== 'active') {
        return res.status(403).json({ error: 'User account is inactive or locked.' });
      }

      const { roleList, permSet } = await loadUserRolesAndPermissions(user.id);
      req.authUser = {
        id: user.id,
        tenantId: user.tenantId,
        firebaseUid: user.firebaseUid,
        email: user.email,
        fullName: user.fullName,
        designation: user.designation,
        isSuperAdmin: user.isSuperAdmin,
        status: user.status,
        preferredLanguage: user.preferredLanguage,
      };
      req.userRoles = roleList;
      req.userPermissions = permSet;
      req.sessionId = session.id;
      return next();
    }

    // 2. Otherwise verify Firebase Auth ID Token (Google Sign-In)
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      if (!decoded.email) {
        return res.status(401).json({ error: 'Google account must provide a verified email address.' });
      }

      const dbUser = await syncFirebaseUserToDb(decoded.uid, decoded.email, decoded.name);
      if (dbUser.status !== 'active') {
        return res.status(403).json({ error: 'User account is inactive or locked.' });
      }

      const { roleList, permSet } = await loadUserRolesAndPermissions(dbUser.id);
      req.authUser = {
        id: dbUser.id,
        tenantId: dbUser.tenantId,
        firebaseUid: dbUser.firebaseUid,
        email: dbUser.email,
        fullName: dbUser.fullName,
        designation: dbUser.designation,
        isSuperAdmin: dbUser.isSuperAdmin,
        status: dbUser.status,
        preferredLanguage: dbUser.preferredLanguage,
      };
      req.userRoles = roleList;
      req.userPermissions = permSet;
      req.sessionId = null;
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
  } catch (error) {
    console.error('Authentication middleware error:', error);
    return res.status(500).json({ error: 'Authentication verification failed.' });
  }
};
