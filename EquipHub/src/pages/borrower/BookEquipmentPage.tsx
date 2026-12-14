import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, CalendarClock, CheckCircle2 } from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { EquipmentItem } from '../../types/equipHub.ts';
import { formatDateTime, StatusTag } from '../../components/ui/Common.tsx';

interface SlotRow {
  id: string;
  startDatetime: string;
  endDatetime: string;
  status: string;
}

function defaultDateTimeLocal(hoursAhead: number): string {
  const d = new Date(Date.now() + hoursAhead * 3600 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function BookEquipmentPage() {
  const { equipmentId } = useParams<{ equipmentId?: string }>();
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const [equipmentList, setEquipmentList] = useState<EquipmentItem[]>([]);
  const [selectedId, setSelectedId] = useState(equipmentId ?? '');
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [startDatetime, setStartDatetime] = useState(() => defaultDateTimeLocal(2));
  const [endDatetime, setEndDatetime] = useState(() => defaultDateTimeLocal(5));
  const [purpose, setPurpose] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ equipment: EquipmentItem[] }>('/api/equipment').then((res) => {
      const bookable = res.equipment.filter(
        (e) => !['maintenance', 'damaged', 'archived'].includes(e.availabilityStatus),
      );
      setEquipmentList(bookable);
      if (!selectedId && bookable[0]) {
        setSelectedId(bookable[0].id);
      }
    });
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId) {
      setSlots([]);
      return;
    }
    apiRequest<{ slots: SlotRow[] }>(`/api/equipment/${selectedId}`)
      .then((res) => setSlots(res.slots))
      .catch(() => setSlots([]));
  }, [selectedId]);

  const startMs = new Date(startDatetime).getTime();
  const endMs = new Date(endDatetime).getTime();

  const conflictingSlot =
    !Number.isNaN(startMs) && !Number.isNaN(endMs)
      ? slots.find((s) => {
          if (s.status !== 'approved' && s.status !== 'issued') return false;
          const es = new Date(s.startDatetime).getTime();
          const ee = new Date(s.endDatetime).getTime();
          return es < endMs && ee > startMs;
        })
      : undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedId) {
      setError('Please select equipment.');
      return;
    }
    if (endMs <= startMs) {
      setError('Return date/time must be after start date/time.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          equipmentId: selectedId,
          startDatetime: new Date(startDatetime).toISOString(),
          endDatetime: new Date(endDatetime).toISOString(),
          purpose,
        }),
      });
      pushToast('Booking request submitted for approval', 'success');
      navigate('/bookings');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit booking request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Request Equipment Booking</h1>
        <p className="mt-1 text-sm text-slate-600">
          Select equipment and a reservation window. Overlapping reservations are automatically blocked.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7"
        >
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Laboratory Equipment</label>
            <select
              required
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value="">Select an equipment item...</option>
              {equipmentList.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  [{eq.assetCode}] {eq.equipmentName} — {eq.brand} {eq.model} ({eq.availabilityStatus})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Start Date & Time</label>
              <input
                type="datetime-local"
                required
                value={startDatetime}
                onChange={(e) => setStartDatetime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Expected Return Date & Time</label>
              <input
                type="datetime-local"
                required
                value={endDatetime}
                onChange={(e) => setEndDatetime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
          </div>

          {conflictingSlot ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div>
                <p className="font-semibold">Schedule Conflict Detected</p>
                <p className="mt-0.5">
                  Overlaps an existing {conflictingSlot.status} booking:{' '}
                  {formatDateTime(conflictingSlot.startDatetime)} –{' '}
                  {formatDateTime(conflictingSlot.endDatetime)}.
                </p>
              </div>
            </div>
          ) : (
            selectedId &&
            endMs > startMs && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Selected time window is free of confirmed overlaps.</span>
              </div>
            )
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Academic Purpose / Course Code
            </label>
            <textarea
              required
              rows={3}
              minLength={5}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g. EE304 Signal Processing lab bench testing and waveform capture"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || Boolean(conflictingSlot)}
              className="rounded-lg bg-[#1D4ED8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Booking Request'}
            </button>
          </div>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-[#1D4ED8]" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Reserved Slots for Selected Item
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Overlap rule: existing start &lt; new end AND existing end &gt; new start.
          </p>

          <div className="mt-4 space-y-2.5">
            {slots.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                No active or pending reservations found for this equipment.
              </p>
            ) : (
              slots.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs"
                >
                  <div className="tabular-nums text-slate-700">
                    <p className="font-medium">{formatDateTime(s.startDatetime)}</p>
                    <p className="text-slate-400">to {formatDateTime(s.endDatetime)}</p>
                  </div>
                  <StatusTag status={s.status} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
