import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, BellRing, Plus } from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { BookingRecord } from '../../types/equipHub.ts';
import {
  formatDateTime,
  StatCard,
  StatusTag,
  TableSkeleton,
} from '../../components/ui/Common.tsx';

interface AdminSummary {
  stats: {
    totalEquipment: number;
    availableEquipment: number;
    pendingRequests: number;
    approvedBookings: number;
    issuedEquipment: number;
    overdueEquipment: number;
    damagedEquipment: number;
  };
}

interface IssuedRow {
  issueId: string;
  bookingId: string;
  assetCode: string;
  equipmentName: string;
  requesterName: string;
  requesterRegNo: string;
  endDatetime: string;
  isOverdue: boolean;
}

export function AdminDashboard() {
  const { pushToast } = useToast();
  const [stats, setStats] = useState<AdminSummary['stats'] | null>(null);
  const [pending, setPending] = useState<BookingRecord[]>([]);
  const [overdueItems, setOverdueItems] = useState<IssuedRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, bookRes, issueRes] = await Promise.all([
        apiRequest<AdminSummary>('/api/dashboard/summary'),
        apiRequest<{ bookings: BookingRecord[] }>('/api/bookings?status=pending'),
        apiRequest<{ currentlyIssued: IssuedRow[] }>('/api/issues'),
      ]);
      setStats(sumRes.stats);
      setPending(bookRes.bookings);
      setOverdueItems(issueRes.currentlyIssued.filter((i) => i.isOverdue));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sendReminder = async (bookingId: string) => {
    try {
      await apiRequest(`/api/overdue/${bookingId}/notify`, { method: 'POST' });
      pushToast('Overdue reminder sent to borrower', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to send reminder', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Laboratory Administration Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Central oversight of inventory, booking approvals, active loans, overdue alerts, and repairs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/admin/issues"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Issue Equipment
          </Link>
          <Link
            to="/admin/returns"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Record Return
          </Link>
          <Link
            to="/admin/equipment/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
          >
            <Plus className="h-4 w-4" />
            <span>Add Equipment</span>
          </Link>
        </div>
      </div>

      {/* 7 KPI Metrics */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Total Equipment" value={stats ? stats.totalEquipment : '—'} />
        <StatCard
          label="Available"
          value={stats ? stats.availableEquipment : '—'}
          tone="success"
        />
        <StatCard
          label="Pending Requests"
          value={stats ? stats.pendingRequests : '—'}
          tone="warning"
        />
        <StatCard
          label="Approved"
          value={stats ? stats.approvedBookings : '—'}
          tone="royal"
        />
        <StatCard
          label="Currently Issued"
          value={stats ? stats.issuedEquipment : '—'}
        />
        <StatCard
          label="Overdue"
          value={stats ? stats.overdueEquipment : '—'}
          tone="danger"
        />
        <StatCard
          label="Damaged / Maint."
          value={stats ? stats.damagedEquipment : '—'}
          tone="warning"
        />
      </div>

      {/* Overdue Warning Panel */}
      {overdueItems.length > 0 && (
        <section className="rounded-xl border border-red-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-red-200 bg-red-50 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-600" />
              <h2 className="font-display text-sm font-bold text-red-900">
                Overdue Equipment Warnings ({overdueItems.length})
              </h2>
            </div>
            <Link
              to="/admin/returns"
              className="text-xs font-semibold text-red-800 hover:underline"
            >
              Go to Return Equipment →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Asset</th>
                  <th className="px-4 py-2.5">Borrower</th>
                  <th className="px-4 py-2.5">Expected Return</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {overdueItems.map((item) => (
                  <tr key={item.issueId}>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-semibold text-[#1D4ED8]">
                        {item.assetCode}
                      </span>{' '}
                      <span className="font-medium text-slate-900">{item.equipmentName}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {item.requesterName} · <span className="font-mono">{item.requesterRegNo}</span>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-red-700 tabular-nums">
                      {formatDateTime(item.endDatetime)}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => sendReminder(item.bookingId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <BellRing className="h-3.5 w-3.5 text-red-600" />
                        <span>Notify</span>
                      </button>
                      <Link
                        to="/admin/returns"
                        className="inline-flex items-center rounded-lg bg-[#0A192F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#17315A]"
                      >
                        Process Return
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Pending Approvals Queue */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Pending Booking Requests
          </h2>
          <Link
            to="/admin/approvals"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
          >
            <span>Open Approval Queue</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <TableSkeleton rows={4} />
        ) : pending.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
            All booking requests have been reviewed.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Requester</th>
                  <th className="px-4 py-3">Equipment</th>
                  <th className="px-4 py-3">Requested Slot</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pending.slice(0, 6).map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{b.requesterName}</p>
                      <p className="text-xs text-slate-500">
                        {b.requesterRole} · <span className="font-mono">{b.requesterRegNo}</span>
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{b.equipmentName}</p>
                      <p className="text-xs font-mono text-slate-500">{b.assetCode}</p>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-700">
                      <p>{formatDateTime(b.startDatetime)}</p>
                      <p className="text-slate-400">to {formatDateTime(b.endDatetime)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusTag status={b.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to="/admin/approvals"
                        className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                      >
                        Review
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
