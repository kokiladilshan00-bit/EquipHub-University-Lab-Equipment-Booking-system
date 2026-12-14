import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { Category, EquipmentCondition, EquipmentItem, EquipmentStatus } from '../../types/equipHub.ts';
import {
  ConfirmDialog,
  EmptyState,
  EquipmentImage,
  Modal,
  StatusTag,
  TableSkeleton,
} from '../../components/ui/Common.tsx';

const PRESET_IMAGES = [
  { label: 'Workstation Laptop', url: '/src/assets/images/equip_laptop_workstation_1797266627007.jpg' },
  { label: 'Digital Oscilloscope', url: '/src/assets/images/equip_oscilloscope_bench_1797266625087.jpg' },
  { label: 'Cinema Camera Kit', url: '/src/assets/images/equip_cinema_camera_1797266626515.jpg' },
  { label: 'Network Fiber Switch', url: '/src/assets/images/equip_network_rack_1797266626988.jpg' },
  { label: '4K Laser Projector', url: '/src/assets/images/equip_laser_projector_1797266626472.jpg' },
];

export function AdminEquipmentPage() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<EquipmentItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<EquipmentItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ includeArchived: 'true' });
      if (search.trim()) params.set('search', search.trim());
      if (categoryId) params.set('categoryId', categoryId);
      if (status) params.set('status', status);
      const [eqRes, catRes] = await Promise.all([
        apiRequest<{ equipment: EquipmentItem[] }>(`/api/equipment?${params.toString()}`),
        apiRequest<{ categories: Category[] }>('/api/categories'),
      ]);
      setItems(eqRes.equipment);
      setCategories(catRes.categories);
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, status]);

  useEffect(() => {
    const t = window.setTimeout(load, 150);
    return () => window.clearTimeout(t);
  }, [load]);

  const quickUpdateStatus = async (item: EquipmentItem, availabilityStatus: EquipmentStatus) => {
    try {
      await apiRequest(`/api/equipment/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ availabilityStatus }),
      });
      pushToast(`Updated ${item.assetCode} status to ${availabilityStatus}`, 'success');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiRequest<{ archived: boolean }>(`/api/equipment/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      pushToast(
        res.archived
          ? `${deleteTarget.assetCode} archived to preserve booking history`
          : `${deleteTarget.assetCode} deleted`,
        'success',
      );
      setDeleteTarget(null);
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Equipment Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Add, update, upload photos, and control availability or maintenance states.
          </p>
        </div>
        <Link
          to="/admin/equipment/new"
          className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
        >
          <Plus className="h-4 w-4" />
          <span>Add Equipment</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search equipment name, asset code, brand..."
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
            <option value="">All Statuses</option>
            <option value="available">Available</option>
            <option value="issued">Issued</option>
            <option value="maintenance">Maintenance</option>
            <option value="damaged">Damaged</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No equipment found"
          description="Add new laboratory equipment or reset your filters."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Asset</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Quick Control</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <EquipmentImage
                        src={item.imageUrl}
                        alt={item.equipmentName}
                        className="h-11 w-14 rounded-lg object-cover shrink-0 border border-slate-200"
                      />
                      <div>
                        <p className="font-semibold text-slate-900">{item.equipmentName}</p>
                        <p className="text-xs text-slate-500">
                          <span className="font-mono font-semibold text-[#1D4ED8]">
                            {item.assetCode}
                          </span>{' '}
                          · {item.brand} {item.model}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{item.categoryName}</td>
                  <td className="px-4 py-3 text-xs capitalize text-slate-700">{item.condition}</td>
                  <td className="px-4 py-3">
                    <StatusTag status={item.availabilityStatus} />
                  </td>
                  <td className="px-4 py-3">
                    {item.availabilityStatus === 'issued' ? (
                      <span className="text-xs text-slate-400">Checked out</span>
                    ) : (
                      <select
                        value={item.availabilityStatus}
                        onChange={(e) =>
                          quickUpdateStatus(item, e.target.value as EquipmentStatus)
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs focus:border-[#1D4ED8] focus:outline-none"
                      >
                        <option value="available">Available</option>
                        <option value="maintenance">Maintenance</option>
                        <option value="damaged">Damaged</option>
                        <option value="archived">Archived</option>
                      </select>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <Link
                      to={`/admin/equipment/${item.id}/edit`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Equipment"
        message={`Remove ${deleteTarget?.equipmentName} (${deleteTarget?.assetCode})? Items with booking history are safely archived instead of permanently deleted.`}
        confirmLabel="Remove"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export function AdminEquipmentFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    categoryId: '',
    equipmentName: '',
    assetCode: '',
    brand: '',
    model: '',
    description: '',
    imageUrl: PRESET_IMAGES[0].url,
    condition: 'excellent' as EquipmentCondition,
    availabilityStatus: 'available' as EquipmentStatus,
    location: 'Main Engineering & Media Lab',
  });

  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        const catRes = await apiRequest<{ categories: Category[] }>('/api/categories');
        setCategories(catRes.categories);
        if (id) {
          const eqRes = await apiRequest<{ equipment: EquipmentItem }>(`/api/equipment/${id}`);
          const e = eqRes.equipment;
          setForm({
            categoryId: e.categoryId,
            equipmentName: e.equipmentName,
            assetCode: e.assetCode,
            brand: e.brand,
            model: e.model,
            description: e.description,
            imageUrl: e.imageUrl,
            condition: e.condition,
            availabilityStatus: e.availabilityStatus,
            location: e.location,
          });
        } else if (catRes.categories[0]) {
          setForm((f) => ({ ...f, categoryId: catRes.categories[0].id }));
        }
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [id]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2.5 * 1024 * 1024) {
      pushToast('Image must be 2.5 MB or smaller', 'error');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{ url: string }>('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, dataUrl }),
      });
      setForm((f) => ({ ...f, imageUrl: res.url }));
      pushToast('Image uploaded', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (isEdit && id) {
        await apiRequest(`/api/equipment/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(form),
        });
        pushToast('Equipment updated', 'success');
      } else {
        await apiRequest('/api/equipment', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        pushToast('Equipment added to inventory', 'success');
      }
      navigate('/admin/equipment');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <TableSkeleton rows={6} />;

  return (
    <div className="max-w-3xl space-y-6">
      <Link
        to="/admin/equipment"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Equipment Management</span>
      </Link>

      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          {isEdit ? 'Edit Equipment Record' : 'Add Laboratory Equipment'}
        </h1>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-6"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">Equipment Name</label>
            <input
              type="text"
              required
              value={form.equipmentName}
              onChange={(e) => setForm((f) => ({ ...f, equipmentName: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Asset Code</label>
            <input
              type="text"
              required
              value={form.assetCode}
              onChange={(e) => setForm((f) => ({ ...f, assetCode: e.target.value.toUpperCase() }))}
              placeholder="LAB007"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Category</label>
            <select
              required
              value={form.categoryId}
              onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.categoryName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Storage Location</label>
            <input
              type="text"
              required
              value={form.location}
              onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Brand</label>
            <input
              type="text"
              required
              value={form.brand}
              onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Model</label>
            <input
              type="text"
              required
              value={form.model}
              onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Condition</label>
            <select
              value={form.condition}
              onChange={(e) =>
                setForm((f) => ({ ...f, condition: e.target.value as EquipmentCondition }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value="excellent">Excellent</option>
              <option value="good">Good</option>
              <option value="fair">Fair</option>
              <option value="damaged">Damaged</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Availability Status</label>
            <select
              value={form.availabilityStatus}
              disabled={form.availabilityStatus === 'issued'}
              onChange={(e) =>
                setForm((f) => ({ ...f, availabilityStatus: e.target.value as EquipmentStatus }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none disabled:bg-slate-100"
            >
              <option value="available">Available</option>
              <option value="maintenance">Maintenance</option>
              <option value="damaged">Damaged</option>
              <option value="archived">Archived</option>
              {form.availabilityStatus === 'issued' && <option value="issued">Issued</option>}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">Technical Description</label>
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>

        <div className="space-y-3 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="text-xs font-medium text-slate-700">Equipment Photograph</label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5" />
              <span>{uploading ? 'Uploading...' : 'Upload Photo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-center">
            <div className="sm:col-span-4 overflow-hidden rounded-lg border border-slate-200">
              <EquipmentImage
                src={form.imageUrl}
                alt={form.equipmentName || 'Preview'}
                className="h-32 w-full object-cover"
              />
            </div>
            <div className="sm:col-span-8 space-y-2">
              <select
                value={PRESET_IMAGES.some((p) => p.url === form.imageUrl) ? form.imageUrl : ''}
                onChange={(e) => {
                  if (e.target.value) setForm((f) => ({ ...f, imageUrl: e.target.value }));
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="">Choose studio preset or upload custom image...</option>
                {PRESET_IMAGES.map((p) => (
                  <option key={p.url} value={p.url}>
                    Studio Preset: {p.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={form.imageUrl}
                onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                placeholder="Image URL or /uploads/..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Link
            to="/admin/equipment"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#1D4ED8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
          >
            {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Equipment'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function AdminCategoriesPage() {
  const { pushToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ categories: Category[] }>('/api/categories');
      setCategories(res.categories);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setModalOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setName(cat.categoryName);
    setDescription(cat.description);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/categories/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ categoryName: name, description }),
        });
        pushToast('Category updated', 'success');
      } else {
        await apiRequest('/api/categories', {
          method: 'POST',
          body: JSON.stringify({ categoryName: name, description }),
        });
        pushToast('Category added', 'success');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cat: Category) => {
    try {
      await apiRequest(`/api/categories/${cat.id}`, { method: 'DELETE' });
      pushToast('Category deleted', 'success');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Cannot delete category', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Category Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Organize laboratory hardware into structured equipment groups.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
        >
          <Plus className="h-4 w-4" />
          <span>New Category</span>
        </button>
      </div>

      {loading ? (
        <TableSkeleton rows={4} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Category Name</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3 text-right">Assigned Assets</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {categories.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-semibold text-slate-900">{c.categoryName}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{c.description || '—'}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                    {c.equipmentCount ?? 0}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(c)}
                      className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Category' : 'Add Equipment Category'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Category Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Category'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
