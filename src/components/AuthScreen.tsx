import React, { useEffect, useState } from 'react';
import { Anchor, ArrowRight, Building2, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../lib/api';
import { t } from '../lib/i18n';

export const AuthScreen: React.FC = () => {
  const { signInWithGoogle, signInLocal, signInDemo, claimFirstAdmin, lang, setLang, darkMode, toggleDarkMode } = useAuth();
  const [tab, setTab] = useState<'signin' | 'setup'>('signin');
  const [canClaimAdmin, setCanClaimAdmin] = useState(false);
  // Keep the local demo entry visible even when the database is unavailable;
  // the sign-in request will report a clear error if its workspace cannot load.
  const demoAvailable = import.meta.env.DEV;
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    apiRequest<{ canClaimLocalAdmin: boolean }>('/auth/bootstrap-status', { skipAuth: true })
      .then((res) => setCanClaimAdmin(res.canClaimLocalAdmin))
      .catch(() => setCanClaimAdmin(false));
  }, []);

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete Google Sign-In.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      await signInDemo();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open the demo workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      if (tab === 'setup') {
        await claimFirstAdmin(fullName, email, password);
      } else {
        await signInLocal(email, password);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Maritime Institutional Panel */}
      <div className="lg:col-span-6 bg-[#0F294A] text-white p-8 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-600/30 border border-blue-400/30 flex items-center justify-center">
              <Anchor className="w-5 h-5 text-blue-200" />
            </div>
            <span className="text-lg font-bold tracking-tight whitespace-nowrap">
              {t(lang, 'brand')}
            </span>
          </div>

          <div className="mt-14 max-w-lg">
            <p className="text-sm text-blue-200 font-medium">
              {t(lang, 'brandOwner')} · Chattogram Port & Bangladesh Customs
            </p>
            <h1 className="mt-3 text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
              Multi-Tenant Clearing & Forwarding ERP
            </h1>
            <p className="mt-4 text-slate-300 text-base leading-relaxed">
              Manage independent C&F companies with strict tenant isolation, Chattogram Port import & export job registers, Bill of Entry tracking, recoverable disbursement separation, and granular 12-role access control.
            </p>
          </div>

          <div className="mt-12 grid sm:grid-cols-2 gap-6 max-w-lg border-t border-white/10 pt-8">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck className="w-4 h-4 text-blue-300 shrink-0" />
                <span>Tenant-Isolated Security</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                Server-side tenant resolution, RBAC enforcement, account lockout, and immutable audit logs.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Building2 className="w-4 h-4 text-blue-300 shrink-0" />
                <span>BDT & Multi-Currency</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                Exact DECIMAL(18,2) job costing separating recoverable Customs duty from service revenue.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300">
          <span>Asia/Dhaka (UTC+6) · BDT (৳) & USD</span>
          <span>English · বাংলা</span>
        </div>
      </div>

      {/* Right Authentication Workspace */}
      <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <div className="flex items-center justify-end gap-2">
          <div className="flex items-center p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-xs font-medium">
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                lang === 'en'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('bn')}
              className={`px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                lang === 'bn'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              বাংলা
            </button>
          </div>
          <button
            type="button"
            onClick={toggleDarkMode}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? t(lang, 'lightMode') : t(lang, 'darkMode')}</span>
          </button>
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-8">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t(lang, 'signInTitle')}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {t(lang, 'signInSubtitle')}
          </p>

          {/* Primary Google Sign-In */}
          <div className="mt-6">
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={submitting}
              className="w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-lg bg-[#0F294A] hover:bg-[#173B68] dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-sm font-medium transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.49-1.71 4.38-5.27 4.38-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.01.77 3.7 1.43l2.52-2.44C16.77 4.13 14.68 3.2 12.17 3.2 7.12 3.2 3.02 7.31 3.02 12.37s4.1 9.17 9.15 9.17c5.28 0 8.79-3.71 8.79-8.94 0-.6-.06-1.06-.15-1.5z"
                />
              </svg>
              <span>{t(lang, 'continueWithGoogle')}</span>
            </button>
          </div>

          {demoAvailable && (
            <div className="mt-3">
              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-900 dark:text-blue-100 text-sm font-semibold transition-colors disabled:opacity-60"
              >
                <span>{t(lang, 'tryDemo')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="mt-1.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
                {t(lang, 'demoReadOnlyNote')}
              </p>
            </div>
          )}

          <div className="my-6 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            <span>or company credentials</span>
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
          </div>

          {/* Segmented Tab Switch */}
          {canClaimAdmin && (
            <div className="mb-5 flex p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setTab('signin');
                  setErrorMsg('');
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === 'signin'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t(lang, 'staffSignIn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('setup');
                  setErrorMsg('');
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === 'setup'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t(lang, 'firstRunSetup')}
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleFormSubmit} className="space-y-4">
            {tab === 'setup' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {t(lang, 'fullNameLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Md. Rafiqul Islam"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {t(lang, 'emailLabel')}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@bengalmaritime-cnf.com.bd"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {t(lang, 'passwordLabel')}
              </label>
              <input
                type="password"
                required
                minLength={tab === 'setup' ? 8 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={tab === 'setup' ? 'Minimum 8 characters' : 'Enter your password'}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-medium transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <Lock className="w-4 h-4 text-slate-500" />
              <span>{tab === 'setup' ? t(lang, 'claimAdminBtn') : t(lang, 'signInBtn')}</span>
              <ArrowRight className="w-4 h-4 ml-1 text-slate-400" />
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          © {new Date().getFullYear()} ANZ Hi-Tech Solutions · All rights reserved.
        </p>
      </div>
    </div>
  );
};
