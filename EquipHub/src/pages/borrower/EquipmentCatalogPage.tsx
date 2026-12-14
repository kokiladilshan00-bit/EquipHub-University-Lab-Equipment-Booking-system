import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { Category, EquipmentItem } from '../../types/equipHub.ts';
import {
  EmptyState,
  EquipmentImage,
  StatusTag,
  TableSkeleton,
} from '../../components/ui/Common.tsx';

export function EquipmentCatalogPage() {
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ categories: Category[] }>('/api/categories')
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set('search', search.trim());
        if (categoryId) params.set('categoryId', categoryId);
        if (status) params.set('status', status);
        const res = await apiRequest<{ equipment: EquipmentItem[] }>(
          `/api/equipment?${params.toString()}`,
        );
        if (active) setEquipment(res.equipment);
      } finally {
        if (active) setLoading(false);
      }
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, categoryId, status]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Equipment Catalogue</h1>
          <p className="mt-1 text-sm text-slate-600">
            Search laboratory assets by name or asset code, inspect condition, and request bookings.
          </p>
        </div>
        <Link
          to="/book"
          className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
        >
          New Booking Request
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, asset code (e.g. LAB001), brand..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
        <div className="md:col-span-4">
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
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
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="">All Availability</option>
            <option value="available">Available Only</option>
            <option value="issued">Currently Issued</option>
            <option value="maintenance">In Maintenance</option>
            <option value="damaged">Damaged</option>
          </select>
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : equipment.length === 0 ? (
        <EmptyState
          title="No matching equipment"
          description="Try clearing your search query or adjusting the category and availability filters."
          action={
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryId('');
                setStatus('');
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {equipment.map((item) => {
            const bookable = !['maintenance', 'damaged', 'archived'].includes(
              item.availabilityStatus,
            );
            return (
              <div
                key={item.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <EquipmentImage
                  src={item.imageUrl}
                  alt={item.equipmentName}
                  className="h-48 w-full object-cover"
                />
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#1D4ED8]">
                      {item.assetCode}
                    </span>
                    <StatusTag status={item.availabilityStatus} />
                  </div>
                  <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                    {item.equipmentName}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.categoryName} · {item.brand} {item.model}
                  </p>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600 line-clamp-2">
                    {item.description || 'Laboratory-grade equipment maintained by LAB-01.'}
                  </p>
                  <p className="mt-3 text-xs text-slate-500">
                    Condition: <span className="font-medium capitalize text-slate-800">{item.condition}</span> ·{' '}
                    {item.location}
                  </p>

                  <div className="mt-auto pt-4 flex items-center justify-between gap-3 border-t border-slate-100">
                    <Link
                      to={`/equipment/${item.id}`}
                      className="text-xs font-semibold text-slate-700 hover:text-[#1D4ED8]"
                    >
                      Details & Slots
                    </Link>
                    {bookable ? (
                      <Link
                        to={`/book/${item.id}`}
                        className="rounded-lg bg-[#0A192F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17315A]"
                      >
                        Book Equipment
                      </Link>
                    ) : (
                      <span className="text-xs font-medium text-slate-400">Unavailable</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
