import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building, Check, Shield, Users, X } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell.tsx';
import { apiFetch, ROLE_LABELS } from '../../utils/api.ts';
import type {
  Department,
  UserProfile,
  UserRole,
} from '../../types/infrawatch.ts';

interface RegistrationRequest {
  id: number;
  fullName: string;
  email: string;
  departmentName: string;
  designation: string;
  requestedRole: UserRole;
  status: string;
  createdAt: string;
}

interface AuditLog {
  id: number;
  userEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export function AdminUsersPage() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [requests, setRequests] = useState<RegistrationRequest[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [deptName, setDeptName] = useState('');
  const [deptLocation, setDeptLocation] = useState('');
  const [deptCode, setDeptCode] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, rRes, lRes] = await Promise.all([
        apiFetch<{ users: UserProfile[]; departments: Department[] }>(
          '/api/admin/users',
        ),
        apiFetch<{ requests: RegistrationRequest[] }>(
          '/api/admin/registration-requests',
        ),
        apiFetch<{ logs: AuditLog[] }>('/api/admin/activity-logs'),
      ]);
      setUsers(uRes.users);
      setDepartments(uRes.departments);
      setRequests(rRes.requests);
      setLogs(lRes.logs);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load admin console',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const updateUserAccess = async (
    userId: number,
    patch: Partial<{ role: UserRole; status: string; departmentId: number }>,
  ) => {
    try {
      await apiFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user');
    }
  };

  const reviewRequest = async (
    id: number,
    status: 'approved' | 'rejected',
    role: UserRole,
  ) => {
    try {
      await apiFetch(`/api/admin/registration-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, role }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review failed');
    }
  };

  const handleAddDepartment = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/departments', {
        method: 'POST',
        body: JSON.stringify({
          departmentName: deptName,
          location: deptLocation,
          jurisdictionCode: deptCode || 'PWD-DIV',
        }),
      });
      setDeptName('');
      setDeptLocation('');
      setDeptCode('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add department');
    }
  };

  return (
    <AppShell
      title="Users, Departments & Access Control"
      subtitle="Manage role-based permissions, registration requests, departments, and security audit logs."
    >
      <div className="space-y-6">
        {error && (
          <div className="p-3 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-64 rounded-xl bg-slate-200 animate-pulse" />
        ) : (
          <>
            {/* Registration Requests */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#2675C9]" />
                <h2 className="text-base font-bold text-[#142C45]">
                  Registration Account Requests ({requests.length})
                </h2>
              </div>

              {requests.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No pending account registration requests.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {requests.map((r) => (
                    <div
                      key={r.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[#142C45]">
                          {r.fullName} · {r.email}
                        </p>
                        <p className="text-slate-500">
                          {r.designation} · {r.departmentName} · Requested:{' '}
                          {ROLE_LABELS[r.requestedRole]} · Status:{' '}
                          <strong className="capitalize">{r.status}</strong>
                        </p>
                      </div>
                      {r.status === 'pending' && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              reviewRequest(r.id, 'approved', r.requestedRole)
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#16A34A] text-white font-semibold inline-flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              reviewRequest(r.id, 'rejected', r.requestedRole)
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#DC2626] text-white font-semibold inline-flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Active Users Directory */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 overflow-x-auto">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#2675C9]" />
                <h2 className="text-base font-bold text-[#142C45]">
                  Authorized Platform Users ({users.length})
                </h2>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Officer</th>
                    <th className="py-2 pr-3">Department</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-[#142C45]">
                          {u.fullName}
                        </p>
                        <p className="text-slate-500">
                          {u.email} · {u.designation}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <select
                          value={u.departmentId ?? ''}
                          onChange={(e) =>
                            updateUserAccess(u.id, {
                              departmentId: Number(e.target.value),
                            })
                          }
                          className="min-h-[34px] px-2 rounded border border-slate-300 bg-white"
                        >
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.departmentName}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 pr-3">
                        <select
                          value={u.role}
                          onChange={(e) =>
                            updateUserAccess(u.id, {
                              role: e.target.value as UserRole,
                            })
                          }
                          className="min-h-[34px] px-2 rounded border border-slate-300 bg-white"
                        >
                          <option value="super_admin">Super Admin</option>
                          <option value="engineer">
                            Infrastructure Engineer
                          </option>
                          <option value="inspector">Field Inspector</option>
                          <option value="analyst">Data Analyst</option>
                        </select>
                      </td>
                      <td className="py-2.5">
                        <select
                          value={u.status}
                          onChange={(e) =>
                            updateUserAccess(u.id, { status: e.target.value })
                          }
                          className="min-h-[34px] px-2 rounded border border-slate-300 bg-white"
                        >
                          <option value="active">Active</option>
                          <option value="pending">Pending</option>
                          <option value="deactivated">Deactivated</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Departments & Audit Logs */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Building className="w-4 h-4 text-[#21A69A]" />
                  <h2 className="text-base font-bold text-[#142C45]">
                    Departments ({departments.length})
                  </h2>
                </div>
                <form
                  onSubmit={handleAddDepartment}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                >
                  <input
                    required
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    placeholder="Department name"
                    className="min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs"
                  />
                  <input
                    required
                    value={deptLocation}
                    onChange={(e) => setDeptLocation(e.target.value)}
                    placeholder="Location / Circle"
                    className="min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs"
                  />
                  <button
                    type="submit"
                    className="min-h-[38px] px-3 rounded-lg bg-[#142C45] text-white text-xs font-semibold"
                  >
                    Add Department
                  </button>
                </form>

                <div className="divide-y divide-slate-100 text-xs">
                  {departments.map((d) => (
                    <div
                      key={d.id}
                      className="py-2.5 flex items-center justify-between"
                    >
                      <span className="font-semibold text-[#142C45]">
                        {d.departmentName}
                      </span>
                      <span className="text-slate-500">
                        {d.location} · {d.jurisdictionCode}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-base font-bold text-[#142C45]">
                  System Activity Audit Logs
                </h2>
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs">
                  {logs.map((l) => (
                    <div key={l.id} className="py-2">
                      <p className="font-semibold text-[#142C45]">
                        {l.action} · {l.entityType}
                      </p>
                      <p className="text-slate-600">{l.details}</p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {l.userEmail} ·{' '}
                        {new Date(l.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
