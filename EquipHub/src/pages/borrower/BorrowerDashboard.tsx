import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Calendar, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { BookingRecord, EquipmentItem } from '../../types/equipHub.ts';
import {
  EmptyState,
  EquipmentImage,
  formatDateTime,
  StatCard,
  StatusTag,
  TableSkeleton,
} from '../../components/ui/Common.tsx';

interface BorrowerSummary {
  stats: {
    availableEquipment: number;
    pendingBookings: number;
    approvedBookings: number;
    completedBookings: number;
    overdueBookings: number;
  };
}

export function BorrowerDashboard() {
  const { profile } = useAuth();
  const [summary, setSummary] = useState<BorrowerSummary['stats'] | null>(null);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [sumRes, bookRes, equipRes] = await Promise.all([
          apiRequest<BorrowerSummary>('/api/dashboard/summary'),
          apiRequest<{ bookings: BookingRecord[] }>('/api/bookings'),
          apiRequest<{ equipment: EquipmentItem[] }>('/api/equipment?status=available'),
        ]);
        if (!active) return;
        setSummary(sumRes.stats);
        setBookings(bookRes.bookings);
        setEquipment(equipRes.equipment);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  if (!profile) return null;

  const isLecturer = profile.role === 'lecturer';
  const overdueList = bookings.filter((b) => b.isOverdue);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {isLecturer ? 'Lecturer Laboratory Portal' : 'Student Laboratory Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isLecturer
              ? `Welcome, ${profile.fullName}. Reserve hardware for lectures, demonstrations, and research sessions.`
              : `Welcome, ${profile.fullName}. Browse lab equipment, submit booking requests, and track your active loans.`}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/calendar"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Calendar className="h-4 w-4 text-slate-500" />
            <span>Booking Calendar</span>
          </Link>
          <Link
            to="/book"
            className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Book Equipment</span>
          </Link>
        </div>
      </div>

      {overdueList.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-5 py-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <p className="text-sm font-semibold text-red-900">
                Action Required: {overdueList.length} Overdue Equipment Return
              </p>
              <p className="mt-0.5 text-xs text-red-700">
                {overdueList.map((o) => `${o.equipmentName} (${o.assetCode})`).join(', ')} exceeded the
                scheduled return deadline. Please return items to the lab desk immediately.
              </p>
            </div>
          </div>
          <Link
            to="/bookings"
            className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
          >
            View My Loans
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Available Equipment"
          value={summary ? summary.availableEquipment : '—'}
          sublabel="Ready for reservation"
          tone="royal"
        />
        <StatCard
          label="My Pending Bookings"
          value={summary ? summary.pendingBookings : '—'}
          sublabel="Awaiting admin approval"
          tone="warning"
        />
        <StatCard
          label="My Approved Bookings"
          value={summary ? summary.approvedBookings : '—'}
          sublabel="Approved or currently issued"
          tone="success"
        />
        <StatCard
          label="My Completed Bookings"
          value={summary ? summary.completedBookings : '—'}
          sublabel="Returned on record"
        />
      </div>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-900">Recent Bookings</h2>
          <Link
            to="/bookings"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
          >
            <span>All bookings</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <TableSkeleton rows={4} />
        ) : bookings.length === 0 ? (
          <EmptyState
            title="No reservations yet"
            description="Browse the equipment catalog to submit your first laboratory reservation request."
            action={
              <Link
                to="/equipment"
                className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
              >
                Browse Equipment
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Equipment</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {bookings.slice(0, 5).map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{b.equipmentName}</p>
                      <p className="text-xs font-mono text-slate-500">{b.assetCode}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      <p>{formatDateTime(b.startDatetime)}</p>
                      <p className="text-slate-400">to {formatDateTime(b.endDatetime)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusTag status={b.status} overdue={b.isOverdue} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-xs truncate">
                      {b.approval?.remarks || b.purpose}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Available Equipment Highlights
          </h2>
          <Link
            to="/equipment"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
          >
            <span>Open full catalog</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {equipment.slice(0, 3).map((item) => (
            <div
              key={item.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white flex flex-col"
            >
              <EquipmentImage src={item.imageUrl} alt={item.equipmentName} className="h-44 w-full object-cover" />
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#1D4ED8]">{item.assetCode}</span>
                  <StatusTag status={item.availabilityStatus} />
                </div>
                <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                  {item.equipmentName}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {item.categoryName} · {item.brand} {item.model}
                </p>
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <Link
                    to={`/equipment/${item.id}`}
                    className="text-xs font-semibold text-slate-700 hover:text-slate-900"
                  >
                    View details
                  </Link>
                  <Link
                    to={`/book/${item.id}`}
                    className="rounded-lg bg-[#0A192F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#17315A]"
                  >
                    Reserve
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
