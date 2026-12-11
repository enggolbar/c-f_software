// In-memory auth token & Super Admin active tenant context (never stored in localStorage)
import { getDemoApiResponse } from './demo-api';

let inMemoryToken: string | null = null;
let superAdminTargetTenantId: number | null = null;
let tokenProvider: (() => Promise<string | null>) | null = null;
let demoMode = false;

export function setDemoMode(enabled: boolean) {
  demoMode = enabled;
}

export function setInMemoryToken(token: string | null) {
  inMemoryToken = token;
}

export function setTokenProvider(provider: (() => Promise<string | null>) | null) {
  tokenProvider = provider;
}

export function setSuperAdminTenantHeader(tenantId: number | null) {
  superAdminTargetTenantId = tenantId;
}

export function getSuperAdminTenantHeader(): number | null {
  return superAdminTargetTenantId;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    skipAuth?: boolean;
  } = {}
): Promise<T> {
  if (demoMode) {
    try {
      return getDemoApiResponse(path, options.method || 'GET', options.body) as T;
    } catch (error) {
      const status = typeof error === 'object' && error !== null && 'status' in error
        ? Number((error as { status: unknown }).status)
        : 500;
      throw new ApiError(error instanceof Error ? error.message : 'Demo request failed.', status);
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (!options.skipAuth) {
    let token = inMemoryToken;
    if (!token && tokenProvider) {
      token = await tokenProvider();
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    if (superAdminTargetTenantId) {
      headers['X-SuperAdmin-Tenant-Id'] = String(superAdminTargetTenantId);
    }
  }

  const res = await fetch(`/api/v1${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}
