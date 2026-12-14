import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { CalendarEvent, EquipmentItem } from '../../types/equipHub.ts';
import { StatusTag, TableSkeleton } from '../../components/ui/Common.tsx';

function getStartOfWeek(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  d.setDate(d.getDate() + diff);
  return d;
}

export function BookingCalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [equipmentId, setEquipmentId] = useState('');
  const [weekStart, setWeekStart] = useState(() => getStartOfWeek(new Date()));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ equipment: EquipmentItem[] }>('/api/equipment')
      .then((res) => setEquipment(res.equipment))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const query = equipmentId ? `?equipmentId=${encodeURIComponent(equipmentId)}` : '';
    apiRequest<{ events: CalendarEvent[] }>(`/api/calendar${query}`)
      .then((res) => setEvents(res.events))
      .finally(() => setLoading(false));
  }, [equipmentId]);

  const days = useMemo(() => {
    return Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      return d;
    });
  }, [weekStart]);

  const shiftWeek = (deltaDays: number) => {
    setWeekStart((prev) => {
      const next = new Date(prev);
      next.setDate(next.getDate() + deltaDays);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Booking Calendar</h1>
          <p className="mt-1 text-sm text-slate-600">
            Weekly schedule of pending, approved, and currently issued laboratory reservations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={equipmentId}
            onChange={(e) => setEquipmentId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="">All Laboratory Equipment</option>
            {equipment.map((eq) => (
              <option key={eq.id} value={eq.id}>
                [{eq.assetCode}] {eq.equipmentName}
              </option>
            ))}
          </select>

          <div className="flex items-center rounded-lg border border-slate-300 bg-white">
            <button
              type="button"
              onClick={() => shiftWeek(-7)}
              className="p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Previous week"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekStart(getStartOfWeek(new Date()))}
              className="border-x border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              This Week
            </button>
            <button
              type="button"
              onClick={() => shiftWeek(7)}
              className="p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Next week"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={4} />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          {days.map((day) => {
            const dayStart = new Date(day);
            dayStart.setHours(0, 0, 0, 0);
            const dayEnd = new Date(day);
            dayEnd.setHours(23, 59, 59, 999);

            const dayEvents = events.filter((ev) => {
              const s = new Date(ev.startDatetime);
              const e = new Date(ev.endDatetime);
              return s <= dayEnd && e >= dayStart;
            });

            const isToday = new Date().toDateString() === day.toDateString();

            return (
              <div
                key={day.toISOString()}
                className={`flex min-h-[260px] flex-col rounded-xl border bg-white p-3 ${
                  isToday ? 'border-[#1D4ED8]' : 'border-slate-200'
                }`}
              >
                <div className="border-b border-slate-100 pb-2">
                  <p className="text-xs font-medium text-slate-500">
                    {day.toLocaleDateString(undefined, { weekday: 'short' })}
                  </p>
                  <p
                    className={`font-display text-base font-bold tabular-nums ${
                      isToday ? 'text-[#1D4ED8]' : 'text-slate-900'
                    }`}
                  >
                    {day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  </p>
                </div>

                <div className="mt-3 flex-1 space-y-2">
                  {dayEvents.length === 0 ? (
                    <p className="text-xs text-slate-400">Open</p>
                  ) : (
                    dayEvents.map((ev) => {
                      const s = new Date(ev.startDatetime);
                      const e = new Date(ev.endDatetime);
                      const fmt = (d: Date) =>
                        d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
                      return (
                        <div
                          key={ev.id}
                          className={`rounded-lg border p-2.5 text-xs ${
                            ev.isMine
                              ? 'border-blue-200 bg-blue-50/70'
                              : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono font-semibold text-[#0A192F]">
                              {ev.assetCode}
                            </span>
                            <StatusTag status={ev.status} />
                          </div>
                          <p className="mt-1 font-medium text-slate-900 truncate">
                            {ev.equipmentName}
                          </p>
                          <p className="mt-0.5 tabular-nums text-[11px] text-slate-600">
                            {fmt(s)} – {fmt(e)}
                          </p>
                          <p className="mt-1 truncate text-[11px] text-slate-500">
                            {ev.requesterLabel}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
