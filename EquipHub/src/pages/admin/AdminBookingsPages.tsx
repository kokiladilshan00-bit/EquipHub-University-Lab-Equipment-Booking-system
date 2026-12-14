import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { BookingRecord } from '../../types/equipHub.ts';
import {
  ConfirmDialog,
  EmptyState,
  formatDateTime,
  Modal,
  StatusTag,
  TableSkeleton,
} from '../../components/ui/Common.tsx';

export function AdminBookingsPage() {
  const { pushToast } = useToast();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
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

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiRequest(`/api/bookings/${cancelTarget.id}/cancel`, { method: 'POST' });
      pushToast('Booking cancelled', 'success');
      setCancelTarget(null);
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Cancel failed', 'error');
    } finally {
      setCancelling(false);
    }
  };

  const filtered = bookings.filter((b) => {
    if (statusFilter !== 'all' && b.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        b.equipmentName.toLowerCase().includes(q) ||
        b.assetCode.toLowerCase().includes(q) ||
        b.requesterName.toLowerCase().includes(q) ||
        b.requesterRegNo.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">All Booking Requests</h1>
        <p className="mt-1 text-sm text-slate-600">
          Inspect requester details, reservation schedules, and approval outcomes across the lab.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search requester, reg no, asset code..."
          className="w-full sm:w-72 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
        />
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {['all', 'pending', 'approved', 'issued', 'completed', 'rejected', 'cancelled'].map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ),
          )}
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No booking requests match"
          description="Try changing the status tab or search term."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Requester</th>
                <th className="px-4 py-3">Equipment</th>
                <th className="px-4 py-3">Reserved Window</th>
                <th className="px-4 py-3">Purpose</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{b.requesterName}</p>
                    <p className="text-xs text-slate-500">
                      <span className="capitalize">{b.requesterRole}</span> ·{' '}
                      <span className="font-mono">{b.requesterRegNo}</span>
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
                  <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">{b.purpose}</td>
                  <td className="px-4 py-3">
                    <StatusTag status={b.status} overdue={b.isOverdue} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {['pending', 'approved'].includes(b.status) ? (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(b)}
                        className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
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
        title="Cancel Reservation"
        message={`Cancel reservation for ${cancelTarget?.equipmentName} (${cancelTarget?.assetCode}) requested by ${cancelTarget?.requesterName}?`}
        confirmLabel="Cancel Reservation"
        loading={cancelling}
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleCancel}
      />
    </div>
  );
}

export function AdminApprovalsPage() {
  const { profile } = useAuth();
  const { pushToast } = useToast();
  const [allBookings, setAllBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [decisionModal, setDecisionModal] = useState<{
    booking: BookingRecord;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ bookings: BookingRecord[] }>('/api/bookings');
      setAllBookings(res.bookings);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pending = allBookings.filter((b) => b.status === 'pending');

  const getConflictReason = (candidate: BookingRecord): string | null => {
    if (['maintenance', 'damaged', 'archived'].includes(candidate.equipmentStatus)) {
      return `Equipment is currently marked as ${candidate.equipmentStatus}.`;
    }
    const cStart = new Date(candidate.startDatetime).getTime();
    const cEnd = new Date(candidate.endDatetime).getTime();
    const overlap = allBookings.find((other) => {
      if (other.id === candidate.id) return false;
      if (other.equipmentId !== candidate.equipmentId) return false;
      if (other.status !== 'approved' && other.status !== 'issued') return false;
      const oStart = new Date(other.startDatetime).getTime();
      const oEnd = new Date(other.endDatetime).getTime();
      return oStart < cEnd && oEnd > cStart;
    });
    if (overlap) {
      return `Overlaps ${overlap.status} booking by ${overlap.requesterName} (${formatDateTime(overlap.startDatetime)} – ${formatDateTime(overlap.endDatetime)}).`;
    }
    if (candidate.userId === profile?.id) {
      return 'Self-approval blocked: another administrator must review your own request.';
    }
    return null;
  };

  const handleDecision = async () => {
    if (!decisionModal) return;
    if (decisionModal.decision === 'rejected' && !remarks.trim()) {
      pushToast('Please enter rejection remarks for the borrower', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest(`/api/bookings/${decisionModal.booking.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision: decisionModal.decision,
          remarks: remarks.trim(),
        }),
      });
      pushToast(
        decisionModal.decision === 'approved'
          ? 'Booking approved and borrower notified'
          : 'Booking rejected with remarks',
        'success',
      );
      setDecisionModal(null);
      setRemarks('');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Decision blocked', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Booking Approvals & Conflict Prevention
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Approvals run inside PostgreSQL row-level transactions to prevent simultaneous double-approvals.
        </p>
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : pending.length === 0 ? (
        <EmptyState
          title="Approval queue is clear"
          description="There are no pending booking requests awaiting review right now."
        />
      ) : (
        <div className="space-y-4">
          {pending.map((b) => {
            const conflict = getConflictReason(b);
            return (
              <div
                key={b.id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#1D4ED8]">
                      {b.assetCode}
                    </span>
                    <span className="font-display text-base font-semibold text-slate-900">
                      {b.equipmentName}
                    </span>
                    <StatusTag status={b.equipmentStatus} />
                  </div>
                  <p className="text-xs text-slate-600">
                    Requested by <span className="font-semibold text-slate-900">{b.requesterName}</span>{' '}
                    (<span className="font-mono">{b.requesterRegNo}</span> ·{' '}
                    <span className="capitalize">{b.requesterRole}</span> · {b.requesterDepartment})
                  </p>
                  <p className="text-xs font-medium text-slate-800 tabular-nums">
                    Slot: {formatDateTime(b.startDatetime)} → {formatDateTime(b.endDatetime)}
                  </p>
                  <p className="text-xs text-slate-600">Purpose: {b.purpose}</p>
                  {conflict && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                      <span>{conflict}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setRemarks('');
                      setDecisionModal({ booking: b, decision: 'rejected' });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <X className="h-4 w-4" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(conflict)}
                    onClick={() => {
                      setRemarks('');
                      setDecisionModal({ booking: b, decision: 'approved' });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Check className="h-4 w-4" />
                    <span>Approve</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(decisionModal)}
        title={
          decisionModal?.decision === 'approved'
            ? 'Approve Booking Request'
            : 'Reject Booking Request'
        }
        description={
          decisionModal
            ? `${decisionModal.booking.equipmentName} (${decisionModal.booking.assetCode}) for ${decisionModal.booking.requesterName}`
            : undefined
        }
        onClose={() => setDecisionModal(null)}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              {decisionModal?.decision === 'rejected'
                ? 'Rejection Remarks (Required)'
                : 'Approval Remarks (Optional)'}
            </label>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder={
                decisionModal?.decision === 'rejected'
                  ? 'Explain why the request cannot be approved...'
                  : 'Collection instructions or accessory notes...'
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setDecisionModal(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleDecision}
              className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                decisionModal?.decision === 'rejected'
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
              }`}
            >
              {submitting
                ? 'Processing...'
                : decisionModal?.decision === 'approved'
                  ? 'Confirm Approval'
                  : 'Confirm Rejection'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
