import React, { useCallback, useEffect, useState } from 'react';
import { Download, Printer, Search } from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { ActivityLogItem, Category, LabSettings } from '../../types/equipHub.ts';
import {
  formatDateTime,
  StatCard,
  StatusTag,
  TableSkeleton,
} from '../../components/ui/Common.tsx';

interface ReportsPayload {
  totals: {
    equipmentCount: number;
    bookingCount: number;
    overdueCount: number;
    damageCount: number;
  };
  availabilitySummary: Record<string, number>;
  bookingStatusSummary: Record<string, number>;
  mostFrequentlyBooked: Array<{
    assetCode: string;
    equipmentName: string;
    categoryName: string;
    count: number;
  }>;
  overdueRows: Array<{
    id: string;
    assetCode: string;
    equipmentName: string;
    userName: string;
    registrationNo: string;
    endDatetime: string;
    returnedAt: string | null;
    status: string;
  }>;
  damageRows: Array<{
    id: string;
    assetCode: string;
    equipmentName: string;
    severity: string;
    repairStatus: string;
    reportedAt: string;
  }>;
  bookingRows: Array<{
    id: string;
    assetCode: string;
    equipmentName: string;
    categoryName: string;
    userName: string;
    registrationNo: string;
    status: string;
    startDatetime: string;
    endDatetime: string;
  }>;
  userActivity: Array<{
    userName: string;
    registrationNo: string;
    role: string;
    totalBookings: number;
    completed: number;
    overdueCount: number;
  }>;
}

