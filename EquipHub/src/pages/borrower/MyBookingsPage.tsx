import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { BookingRecord } from '../../types/equipHub.ts';
import {
  ConfirmDialog,
  EmptyState,
  formatDateTime,
  StatusTag,
  TableSkeleton,
} from '../../components/ui/Common.tsx';

export function MyBookingsPage() {
  const { pushToast } = useToast();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [cancelTarget, setCancelTarget] = useState<BookingRecord | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ bookings: BookingRecord[] }>('/api/bookings');
      setBookings(res.bookings);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiRequest(`/api/bookings/${cancelTarget.id}/cancel`, { method: 'POST' });
      pushToast('Booking request cancelled', 'success');
      setCancelTarget(null);
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to cancel booking', 'error');
    } finally {
      setCancelling(false);
    }
  };

  const filtered =
    statusFilter === 'all' ? bookings : bookings.filter((b) => b.status === statusFilter);

  const tabs = ['all', 'pending', 'approved', 'issued', 'completed', 'rejected', 'cancelled'];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">My Bookings</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track pending requests, view administrator remarks, and cancel eligible bookings.
          </p>
        </div>
        <Link
          to="/book"
          className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
        >
          New Booking
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
              statusFilter === tab
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No bookings in this view"
          description="Submit a booking request from the equipment catalog to see your reservations here."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Equipment</th>
                <th className="px-4 py-3">Booking Window</th>
                <th className="px-4 py-3">Purpose</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Decision / Remarks</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3.5">
                    <Link
                      to={`/equipment/${b.equipmentId}`}
                      className="font-semibold text-slate-900 hover:text-[#1D4ED8]"
                    >
                      {b.equipmentName}
                    </Link>
                    <p className="text-xs font-mono text-slate-500">{b.assetCode}</p>
                  </td>
                  <td className="px-4 py-3.5 text-xs tabular-nums text-slate-700">
                    <p>{formatDateTime(b.startDatetime)}</p>
                    <p className="text-slate-400">to {formatDateTime(b.endDatetime)}</p>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600 max-w-xs">{b.purpose}</td>
                  <td className="px-4 py-3.5">
                    <StatusTag status={b.status} overdue={b.isOverdue} />
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600 max-w-xs">
                    {b.approval ? (
                      <div>
                        <span className="font-medium capitalize text-slate-800">
                          {b.approval.decision}:
                        </span>{' '}
                        <span>{b.approval.remarks || 'No remarks'}</span>
                      </div>
                    ) : (
                      <span className="text-slate-400">Awaiting review</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    {b.status === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(b)}
                        className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        Cancel
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Booking Request"
        message={`Are you sure you want to cancel your request for ${cancelTarget?.equipmentName} (${cancelTarget?.assetCode})?`}
        confirmLabel="Yes, Cancel Booking"
        loading={cancelling}
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />
    </div>
  );
}
