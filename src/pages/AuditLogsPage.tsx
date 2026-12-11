import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { formatDateDhaka, t } from '../lib/i18n';

interface AuditRow {
  id: number;
  tenantId: number | null;
  userEmail: string;
  action: string;
  module: string;
  resourceType: string;
  resourceId: string;
  ipAddress: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export const AuditLogsPage: React.FC = () => {
  const { session, lang, notify } = useAuth();
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [scope, setScope] = useState<'tenant' | 'global'>('tenant');
  const [actionFilter, setActionFilter] = useState('all');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ scope });
      if (actionFilter !== 'all') qs.set('action', actionFilter);
      const res = await apiRequest<{ logs: AuditRow[] }>(`/audit-logs?${qs.toString()}`);
      setLogs(res.logs);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [scope, actionFilter, notify]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs, session?.tenant.id]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t(lang, 'navAudit')}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Immutable security, authentication, RBAC, and operational audit trail (Asia/Dhaka)
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {session?.user.isSuperAdmin && (
            <div className="flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-xs font-medium">
              <button
                type="button"
                onClick={() => setScope('tenant')}
                className={`px-3 py-1.5 rounded-md whitespace-nowrap ${
                  scope === 'tenant'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Active Company
              </button>
              <button
                type="button"
                onClick={() => setScope('global')}
                className={`px-3 py-1.5 rounded-md whitespace-nowrap ${
                  scope === 'global'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                All Platform
              </button>
            </div>
          )}

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            aria-label="Filter audit action"
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="all">All Actions</option>
            <option value="LOGIN">LOGIN</option>
            <option value="LOGIN_FAILED">LOGIN_FAILED</option>
            <option value="CREATE">CREATE</option>
            <option value="UPDATE">UPDATE</option>
            <option value="DELETE">DELETE</option>
            <option value="STATUS_CHANGE">STATUS_CHANGE</option>
            <option value="PERMISSION_UPDATE">PERMISSION_UPDATE</option>
            <option value="ACCESS_DENIED">ACCESS_DENIED</option>
          </select>

          <button
            type="button"
            onClick={loadLogs}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                <th className="py-3 px-4">Timestamp (Dhaka)</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action · Module</th>
                <th className="py-3 px-4">Resource</th>
                <th className="py-3 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    {t(lang, 'loading')}
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    {t(lang, 'noRecords')}
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono-num text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDateDhaka(log.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-slate-800 dark:text-slate-200 font-medium">
                      {log.userEmail}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          log.action === 'ACCESS_DENIED' || log.action === 'LOGIN_FAILED'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {log.action}
                      </span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="capitalize text-slate-600 dark:text-slate-400">
                        {log.module}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {log.resourceType ? `${log.resourceType} #${log.resourceId}` : '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400 max-w-md truncate font-mono-num">
                      {Object.keys(log.details || {}).length > 0
                        ? JSON.stringify(log.details)
                        : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
