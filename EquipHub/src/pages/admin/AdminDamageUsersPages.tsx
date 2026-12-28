import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type {
  DamageReportItem,
  DamageSeverity,
  EquipmentItem,
  Profile,
  RepairStatus,
  UserRole,
} from '../../types/equipHub.ts';
import {
  EmptyState,
  formatDateTime,
  Modal,
  StatusTag,
  TableSkeleton,
} from '../../components/ui/Common.tsx';

export function AdminDamagePage() {
  const { pushToast } = useToast();
  const [reports, setReports] = useState<DamageReportItem[]>([]);
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [resolveTarget, setResolveTarget] = useState<DamageReportItem | null>(null);
  const [restoreAvailability, setRestoreAvailability] = useState(true);
  const [restoredCondition, setRestoredCondition] = useState<'excellent' | 'good' | 'fair'>('good');
  const [form, setForm] = useState({
    equipmentId: '',
    damageDescription: '',
    severity: 'medium' as DamageSeverity,
    markStatus: 'damaged' as 'damaged' | 'maintenance',
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, eqRes] = await Promise.all([
        apiRequest<{ damageReports: DamageReportItem[] }>('/api/damage-reports'),
        apiRequest<{ equipment: EquipmentItem[] }>('/api/equipment?includeArchived=true'),
      ]);
      setReports(repRes.damageReports);
      setEquipment(eqRes.equipment);
      if (eqRes.equipment[0] && !form.equipmentId) {
        setForm((f) => ({ ...f, equipmentId: eqRes.equipment[0].id }));
      }
    } finally {
      setLoading(false);
    }
  }, [form.equipmentId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/damage-reports', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      pushToast('Damage report logged and equipment marked unavailable', 'success');
      setCreateOpen(false);
      setForm((f) => ({ ...f, damageDescription: '' }));
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to log damage', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateRepairStatus = async (
    report: DamageReportItem,
    repairStatus: RepairStatus,
    restore = false,
    cond: 'excellent' | 'good' | 'fair' = 'good',
  ) => {
    try {
      await apiRequest(`/api/damage-reports/${report.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          repairStatus,
          restoreAvailability: restore,
          restoredCondition: cond,
        }),
      });
      pushToast(`Repair ticket updated to ${repairStatus.replace('_', ' ')}`, 'success');
      setResolveTarget(null);
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Damage Reports</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track hardware faults, repair workflows, and verified operational restoration.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
        >
          <Plus className="h-4 w-4" />
          <span>Log Damage Report</span>
        </button>
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : reports.length === 0 ? (
        <EmptyState
          title="No damage reports recorded"
          description="All laboratory equipment is operating normally."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Equipment</th>
                <th className="px-4 py-3">Issue Description</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Repair Status</th>
                <th className="px-4 py-3">Reported</th>
                <th className="px-4 py-3 text-right">Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {reports.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{r.equipmentName}</p>
                    <p className="text-xs font-mono text-[#1D4ED8]">{r.assetCode}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 max-w-md">
                    {r.damageDescription}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold capitalize text-slate-800">
                    {r.severity}
                  </td>
                  <td className="px-4 py-3">
                    <StatusTag status={r.repairStatus} />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                    <p>{formatDateTime(r.reportedAt)}</p>
                    <p>by {r.reportedByName}</p>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    {r.repairStatus === 'reported' && (
                      <button
                        type="button"
                        onClick={() => updateRepairStatus(r, 'in_repair')}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Start Repair
                      </button>
                    )}
                    {(r.repairStatus === 'reported' || r.repairStatus === 'in_repair') && (
                      <button
                        type="button"
                        onClick={() => {
                          setRestoreAvailability(true);
                          setRestoredCondition('good');
                          setResolveTarget(r);
                        }}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Resolve & Restore
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={createOpen} title="Log Equipment Damage Report" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Equipment</label>
            <select
              required
              value={form.equipmentId}
              onChange={(e) => setForm((f) => ({ ...f, equipmentId: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {equipment.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  [{eq.assetCode}] {eq.equipmentName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Severity</label>
              <select
                value={form.severity}
                onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value as DamageSeverity }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Set Asset Status To</label>
              <select
                value={form.markStatus}
                onChange={(e) =>
                  setForm((f) => ({ ...f, markStatus: e.target.value as 'damaged' | 'maintenance' }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="damaged">Damaged (Unavailable)</option>
                <option value="maintenance">Maintenance (Unavailable)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Damage Description</label>
            <textarea
              required
              rows={3}
              value={form.damageDescription}
              onChange={(e) => setForm((f) => ({ ...f, damageDescription: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {saving ? 'Logging...' : 'Submit Damage Report'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(resolveTarget)}
        title="Confirm Repair Completion"
        description={
          resolveTarget
            ? `${resolveTarget.equipmentName} (${resolveTarget.assetCode})`
            : undefined
        }
        onClose={() => setResolveTarget(null)}
      >
        <div className="space-y-4">
          <label className="flex items-start gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={restoreAvailability}
              onChange={(e) => setRestoreAvailability(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
            />
            <span>
              I confirm this equipment has been tested operational and can be restored to{' '}
              <strong>Available</strong> status for student/lecturer bookings.
            </span>
          </label>
          {restoreAvailability && (
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Verified Post-Repair Condition
              </label>
              <select
                value={restoredCondition}
                onChange={(e) =>
                  setRestoredCondition(e.target.value as 'excellent' | 'good' | 'fair')
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="excellent">Excellent</option>
                <option value="good">Good</option>
                <option value="fair">Fair</option>
              </select>
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setResolveTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() =>
                resolveTarget &&
                updateRepairStatus(resolveTarget, 'resolved', restoreAvailability, restoredCondition)
              }
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Confirm Resolution
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

interface UserRow extends Profile {
  bookingCount: number;
}

interface UserBookingRow {
  id: string;
  startDatetime: string;
  endDatetime: string;
  purpose: string;
  status: string;
  equipmentName: string;
  assetCode: string;
}

export function AdminUsersPage() {
  const { profile: currentAdmin } = useAuth();
  const { pushToast } = useToast();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [historyUser, setHistoryUser] = useState<UserRow | null>(null);
  const [historyRows, setHistoryRows] = useState<UserBookingRow[]>([]);
  const [resetCode, setResetCode] = useState<{ name: string; code: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await apiRequest<{ users: UserRow[] }>(`/api/users${q}`);
      setUsers(res.users);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = window.setTimeout(load, 150);
    return () => window.clearTimeout(t);
  }, [load]);

  const updateUser = async (user: UserRow, patch: { accountStatus?: 'active' | 'inactive'; role?: UserRole }) => {
    try {
      await apiRequest(`/api/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      pushToast(`Updated ${user.fullName}`, 'success');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const issueReset = async (user: UserRow) => {
    if (!window.confirm('Have you verified this user’s identity in person?')) return;
    try {
      const { resetToken } = await apiRequest<{ resetToken: string }>(`/api/users/${user.id}/password-reset`, { method: 'POST' });
      setResetCode({ name: user.fullName, code: resetToken });
    } catch (err) { pushToast(err instanceof Error ? err.message : 'Reset failed', 'error'); }
  };

  const openHistory = async (user: UserRow) => {
    setHistoryUser(user);
    setHistoryRows([]);
    try {
      const res = await apiRequest<{ bookings: UserBookingRow[] }>(`/api/users/${user.id}/bookings`);
      setHistoryRows(res.bookings);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">User Management</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage student, lecturer, and laboratory administrator accounts and view borrowing history.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, registration no., department..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Reg. No. & Dept</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Bookings</th>
                <th className="px-4 py-3 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {users.map((u) => {
                const isSelf = u.id === currentAdmin?.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{u.fullName}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <p className="font-mono font-semibold">{u.registrationNo}</p>
                      <p className="text-slate-500">{u.department}</p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        disabled={isSelf}
                        value={u.role}
                        onChange={(e) => updateUser(u, { role: e.target.value as UserRole })}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs capitalize disabled:bg-slate-100"
                      >
                        <option value="student">Student</option>
                        <option value="lecturer">Lecturer</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <StatusTag status={u.accountStatus} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                      {u.bookingCount}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => openHistory(u)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        History
                      </button>
                      {!isSelf && u.role !== 'admin' && (
                        <button type="button" onClick={() => issueReset(u)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium">Reset password</button>
                      )}
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() =>
                            updateUser(u, {
                              accountStatus: u.accountStatus === 'active' ? 'inactive' : 'active',
                            })
                          }
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                            u.accountStatus === 'active'
                              ? 'border-red-200 text-red-700 hover:bg-red-50'
                              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {u.accountStatus === 'active' ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={Boolean(resetCode)} title={`Reset code — ${resetCode?.name ?? ''}`} description="Give this one-time code privately to the verified user. It expires in 30 minutes." onClose={() => setResetCode(null)}>
        <input className="w-full rounded border p-2 font-mono text-sm" readOnly value={resetCode?.code ?? ''} onFocus={(e) => e.target.select()} />
      </Modal>
      <Modal
        open={Boolean(historyUser)}
        title={`Booking History — ${historyUser?.fullName ?? ''}`}
        description={historyUser ? `${historyUser.registrationNo} · ${historyUser.email}` : undefined}
        onClose={() => setHistoryUser(null)}
        maxWidth="max-w-2xl"
      >
        {historyRows.length === 0 ? (
          <p className="text-sm text-slate-500">No bookings recorded for this user yet.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-200">
            {historyRows.map((b) => (
              <div key={b.id} className="py-3 flex items-start justify-between gap-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">
                    [{b.assetCode}] {b.equipmentName}
                  </p>
                  <p className="mt-0.5 tabular-nums text-slate-500">
                    {formatDateTime(b.startDatetime)} → {formatDateTime(b.endDatetime)}
                  </p>
                  <p className="mt-1 text-slate-600">{b.purpose}</p>
                </div>
                <StatusTag status={b.status} />
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
