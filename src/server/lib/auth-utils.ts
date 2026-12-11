import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

// Runtime signing key: read from process.env with a secure in-memory fallback (never hardcoded)
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const JWT_ISSUER = 'anz-cnf-erp';

export interface LocalJwtPayload {
  sub: number;
  email: string;
  tenantId: number | null;
  isSuperAdmin: boolean;
  jti: string;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function signAccessToken(payload: Omit<LocalJwtPayload, 'jti'>): {
  token: string;
  jti: string;
  expiresAt: Date;
} {
  const jti = crypto.randomUUID();
  const expiresInSeconds = 8 * 60 * 60; // 8 hours
  const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);
  const token = jwt.sign(
    {
      ...payload,
      jti,
    },
    JWT_SECRET,
    {
      expiresIn: expiresInSeconds,
      issuer: JWT_ISSUER,
    }
  );
  return { token, jti, expiresAt };
}

export function verifyAccessToken(token: string): LocalJwtPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { issuer: JWT_ISSUER }) as unknown as LocalJwtPayload;
    if (!decoded || typeof decoded.sub !== 'number' || typeof decoded.jti !== 'string') {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}
