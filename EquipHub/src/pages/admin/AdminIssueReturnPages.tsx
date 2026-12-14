import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, BellRing, CheckCircle2 } from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { DamageSeverity, EquipmentCondition } from '../../types/equipHub.ts';
import {
  EmptyState,
  formatDateTime,
  Modal,
  StatusTag,
  TableSkeleton,
} from '../../components/ui/Common.tsx';

interface ReadyToIssueRow {
  bookingId: string;
  startDatetime: string;
  endDatetime: string;
  purpose: string;
  equipmentId: string;
  equipmentName: string;
  assetCode: string;
  equipmentCondition: EquipmentCondition;
  equipmentStatus: string;
  requesterName: string;
  requesterRegNo: string;
  requesterEmail: string;
}

interface ActiveIssueRow {
  issueId: string;
  bookingId: string;
  issuedAt: string;
  conditionBefore: string;
  issueRemarks: string;
  startDatetime: string;
  endDatetime: string;
  equipmentId: string;
  equipmentName: string;
  assetCode: string;
  requesterName: string;
  requesterRegNo: string;
  isOverdue?: boolean;
  returnedAt?: string | null;
  conditionAfter?: string | null;
  returnRemarks?: string | null;
  wasOverdue?: boolean;
}

export function AdminIssuePage() {
  const { pushToast } = useToast();
  const [ready, setReady] = useState<ReadyToIssueRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ReadyToIssueRow | null>(null);
  const [conditionBefore, setConditionBefore] = useState<EquipmentCondition>('good');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ readyToIssue: ReadyToIssueRow[] }>('/api/issues');
      setReady(res.readyToIssue);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openIssueModal = (row: ReadyToIssueRow) => {
    setSelected(row);
    setConditionBefore(row.equipmentCondition);
    setRemarks('');
  };

  const handleIssue = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      await apiRequest('/api/issues', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: selected.bookingId,
          conditionBefore,
          remarks,
        }),
      });
      pushToast(`Issued ${selected.assetCode} to ${selected.requesterName}`, 'success');
      setSelected(null);
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to issue equipment', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Issue Equipment</h1>
        <p className="mt-1 text-sm text-slate-600">
          Select an approved booking to inspect pre-issue condition and check out the physical asset.
        </p>
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : ready.length === 0 ? (
        <EmptyState
          title="No approved bookings awaiting checkout"
          description="Approved reservations appear here when ready to be handed over to the borrower."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Asset</th>
                <th className="px-4 py-3">Borrower</th>
                <th className="px-4 py-3">Scheduled Window</th>
                <th className="px-4 py-3">Asset Status</th>
                <th className="px-4 py-3 text-right">Checkout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ready.map((row) => (
                <tr key={row.bookingId} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{row.equipmentName}</p>
                    <p className="text-xs font-mono text-[#1D4ED8]">{row.assetCode}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    <p className="font-semibold text-slate-900">{row.requesterName}</p>
                    <p className="font-mono text-slate-500">{row.requesterRegNo}</p>
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums text-slate-700">
                    <p>{formatDateTime(row.startDatetime)}</p>
                    <p className="text-slate-400">to {formatDateTime(row.endDatetime)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusTag status={row.equipmentStatus} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={row.equipmentStatus !== 'available'}
                      onClick={() => openIssueModal(row)}
                      className="rounded-lg bg-[#0A192F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#17315A] disabled:opacity-40"
                    >
                      Issue Equipment
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        title="Record Equipment Issue"
        description={
          selected
            ? `Issuing ${selected.equipmentName} (${selected.assetCode}) to ${selected.requesterName}`
            : undefined
        }
        onClose={() => setSelected(null)}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Condition Before Issue
            </label>
            <select
              value={conditionBefore}
              onChange={(e) => setConditionBefore(e.target.value as EquipmentCondition)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value="excellent">Excellent</option>
              <option value="good">Good</option>
              <option value="fair">Fair</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Accessories & Handover Remarks
            </label>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Cables, power brick, carrying case, probe count..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleIssue}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {submitting ? 'Issuing...' : 'Confirm Checkout'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function AdminReturnPage() {
  const { pushToast } = useToast();
  const [issued, setIssued] = useState<ActiveIssueRow[]>([]);
  const [history, setHistory] = useState<ActiveIssueRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ActiveIssueRow | null>(null);
  const [conditionAfter, setConditionAfter] = useState<EquipmentCondition>('good');
  const [remarks, setRemarks] = useState('');
  const [damageDescription, setDamageDescription] = useState('');
  const [damageSeverity, setDamageSeverity] = useState<DamageSeverity>('medium');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        currentlyIssued: ActiveIssueRow[];
        returnHistory: ActiveIssueRow[];
      }>('/api/issues');
      setIssued(res.currentlyIssued);
      setHistory(res.returnHistory);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openReturnModal = (row: ActiveIssueRow) => {
    setSelected(row);
    setConditionAfter('good');
    setRemarks('');
    setDamageDescription('');
    setDamageSeverity('medium');
  };

  const handleReturn = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ wasOverdue: boolean }>('/api/returns', {
        method: 'POST',
        body: JSON.stringify({
          issueId: selected.issueId,
          conditionAfter,
          remarks,
          damageDescription: conditionAfter === 'damaged' ? damageDescription : undefined,
          damageSeverity: conditionAfter === 'damaged' ? damageSeverity : undefined,
        }),
      });
      pushToast(
        res.wasOverdue
          ? `Recorded overdue return for ${selected.assetCode}`
          : `Return recorded for ${selected.assetCode}`,
        res.wasOverdue ? 'info' : 'success',
      );
      setSelected(null);
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Return failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const sendOverdueNotice = async (bookingId: string) => {
    try {
      await apiRequest(`/api/overdue/${bookingId}/notify`, { method: 'POST' });
      pushToast('Overdue reminder dispatched', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to notify', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Return Equipment</h1>
        <p className="mt-1 text-sm text-slate-600">
          Equipment stays marked as issued until physically inspected and checked back in.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Currently Issued Equipment ({issued.length})
        </h2>

        {loading ? (
          <TableSkeleton rows={4} />
        ) : issued.length === 0 ? (
          <EmptyState
            title="No equipment currently checked out"
            description="All issued items have been returned to the laboratory."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Asset</th>
                  <th className="px-4 py-3">Borrower</th>
                  <th className="px-4 py-3">Issued At</th>
                  <th className="px-4 py-3">Expected Return</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {issued.map((row) => (
                  <tr key={row.issueId} className={row.isOverdue ? 'bg-red-50/40' : ''}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{row.equipmentName}</p>
                      <p className="text-xs font-mono text-[#1D4ED8]">{row.assetCode}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <p className="font-semibold text-slate-900">{row.requesterName}</p>
                      <p className="font-mono text-slate-500">{row.requesterRegNo}</p>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-600">
                      {formatDateTime(row.issuedAt)}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums font-medium text-slate-900">
                      {formatDateTime(row.endDatetime)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusTag status="issued" overdue={Boolean(row.isOverdue)} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {row.isOverdue && (
                        <button
                          type="button"
                          onClick={() => sendOverdueNotice(row.bookingId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <BellRing className="h-3.5 w-3.5" />
                          <span>Notify</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openReturnModal(row)}
                        className="rounded-lg bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                      >
                        Record Return
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-slate-900">Recent Return Log</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Asset</th>
                <th className="px-4 py-3">Borrower</th>
                <th className="px-4 py-3">Returned At</th>
                <th className="px-4 py-3">Condition After</th>
                <th className="px-4 py-3">Timeliness</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {history.slice(0, 10).map((h) => (
                <tr key={h.issueId}>
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs font-semibold text-[#1D4ED8]">
                      {h.assetCode}
                    </span>{' '}
                    <span className="font-medium text-slate-900">{h.equipmentName}</span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{h.requesterName}</td>
                  <td className="px-4 py-3 text-xs tabular-nums text-slate-700">
                    {formatDateTime(h.returnedAt)}
                  </td>
                  <td className="px-4 py-3 text-xs capitalize font-medium text-slate-800">
                    {h.conditionAfter}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {h.wasOverdue ? (
                      <span className="inline-flex items-center gap-1 font-medium text-red-700">
                        <AlertTriangle className="h-3.5 w-3.5" /> Returned Late
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> On Time
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={Boolean(selected)}
        title="Record Equipment Return"
        description={
          selected
            ? `Receiving ${selected.equipmentName} (${selected.assetCode}) from ${selected.requesterName}`
            : undefined
        }
        onClose={() => setSelected(null)}
      >
        <div className="space-y-4">
          {selected?.isOverdue && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              This asset is overdue (expected {formatDateTime(selected.endDatetime)}). Actual return timestamp will be logged.
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Condition After Return
            </label>
            <select
              value={conditionAfter}
              onChange={(e) => setConditionAfter(e.target.value as EquipmentCondition)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value="excellent">Excellent</option>
              <option value="good">Good</option>
              <option value="fair">Fair</option>
              <option value="damaged">Damaged (Creates Damage Ticket)</option>
            </select>
          </div>

          {conditionAfter === 'damaged' && (
            <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5">
              <div>
                <label className="block text-xs font-medium text-amber-900">Damage Severity</label>
                <select
                  value={damageSeverity}
                  onChange={(e) => setDamageSeverity(e.target.value as DamageSeverity)}
                  className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-amber-900">
                  Damage Description
                </label>
                <textarea
                  rows={2}
                  value={damageDescription}
                  onChange={(e) => setDamageDescription(e.target.value)}
                  placeholder="Describe observed hardware fault or physical damage..."
                  className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Return Remarks</label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Accessories checked, battery charged..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleReturn}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {submitting ? 'Recording...' : 'Confirm Return'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
