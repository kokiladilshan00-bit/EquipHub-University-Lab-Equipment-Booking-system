import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  X,
  XCircle,
} from 'lucide-react';

export function StatCard({
  label,
  value,
  sublabel,
  tone = 'neutral',
}: {
  label: string;
  value: number | string;
  sublabel?: string;
  tone?: 'neutral' | 'royal' | 'success' | 'warning' | 'danger';
}) {
  const valueColor =
    tone === 'royal'
      ? 'text-[#1D4ED8]'
      : tone === 'success'
        ? 'text-emerald-700'
        : tone === 'warning'
          ? 'text-amber-700'
          : tone === 'danger'
            ? 'text-red-700'
            : 'text-[#0F172A]';

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-2 font-display text-2xl font-bold tabular-nums ${valueColor}`}>
        {value}
      </p>
      {sublabel && <p className="mt-1 text-xs text-slate-500">{sublabel}</p>}
    </div>
  );
}

export function StatusTag({
  status,
  overdue = false,
}: {
  status: string;
  overdue?: boolean;
}) {
  const normalized = overdue ? 'overdue' : status.toLowerCase();
  const map: Record<
    string,
    { label: string; color: string; bg: string; icon: React.ReactNode }
  > = {
    available: {
      label: 'Available',
      color: 'text-emerald-800 border-emerald-200',
      bg: 'bg-emerald-50',
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />,
    },
    approved: {
      label: 'Approved',
      color: 'text-[#1E40AF] border-blue-200',
      bg: 'bg-blue-50',
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-[#1D4ED8]" />,
    },
    pending: {
      label: 'Pending',
      color: 'text-amber-800 border-amber-200',
      bg: 'bg-amber-50',
      icon: <Clock className="h-3.5 w-3.5 text-amber-600" />,
    },
    issued: {
      label: 'Issued',
      color: 'text-[#0F2342] border-slate-300',
      bg: 'bg-slate-100',
      icon: <Clock className="h-3.5 w-3.5 text-[#0F2342]" />,
    },
    completed: {
      label: 'Completed',
      color: 'text-emerald-800 border-emerald-200',
      bg: 'bg-emerald-50',
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />,
    },
    overdue: {
      label: 'Overdue',
      color: 'text-red-800 border-red-200',
      bg: 'bg-red-50',
      icon: <AlertTriangle className="h-3.5 w-3.5 text-red-600" />,
    },
    rejected: {
      label: 'Rejected',
      color: 'text-red-800 border-red-200',
      bg: 'bg-red-50',
      icon: <XCircle className="h-3.5 w-3.5 text-red-600" />,
    },
    cancelled: {
      label: 'Cancelled',
      color: 'text-slate-600 border-slate-200',
      bg: 'bg-slate-50',
      icon: <XCircle className="h-3.5 w-3.5 text-slate-400" />,
    },
    maintenance: {
      label: 'Maintenance',
      color: 'text-amber-800 border-amber-200',
      bg: 'bg-amber-50',
      icon: <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />,
    },
    damaged: {
      label: 'Damaged',
      color: 'text-red-800 border-red-200',
      bg: 'bg-red-50',
      icon: <AlertTriangle className="h-3.5 w-3.5 text-red-600" />,
    },
    archived: {
      label: 'Archived',
      color: 'text-slate-600 border-slate-200',
      bg: 'bg-slate-100',
      icon: <XCircle className="h-3.5 w-3.5 text-slate-500" />,
    },
    active: {
      label: 'Active',
      color: 'text-emerald-800 border-emerald-200',
      bg: 'bg-emerald-50',
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />,
    },
    inactive: {
      label: 'Inactive',
      color: 'text-slate-600 border-slate-200',
      bg: 'bg-slate-100',
      icon: <XCircle className="h-3.5 w-3.5 text-slate-500" />,
    },
    resolved: {
      label: 'Resolved',
      color: 'text-emerald-800 border-emerald-200',
      bg: 'bg-emerald-50',
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />,
    },
    in_repair: {
      label: 'In Repair',
      color: 'text-amber-800 border-amber-200',
      bg: 'bg-amber-50',
      icon: <Clock className="h-3.5 w-3.5 text-amber-600" />,
    },
    reported: {
      label: 'Reported',
      color: 'text-red-800 border-red-200',
      bg: 'bg-red-50',
      icon: <AlertTriangle className="h-3.5 w-3.5 text-red-600" />,
    },
    written_off: {
      label: 'Written Off',
      color: 'text-slate-700 border-slate-200',
      bg: 'bg-slate-100',
      icon: <XCircle className="h-3.5 w-3.5 text-slate-500" />,
    },
  };

  const entry = map[normalized] ?? {
    label: status,
    color: 'text-slate-700 border-slate-200',
    bg: 'bg-slate-50',
    icon: null,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${entry.bg} ${entry.color}`}
    >
      {entry.icon}
      <span>{entry.label}</span>
    </span>
  );
}

export function EquipmentImage({
  src,
  alt,
  className = 'h-44 w-full object-cover',
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-400 ${className}`}
      >
        <Cpu className="h-8 w-8 text-slate-400" />
        <span className="mt-1.5 px-3 text-center text-xs font-medium text-slate-500 truncate max-w-full">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full ${maxWidth} rounded-xl border border-slate-200 bg-white shadow-xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900">{title}</h3>
            {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'danger',
  loading = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel} maxWidth="max-w-md">
      <p className="text-sm leading-relaxed text-slate-600">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={`rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${
            tone === 'danger'
              ? 'bg-red-600 hover:bg-red-700'
              : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
          }`}
        >
          {loading ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center justify-between gap-4 px-5 py-4 animate-pulse">
          <div className="h-4 w-1/3 rounded bg-slate-200" />
          <div className="h-4 w-1/4 rounded bg-slate-200" />
          <div className="h-4 w-20 rounded bg-slate-200" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <h4 className="font-display text-base font-semibold text-slate-900">{title}</h4>
      <p className="mt-1.5 max-w-md text-sm text-slate-500">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function formatDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
