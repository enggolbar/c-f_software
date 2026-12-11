import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut, User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import {
  apiRequest,
  setInMemoryToken,
  setDemoMode,
  setSuperAdminTenantHeader,
  setTokenProvider,
} from '../lib/api';
import { Language } from '../lib/i18n';

export interface SessionUser {
  id: number;
  tenantId: number | null;
  email: string;
  fullName: string;
  designation: string;
  isSuperAdmin: boolean;
  status: string;
  preferredLanguage: string;
}

export interface SessionTenant {
  id: number;
  companyCode: string;
  name: string;
  tradeName: string;
  status: string;
  timezone: string;
  baseCurrency: string;
  subscriptionExpiresAt: string | null;
  planId: number;
  planCode: string;
  planName: string;
  maxUsers: number;
  maxJobs: number;
  storageQuotaMb: number;
  enabledModules: string[];
}

export interface SessionData {
  user: SessionUser;
  roles: { id: number; slug: string; name: string }[];
  permissions: string[];
  tenant: SessionTenant;
  company: Record<string, unknown> | null;
  isTenantImpersonated: boolean;
  availableTenants: { id: number; companyCode: string; name: string; status: string }[];
}

export interface ToastItem {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AuthContextValue {
  session: SessionData | null;
  loading: boolean;
  authMode: 'none' | 'firebase' | 'local';
  lang: Language;
  darkMode: boolean;
  toasts: ToastItem[];
  setLang: (lang: Language) => void;
  toggleDarkMode: () => void;
  notify: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: number) => void;
  signInWithGoogle: (adminOnly?: boolean) => Promise<void>;
  signInLocal: (email: string, password: string, adminOnly?: boolean) => Promise<void>;
  signInDemo: () => Promise<void>;
  claimFirstAdmin: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  switchTenant: (tenantId: number) => Promise<void>;
  refreshSession: () => Promise<void>;
  can: (permissionCode: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<SessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState<'none' | 'firebase' | 'local'>('none');
  const [lang, setLangState] = useState<Language>('en');
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Sync Tailwind v4 dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const loadSessionFromServer = useCallback(async () => {
    const data = await apiRequest<SessionData>('/auth/me');
    setSession(data);
    if (data.user.preferredLanguage === 'bn' || data.user.preferredLanguage === 'en') {
      setLangState(data.user.preferredLanguage);
    }
    return data;
  }, []);

  // Observe Firebase Auth session
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser: User | null) => {
      if (fbUser) {
        try {
          setInMemoryToken(null);
          setTokenProvider(() => fbUser.getIdToken());
          setAuthMode('firebase');
          await loadSessionFromServer();
        } catch (err) {
          console.error('Failed to sync Firebase session:', err);
          setSession(null);
        } finally {
          setLoading(false);
        }
      } else {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [loadSessionFromServer]);

  const signInWithGoogle = useCallback(async (adminOnly = false) => {
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      setInMemoryToken(null);
      setTokenProvider(() => result.user.getIdToken());
      setAuthMode('firebase');
      const data = await loadSessionFromServer();
      if (adminOnly && !data.user.isSuperAdmin) {
        await firebaseSignOut(auth).catch(() => undefined);
        setTokenProvider(null);
        setSession(null);
        setAuthMode('none');
        throw new Error('This Google account does not have Super Admin access.');
      }
      notify('success', `Welcome, ${data.user.fullName}`);
    } catch (err: unknown) {
      if (adminOnly) {
        await firebaseSignOut(auth).catch(() => undefined);
        setTokenProvider(null);
        setSession(null);
        setAuthMode('none');
      }
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      notify('error', msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [loadSessionFromServer, notify]);

  const signInLocal = useCallback(
    async (email: string, password: string, adminOnly = false) => {
      setLoading(true);
      try {
        if (adminOnly && authMode === 'firebase') {
          await firebaseSignOut(auth).catch(() => undefined);
          setTokenProvider(null);
          setInMemoryToken(null);
          setSession(null);
          setAuthMode('none');
        }
        const res = await apiRequest<{ token: string }>('/auth/login', {
          method: 'POST',
          body: { email, password },
          skipAuth: true,
        });
        setTokenProvider(null);
        setInMemoryToken(res.token);
        setAuthMode('local');
        const data = await loadSessionFromServer();
        if (adminOnly && !data.user.isSuperAdmin) {
          setInMemoryToken(null);
          setSession(null);
          setAuthMode('none');
          throw new Error('This account does not have Super Admin access.');
        }
        notify('success', `Signed in as ${data.user.fullName}`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Sign-in failed.';
        notify('error', msg);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [authMode, loadSessionFromServer, notify]
  );

  const signInDemo = useCallback(async () => {
    setLoading(true);
    try {
      setDemoMode(true);
      setTokenProvider(null);
      setInMemoryToken('local-sandbox-demo');
      setAuthMode('local');
      const data = await loadSessionFromServer();
      notify('success', `Demo workspace opened as ${data.user.fullName}`);
    } catch (err: unknown) {
      setDemoMode(false);
      setInMemoryToken(null);
      const msg = err instanceof Error ? err.message : 'Unable to open the demo workspace.';
      notify('error', msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [loadSessionFromServer, notify]);

  const claimFirstAdmin = useCallback(
    async (fullName: string, email: string, password: string) => {
      setLoading(true);
      try {
        const res = await apiRequest<{ token: string }>('/auth/claim-admin', {
          method: 'POST',
          body: { fullName, email, password },
          skipAuth: true,
        });
        setTokenProvider(null);
        setInMemoryToken(res.token);
        setAuthMode('local');
        const data = await loadSessionFromServer();
        notify('success', `Super Admin workspace initialized for ${data.user.fullName}`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Initialization failed.';
        notify('error', msg);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [loadSessionFromServer, notify]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' }).catch(() => undefined);
      if (authMode === 'firebase') {
        await firebaseSignOut(auth);
      }
    } finally {
      setInMemoryToken(null);
      setDemoMode(false);
      setTokenProvider(null);
      setSuperAdminTenantHeader(null);
      setAuthMode('none');
      setSession(null);
      notify('info', 'Signed out securely.');
    }
  }, [authMode, notify]);

  const switchTenant = useCallback(
    async (tenantId: number) => {
      setSuperAdminTenantHeader(tenantId);
      try {
        const data = await loadSessionFromServer();
        notify('info', `Switched workspace to ${data.tenant.name}`);
      } catch (err: unknown) {
        setSuperAdminTenantHeader(null);
        const msg = err instanceof Error ? err.message : 'Failed to switch company.';
        notify('error', msg);
      }
    },
    [loadSessionFromServer, notify]
  );

  const refreshSession = useCallback(async () => {
    await loadSessionFromServer();
  }, [loadSessionFromServer]);

  const setLang = useCallback(
    (nextLang: Language) => {
      setLangState(nextLang);
      if (session) {
        apiRequest('/auth/preferences', {
          method: 'PATCH',
          body: { preferredLanguage: nextLang },
        }).catch(() => undefined);
      }
    },
    [session]
  );

  const can = useCallback(
    (permissionCode: string) => {
      if (!session) return false;
      if (session.user.isSuperAdmin) return true;
      return session.permissions.includes(permissionCode);
    },
    [session]
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        authMode,
        lang,
        darkMode,
        toasts,
        setLang,
        toggleDarkMode,
        notify,
        dismissToast,
        signInWithGoogle,
        signInLocal,
        signInDemo,
        claimFirstAdmin,
        logout,
        switchTenant,
        refreshSession,
        can,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