export function AdminReportsPage() {
  const [data, setData] = useState<ReportsPayload | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ categories: Category[] }>('/api/categories')
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (categoryId) params.set('categoryId', categoryId);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest<ReportsPayload>(`/api/reports?${params.toString()}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, categoryId, search]);

  useEffect(() => {
    const t = window.setTimeout(load, 150);
    return () => window.clearTimeout(t);
  }, [load]);

  const exportCsv = () => {
    if (!data) return;
    const headers = [
      'Booking ID',
      'Asset Code',
      'Equipment',
      'Category',
      'User',
      'Reg No',
      'Status',
      'Start',
      'End',
    ];
    const escapeCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = data.bookingRows.map((r) =>
      [
        r.id,
        r.assetCode,
        r.equipmentName,
        r.categoryName,
        r.userName,
        r.registrationNo,
        r.status,
        r.startDatetime,
        r.endDatetime,
      ]
        .map(escapeCell)
        .join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `equiphub-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxFreq = Math.max(1, ...(data?.mostFrequentlyBooked.map((m) => m.count) ?? [1]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Reports & Analytics</h1>
          <p className="mt-1 text-sm text-slate-600">
            Equipment utilization, booking trends, overdue returns, and maintenance history.
          </p>
        </div>
        <div className="flex items-center gap-3 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!data}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#17315A] disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-12 no-print">
        <div className="md:col-span-3">
          <label className="block text-[11px] font-medium text-slate-500">From Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-[11px] font-medium text-slate-500">To Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-[11px] font-medium text-slate-500">Category</label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.categoryName}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <label className="block text-[11px] font-medium text-slate-500">Search</label>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Asset or borrower..."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
      </div>

      {loading || !data ? (
        <TableSkeleton rows={6} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatCard label="Equipment Records" value={data.totals.equipmentCount} />
            <StatCard label="Filtered Bookings" value={data.totals.bookingCount} tone="royal" />
            <StatCard label="Overdue Incidents" value={data.totals.overdueCount} tone="danger" />
            <StatCard label="Damage Tickets" value={data.totals.damageCount} tone="warning" />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Most Frequently Booked Bar Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Most Frequently Booked Equipment
              </h2>
              <div className="mt-4 space-y-3">
                {data.mostFrequentlyBooked.length === 0 ? (
                  <p className="text-xs text-slate-500">No booking data for current filters.</p>
                ) : (
                  data.mostFrequentlyBooked.slice(0, 6).map((item) => (
                    <div key={item.assetCode} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800">
                          <span className="font-mono text-[#1D4ED8]">{item.assetCode}</span> ·{' '}
                          {item.equipmentName}
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          {item.count}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#1D4ED8]"
                          style={{ width: `${Math.round((item.count / maxFreq) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Availability & Booking Status Breakdown */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 space-y-6">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Equipment Availability
                </h2>
                <div className="mt-3 space-y-2 text-xs">
                  {Object.entries(data.availabilitySummary).map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between">
                      <StatusTag status={k} />
                      <span className="font-mono font-semibold tabular-nums text-slate-900">{v}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-200 pt-5">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Booking Status Distribution
                </h2>
                <div className="mt-3 space-y-2 text-xs">
                  {Object.entries(data.bookingStatusSummary).map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between">
                      <StatusTag status={k} />
                      <span className="font-mono font-semibold tabular-nums text-slate-900">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Overdue Report */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Overdue Equipment Report
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Asset</th>
                      <th className="px-4 py-2.5">User</th>
                      <th className="px-4 py-2.5">Due</th>
                      <th className="px-4 py-2.5">Returned</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.overdueRows.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-4 text-slate-500">
                          No overdue records in selected period.
                        </td>
                      </tr>
                    ) : (
                      data.overdueRows.map((r) => (
                        <tr key={r.id}>
                          <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                            {r.assetCode}
                          </td>
                          <td className="px-4 py-2.5">{r.userName}</td>
                          <td className="px-4 py-2.5 tabular-nums">{formatDateTime(r.endDatetime)}</td>
                          <td className="px-4 py-2.5 tabular-nums text-red-700">
                            {r.returnedAt ? formatDateTime(r.returnedAt) : 'Not returned'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* User Activity */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  User Booking Activity
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Borrower</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
                      <th className="px-4 py-2.5 text-right">Completed</th>
                      <th className="px-4 py-2.5 text-right">Overdue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.userActivity.map((u) => (
                      <tr key={u.registrationNo + u.userName}>
                        <td className="px-4 py-2.5">
                          <span className="font-semibold text-slate-900">{u.userName}</span> ·{' '}
                          <span className="font-mono text-slate-500">{u.registrationNo}</span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {u.totalBookings}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {u.completed}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-red-700">
                          {u.overdueCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function AdminLogsPage() {
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ logs: ActivityLogItem[] }>('/api/activity-logs')
      .then((res) => setLogs(res.logs))
      .finally(() => setLoading(false));
  }, []);

  const filtered = logs.filter((l) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      l.action.toLowerCase().includes(q) ||
      l.description.toLowerCase().includes(q) ||
      (l.actorName ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Activity Logs</h1>
        <p className="mt-1 text-sm text-slate-600">
          Chronological audit trail of reservations, approvals, checkouts, returns, and system updates.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter logs by action, actor, or description..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 text-xs tabular-nums text-slate-500 whitespace-nowrap">
                    {formatDateTime(l.createdAt)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1D4ED8] whitespace-nowrap">
                    {l.action}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                    {l.actorName || 'System'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{l.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminSettingsPage() {
  const { pushToast } = useToast();
  const [settings, setSettings] = useState<LabSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{ settings: LabSettings }>('/api/settings').then((res) => setSettings(res.settings));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ settings: LabSettings }>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          labName: settings.labName,
          labCode: settings.labCode,
          location: settings.location,
          operatingHours: settings.operatingHours,
          maxBookingHours: Number(settings.maxBookingHours),
          overdueGraceMinutes: Number(settings.overdueGraceMinutes),
        }),
      });
      setSettings(res.settings);
      pushToast('Laboratory settings saved', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return <TableSkeleton rows={4} />;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Laboratory Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure laboratory identity, operating hours, and booking policy thresholds.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">Laboratory Name</label>
            <input
              type="text"
              required
              value={settings.labName}
              onChange={(e) => setSettings({ ...settings, labName: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Laboratory Code</label>
            <input
              type="text"
              required
              value={settings.labCode}
              onChange={(e) => setSettings({ ...settings, labCode: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700">Campus Location</label>
            <input
              type="text"
              required
              value={settings.location}
              onChange={(e) => setSettings({ ...settings, location: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700">Operating Hours</label>
            <input
              type="text"
              required
              value={settings.operatingHours}
              onChange={(e) => setSettings({ ...settings, operatingHours: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Max Booking Duration (Hours)
            </label>
            <input
              type="number"
              min={1}
              max={720}
              required
              value={settings.maxBookingHours}
              onChange={(e) =>
                setSettings({ ...settings, maxBookingHours: Number(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Overdue Grace Period (Minutes)
            </label>
            <input
              type="number"
              min={0}
              max={240}
              required
              value={settings.overdueGraceMinutes}
              onChange={(e) =>
                setSettings({ ...settings, overdueGraceMinutes: Number(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>
        </div>
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#1D4ED8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
