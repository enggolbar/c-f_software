import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Plus, Save, ShieldCheck, Unlock, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { formatDateDhaka, t } from '../lib/i18n';

interface UserRow {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  designation: string;
  isSuperAdmin: boolean;
  status: string;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  roles: { id: number; name: string; slug: string }[];
}

interface RoleRow {
  id: number;
  slug: string;
  name: string;
  description: string;
  permissions: string[];
}

interface PermissionDef {
  id: number;
  module: string;
  action: string;
  code: string;
}
interface LoginHistoryRow { id: number; userId: number; fullName: string; email: string; authProvider: string; ipAddress: string; userAgent: string; createdAt: string; expiresAt: string; revokedAt: string | null }

const ACTIONS_ORDER = ['view', 'create', 'edit', 'delete', 'approve', 'post', 'cancel', 'export', 'print'];

export const UsersRolesPage: React.FC<{ initialTab?: 'users' | 'roles' | 'loginHistory'; selectedFeature?: string }> = ({ initialTab = 'users', selectedFeature }) => {
  const { session, lang, can, notify } = useAuth();
  const [activeTab, setActiveTab] = useState<'users' | 'roles' | 'loginHistory'>(initialTab);
  const [usersList, setUsersList] = useState<UserRow[]>([]);
  const [rolesList, setRolesList] = useState<RoleRow[]>([]);
  const [permsCatalog, setPermsCatalog] = useState<PermissionDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryRow[]>([]);
  const [loginHistoryLoading, setLoginHistoryLoading] = useState(false);

  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [draftPerms, setDraftPerms] = useState<Set<string>>(new Set());
  const [savingPerms, setSavingPerms] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [userForm, setUserForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    designation: '',
    password: '',
    roleId: 0,
  });
  const [creating, setCreating] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, rRes] = await Promise.all([
        can('users:view') ? apiRequest<{ users: UserRow[] }>('/users') : Promise.resolve({ users: [] }),
        can('roles:view') ? apiRequest<{ roles: RoleRow[]; permissionsCatalog: PermissionDef[] }>('/roles') : Promise.resolve({ roles: [], permissionsCatalog: [] }),
      ]);
      setUsersList(uRes.users);
      setRolesList(rRes.roles);
      setPermsCatalog(rRes.permissionsCatalog);
      if (rRes.roles.length > 0 && !selectedRoleId) {
        const firstEditable = rRes.roles.find((r) => r.slug !== 'super_admin') || rRes.roles[0];
        setSelectedRoleId(firstEditable.id);
        setDraftPerms(new Set(firstEditable.permissions));
      }
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to load users & RBAC.');
    } finally {
      setLoading(false);
    }
  }, [can, notify, selectedRoleId]);

  const loadLoginHistory = useCallback(async () => {
    setLoginHistoryLoading(true);
    try { const result = await apiRequest<{ sessions: LoginHistoryRow[] }>('/users/login-history'); setLoginHistory(result.sessions); }
    catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to load login history.'); }
    finally { setLoginHistoryLoading(false); }
  }, [notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll, session?.tenant.id]);
  useEffect(() => { if (activeTab === 'loginHistory') void loadLoginHistory(); }, [activeTab, loadLoginHistory, session?.tenant.id]);

  useEffect(() => { setActiveTab(initialTab === 'roles' && !can('roles:view') ? 'users' : initialTab); }, [initialTab, can]);

  const selectRole = (role: RoleRow) => {
    setSelectedRoleId(role.id);
    setDraftPerms(new Set(role.permissions));
  };

  const togglePerm = (code: string) => {
    setDraftPerms((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const handleSaveRolePerms = async () => {
    if (!selectedRoleId) return;
    setSavingPerms(true);
    try {
      await apiRequest(`/roles/${selectedRoleId}/permissions`, {
        method: 'PUT',
        body: { permissions: Array.from(draftPerms) },
      });
      notify('success', 'Role permissions updated and logged.');
      await loadAll();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Failed to update permissions.');
    } finally {
      setSavingPerms(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await apiRequest('/users', {
        method: 'POST',
        body: {
          fullName: userForm.fullName,
          email: userForm.email,
          phone: userForm.phone,
          designation: userForm.designation,
          password: userForm.password,
          roleIds: [userForm.roleId],
        },
      });
      notify('success', `Created staff account for ${userForm.fullName}`);
      setCreateOpen(false);
      setUserForm({ fullName: '', email: '', phone: '', designation: '', password: '', roleId: 0 });
      await loadAll();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unable to create user.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleUserStatus = async (u: UserRow) => {
    const nextStatus = u.status === 'active' ? 'inactive' : 'active';
    try {
      await apiRequest(`/users/${u.id}`, { method: 'PATCH', body: { status: nextStatus } });
      notify('success', `${u.fullName} marked as ${nextStatus}`);
      await loadAll();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Status change failed.');
    }
  };

  const handleUnlock = async (u: UserRow) => {
    try {
      await apiRequest(`/users/${u.id}`, { method: 'PATCH', body: { unlockAccount: true } });
      notify('success', `Unlocked account for ${u.fullName}`);
      await loadAll();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Unlock failed.');
    }
  };

  const handleRevokeSessions = async (u: UserRow) => {
    try {
      await apiRequest(`/users/${u.id}/revoke-sessions`, { method: 'POST' });
      notify('success', `Revoked active sessions for ${u.email}`);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Revocation failed.');
    }
  };

  const modulesList = Array.from(
    new Set(
      permsCatalog
        .filter((p) => session?.user.isSuperAdmin || p.module !== 'saas')
        .map((p) => p.module)
    )
  );
  const selectedRole = rolesList.find((r) => r.id === selectedRoleId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t(lang, 'navUsers')}
          </h1>
          {selectedFeature && <p className="mt-1 text-xs font-medium text-blue-700 dark:text-blue-400">{selectedFeature}{selectedFeature === 'Employee Login' ? ' · Manage employee accounts, assigned roles, status and access recovery' : selectedFeature === 'Permission Settings' ? ' · Edit the selected role’s permission matrix and save an audited change' : selectedFeature === 'Branch Management' ? ' · Branch directory is available under System Settings' : ''}</p>}
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Company staff directory ({usersList.length}/{session?.tenant.maxUsers} plan quota) · 12-Role Granular RBAC Matrix
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-xs font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`px-3 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'users'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Users ({usersList.length})
            </button>
            {can('roles:view') && <button
              type="button"
              onClick={() => setActiveTab('roles')}
              className={`px-3 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'roles'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              RBAC Matrix ({rolesList.length})
            </button>}
            {can('users:view') && <button type="button" onClick={() => setActiveTab('loginHistory')} className={`px-3 py-1.5 rounded-md transition-colors whitespace-nowrap ${activeTab === 'loginHistory' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}>Login history</button>}
          </div>

          {activeTab === 'users' && can('users:create') && can('roles:view') && (
            <button
              type="button"
              onClick={() => {
                const defaultRole = rolesList.find((r) => r.slug === 'cnf_operator') || rolesList[0];
                setUserForm({
                  fullName: '',
                  email: '',
                  phone: '',
                  designation: '',
                  password: '',
                  roleId: defaultRole?.id || 0,
                });
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'addUser')}</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === 'users' ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                  <th className="py-3 px-4">Staff Member</th>
                  <th className="py-3 px-4">Assigned Role(s)</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Last Login (Dhaka)</th>
                  <th className="py-3 px-4 text-right">Security Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                      {t(lang, 'loading')}
                    </td>
                  </tr>
                ) : (
                  usersList.map((u) => {
                    const isLocked = u.lockedUntil && new Date(u.lockedUntil) > new Date();
                    return (
                      <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {u.fullName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {u.email} {u.designation ? `· ${u.designation}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                          {u.roles.map((r) => r.name).join(', ') || 'Unassigned'}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium">
                          {isLocked ? (
                            <span className="text-red-600 dark:text-red-400">Locked</span>
                          ) : u.status === 'active' ? (
                            <span className="text-emerald-700 dark:text-emerald-400">Active</span>
                          ) : (
                            <span className="text-slate-500">Inactive</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs font-mono-num text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {formatDateDhaka(u.lastLoginAt)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {can('users:edit') && (
                            <div className="inline-flex items-center gap-2">
                              {isLocked && (
                                <button
                                  type="button"
                                  onClick={() => handleUnlock(u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-amber-300 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                                >
                                  <Unlock className="w-3 h-3" />
                                  <span>Unlock</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRevokeSessions(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <KeyRound className="w-3 h-3" />
                                <span>Revoke</span>
                              </button>
                              {u.id !== session?.user.id && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserStatus(u)}
                                  className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  {u.status === 'active' ? 'Deactivate' : 'Activate'}
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'roles' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Role List */}
          <div className="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {rolesList.map((role) => (
              <button
                key={role.id}
                type="button"
                onClick={() => selectRole(role)}
                className={`w-full text-left px-4 py-3.5 transition-colors ${
                  selectedRoleId === role.id
                    ? 'bg-blue-50 dark:bg-blue-950/40'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {role.name}
                  </span>
                  <span className="text-xs font-mono-num text-slate-500">
                    {role.permissions.length} perms
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {role.description}
                </p>
              </button>
            ))}
          </div>

          {/* Permission Grid */}
          <div className="lg:col-span-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  <span>{selectedRole?.name || 'Select Role'}</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedRole?.slug === 'super_admin'
                    ? 'Super Admin holds immutable platform-wide permissions.'
                    : 'Toggle granular module actions enforced on every API route.'}
                </p>
              </div>
              {can('roles:edit') && selectedRole && selectedRole.slug !== 'super_admin' && (
                <button
                  type="button"
                  onClick={handleSaveRolePerms}
                  disabled={savingPerms}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60 whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingPerms ? 'Saving...' : 'Save Permissions'}</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 font-semibold">Module</th>
                    {ACTIONS_ORDER.map((act) => (
                      <th key={act} className="py-2.5 px-2 text-center font-semibold capitalize">
                        {act}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {modulesList.map((mod) => (
                    <tr key={mod} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 px-4 font-medium capitalize text-slate-800 dark:text-slate-200">
                        {mod}
                      </td>
                      {ACTIONS_ORDER.map((act) => {
                        const code = `${mod}:${act}`;
                        const checked = draftPerms.has(code);
                        const disabled =
                          !can('roles:edit') || selectedRole?.slug === 'super_admin';
                        return (
                          <td key={code} className="py-2.5 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={disabled}
                              onChange={() => togglePerm(code)}
                              aria-label={`${mod} ${act}`}
                              className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 disabled:opacity-50"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800"><h2 className="font-semibold">Employee login history</h2><p className="mt-1 text-xs text-slate-500">Tenant-scoped session audit · newest first · last 300 sessions</p></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800"><tr>{['Employee','Login time (Dhaka)','Provider','IP address','Browser / device','Session state','Expiry'].map((label) => <th key={label} className="p-3">{label}</th>)}</tr></thead><tbody className="divide-y dark:divide-slate-800">{loginHistoryLoading ? <tr><td colSpan={7} className="p-10 text-center text-slate-500">{t(lang, 'loading')}</td></tr> : loginHistory.length ? loginHistory.map((row) => <tr key={row.id}><td className="p-3"><span className="font-medium">{row.fullName}</span><span className="block text-xs text-slate-500">{row.email}</span></td><td className="p-3 text-xs">{formatDateDhaka(row.createdAt)}</td><td className="p-3 text-xs">{row.authProvider}</td><td className="p-3 font-mono-num text-xs">{row.ipAddress || '—'}</td><td className="max-w-xs truncate p-3 text-xs" title={row.userAgent}>{row.userAgent || '—'}</td><td className="p-3 text-xs">{row.revokedAt ? `Revoked ${formatDateDhaka(row.revokedAt)}` : new Date(row.expiresAt) > new Date() ? 'Active / expires later' : 'Expired'}</td><td className="p-3 text-xs">{formatDateDhaka(row.expiresAt)}</td></tr>) : <tr><td colSpan={7} className="p-10 text-center text-slate-500">No login sessions are available for this tenant.</td></tr>}</tbody></table></div>
        </section>
      )}

      {/* Create User Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Add Company Staff User
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  required
                  value={userForm.fullName}
                  onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Work Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={userForm.email}
                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Designation
                  </label>
                  <input
                    value={userForm.designation}
                    onChange={(e) => setUserForm({ ...userForm, designation: e.target.value })}
                    placeholder="Customs Officer"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Initial Password * (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Assign Role *
                  </label>
                  <select
                    required
                    value={userForm.roleId}
                    onChange={(e) => setUserForm({ ...userForm, roleId: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {rolesList
                      .filter((r) => r.slug !== 'super_admin')
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60"
                >
                  {creating ? 'Creating...' : 'Create Staff Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
