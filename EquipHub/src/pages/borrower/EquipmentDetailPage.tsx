import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, MapPin, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { EquipmentItem } from '../../types/equipHub.ts';
import {
  EquipmentImage,
  formatDateTime,
  StatusTag,
  TableSkeleton,
} from '../../components/ui/Common.tsx';

interface SlotRow {
  id: string;
  startDatetime: string;
  endDatetime: string;
  status: string;
}

export function EquipmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [item, setItem] = useState<EquipmentItem | null>(null);
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiRequest<{ equipment: EquipmentItem; slots: SlotRow[] }>(`/api/equipment/${id}`)
      .then((res) => {
        setItem(res.equipment);
        setSlots(res.slots);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load equipment'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <TableSkeleton rows={5} />;
  if (error || !item) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6 text-sm text-red-700">
        {error || 'Equipment not found.'}
      </div>
    );
  }

  const bookable = !['maintenance', 'damaged', 'archived'].includes(item.availabilityStatus);

  return (
    <div className="space-y-6">
      <Link
        to="/equipment"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Equipment Catalogue</span>
      </Link>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-5">
          <EquipmentImage
            src={item.imageUrl}
            alt={item.equipmentName}
            className="h-72 w-full object-cover lg:h-full lg:min-h-[340px]"
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-sm font-semibold text-[#1D4ED8]">
                {item.assetCode}
              </span>
              <StatusTag status={item.availabilityStatus} />
            </div>

            <h1 className="mt-2 font-display text-2xl font-bold text-slate-900">
              {item.equipmentName}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {item.categoryName} · {item.brand} {item.model}
            </p>

            <p className="mt-4 text-sm leading-relaxed text-slate-700">
              {item.description || 'Standard laboratory hardware available for authorized academic use.'}
            </p>

            <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Physical Condition</dt>
                <dd className="mt-1 font-semibold capitalize text-slate-900">{item.condition}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Storage Location</dt>
                <dd className="mt-1 inline-flex items-center gap-1 font-medium text-slate-900">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  <span>{item.location}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Asset Code</dt>
                <dd className="mt-1 font-mono font-semibold text-slate-900">{item.assetCode}</dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 border-t border-slate-200 pt-5 flex flex-wrap items-center justify-between gap-4">
            {!bookable ? (
              <div className="flex items-center gap-2 text-xs font-medium text-amber-800">
                <ShieldAlert className="h-4 w-4 text-amber-600" />
                <span>
                  This equipment is currently {item.availabilityStatus} and cannot be reserved.
                </span>
              </div>
            ) : (
              <span className="text-xs text-slate-500">
                Check reserved slots below before selecting your reservation window.
              </span>
            )}

            {bookable && (
              <Link
                to={`/book/${item.id}`}
                className="rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF]"
              >
                Request Booking
              </Link>
            )}
          </div>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[#1D4ED8]" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Scheduled & Active Booking Windows
          </h2>
        </div>

        {slots.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No upcoming reservations conflict with this asset. All open lab hours are available.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Start</th>
                  <th className="py-2 pr-4">End</th>
                  <th className="py-2">Reservation State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {slots.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-4 tabular-nums text-slate-800">
                      {formatDateTime(s.startDatetime)}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-slate-800">
                      {formatDateTime(s.endDatetime)}
                    </td>
                    <td className="py-2.5">
                      <StatusTag status={s.status} />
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
