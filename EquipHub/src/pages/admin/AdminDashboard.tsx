import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, ArrowDownLeft, BellRing, Boxes, CalendarDays,
  CheckCircle2, ClipboardList, Clock3, PackageCheck, PackageOpen, Plus,
  RefreshCw, type LucideIcon,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { BookingRecord } from '../../types/equipHub.ts';
import { formatDateTime, StatusTag, TableSkeleton } from '../../components/ui/Common.tsx';
import './dashboard.css';

interface AdminSummary {
  stats: {
    totalEquipment: number; availableEquipment: number; pendingRequests: number;
    approvedBookings: number; issuedEquipment: number; overdueEquipment: number;
    damagedEquipment: number;
  };
}
interface IssuedRow {
  issueId: string; bookingId: string; assetCode: string; equipmentName: string;
  requesterName: string; requesterRegNo: string; endDatetime: string; isOverdue: boolean;
}

function Metric({ label, value, icon: Icon, tone, to, detail }: {
  label: string; value: number | undefined; icon: LucideIcon; tone: string; to: string; detail: string;
}) {
  return (
    <Link to={to} className="dash-card dash-metric">
      <div className="dash-metric-top">
        <span className={'dash-icon dash-tone-' + tone}><Icon size={20} strokeWidth={1.8} /></span>
        <ArrowRight className="dash-metric-arrow" size={17} />
      </div>
      <span className="dash-metric-label">{label}</span>
      <strong className="dash-metric-value">{value ?? '—'}</strong>
      <span className="dash-muted">{detail}</span>
    </Link>
  );
}

function Availability({ stats }: { stats: AdminSummary['stats'] | null }) {
  const total = stats?.totalEquipment ?? 0;
  const available = stats?.availableEquipment ?? 0;
  const issued = stats?.issuedEquipment ?? 0;
  const damaged = stats?.damagedEquipment ?? 0;
  const first = total ? Math.min(100, available / total * 100) : 0;
  const second = total ? Math.min(100, (available + issued) / total * 100) : 0;
  const end = total ? Math.min(100, (available + issued + damaged) / total * 100) : 0;
  const other = Math.max(0, total - available - issued - damaged);
  const pct = total && stats ? Math.round(first) : null;
  const segments = [
    { label: 'Available', value: available, color: 'available' },
    { label: 'Currently issued', value: issued, color: 'issued' },
    { label: 'Damaged / maintenance', value: damaged, color: 'damaged' },
    ...(other ? [{ label: 'Other', value: other, color: 'other' }] : []),
  ];

  return (
    <section className="dash-card dash-availability" aria-labelledby="availability-title">
      <header className="dash-panel-header">
        <div><h2 id="availability-title">Equipment availability</h2><p>Current inventory status</p></div>
        <Link to="/admin/equipment" className="dash-icon-link" aria-label="View inventory"><ArrowRight size={18} /></Link>
      </header>
      <div className="dash-chart-content">
        <div className="dash-ring" aria-hidden="true" style={{
          background: total > 0 ? `conic-gradient(var(--dash-green) 0 ${first}%, var(--dash-blue) ${first}% ${second}%, var(--dash-amber) ${second}% ${end}%, var(--dash-chart-track) ${end}% 100%)` : 'var(--dash-chart-track)',
        }}>
          <div className="dash-ring-center"><strong>{pct === null ? '—' : pct + '%'}</strong><span>Available</span></div>
        </div>
        <div className="dash-legend" aria-label={stats ? `${total} equipment items; ${available} available` : 'Inventory not loaded'}>
          {segments.map((item) => (
            <div className="dash-legend-row" key={item.label}>
              <span className={'dash-dot dash-dot-' + item.color} aria-hidden="true" />
              <span>{item.label}</span><strong>{stats ? item.value : '—'}</strong>
            </div>
          ))}
        </div>
      </div>
      <div className="dash-approved">
        <span className="dash-icon dash-tone-blue"><CheckCircle2 size={19} /></span>
        <div><strong>Approved bookings</strong><p>Ready for equipment issue</p></div>
        <Link to="/admin/issues" aria-label="View approved bookings">{stats?.approvedBookings ?? '—'} <ArrowRight size={16} /></Link>
      </div>
    </section>
  );
}

export function AdminDashboard() {
  const { pushToast } = useToast();
  const [stats, setStats] = useState<AdminSummary['stats'] | null>(null);
  const [pending, setPending] = useState<BookingRecord[]>([]);
  const [overdueItems, setOverdueItems] = useState<IssuedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notifying, setNotifying] = useState<string[]>([]);
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumRes, bookRes, issueRes] = await Promise.all([
        apiRequest<AdminSummary>('/api/dashboard/summary'),
        apiRequest<{ bookings: BookingRecord[] }>('/api/bookings?status=pending'),
        apiRequest<{ currentlyIssued: IssuedRow[] }>('/api/issues'),
      ]);
      setStats(sumRes.stats);
      setPending(bookRes.bookings);
      setOverdueItems(issueRes.currentlyIssued.filter((i) => i.isOverdue));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load laboratory dashboard.');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const sendReminder = async (bookingId: string) => {
    setNotifying((prev) => [...prev, bookingId]);
    try {
      await apiRequest(`/api/overdue/${bookingId}/notify`, { method: 'POST' });
      pushToast('Overdue reminder sent to borrower', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to send reminder', 'error');
    } finally { setNotifying((prev) => prev.filter((id) => id !== bookingId)); }
  };

  return (
    <div className="admin-dashboard" aria-busy={loading}>
      <div className="dash-intro">
        <div>
          <p className="dash-date"><CalendarDays size={15} /> {new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</p>
          <h1>Laboratory dashboard</h1>
          <p className="dash-subtitle">Manage your inventory, reservations and equipment loans.</p>
        </div>
        <div className="dash-actions">
          <button className="dash-button dash-icon-button" onClick={() => void load()} disabled={loading} type="button" aria-label="Refresh dashboard" title="Refresh dashboard"><RefreshCw size={17} className={loading ? 'dash-spin' : ''} /></button>
          <Link to="/admin/issues" className="dash-button"><PackageOpen size={17} /> Issue equipment</Link>
          <Link to="/admin/returns" className="dash-button"><ArrowDownLeft size={17} /> Record return</Link>
          <Link to="/admin/equipment/new" className="dash-button dash-primary"><Plus size={18} /> Add equipment</Link>
        </div>
      </div>
      {error && <div className="dash-error" role="alert"><AlertTriangle size={19} /><div><strong>Unable to refresh dashboard</strong><p>{error}{stats ? ' Previously loaded data is shown.' : ''}</p></div><button type="button" className="dash-button" onClick={() => void load()}>Retry</button></div>}

      <div className="dash-metrics">
        <Metric label="Total equipment" value={stats?.totalEquipment} icon={Boxes} tone="blue" to="/admin/equipment" detail="Active inventory" />
        <Metric label="Available equipment" value={stats?.availableEquipment} icon={PackageCheck} tone="green" to="/admin/equipment" detail="Ready to reserve" />
        <Metric label="Pending requests" value={stats?.pendingRequests} icon={ClipboardList} tone="amber" to="/admin/approvals" detail="Awaiting review" />
        <Metric label="Overdue equipment" value={stats?.overdueEquipment} icon={Clock3} tone="red" to="/admin/returns" detail="Past return deadline" />
      </div>

      <div className="dash-overview-grid">
        <Availability stats={stats} />
        <section className="dash-card dash-overdue" aria-labelledby="overdue-title">
          <header className="dash-panel-header">
            <div className="dash-heading-with-icon">
              <span className="dash-icon dash-tone-red"><AlertTriangle size={20} /></span>
              <div><h2 id="overdue-title">Overdue equipment <span className="dash-count">{stats ? overdueItems.length : '—'}</span></h2><p>Returns requiring attention</p></div>
            </div>
            <Link to="/admin/returns" className="dash-text-link">View returns <ArrowRight size={16} /></Link>
          </header>
          {loading && !stats ? <TableSkeleton rows={3} /> : !stats ? <div className="dash-empty">Return data could not be loaded.</div> : overdueItems.length === 0 ? (
            <div className="dash-empty"><CheckCircle2 size={28} /><strong>No overdue returns</strong><p>All issued equipment is within its return window.</p></div>
          ) : (
            <div className="dash-overdue-list">
              {overdueItems.map((item) => (
                <article className="dash-overdue-row" key={item.issueId}>
                  <div className="dash-overdue-info"><strong>{item.equipmentName}</strong><p>{item.assetCode} · {item.requesterName} · {item.requesterRegNo}</p><span className="dash-overdue-date"><Clock3 size={13} /> Due {formatDateTime(item.endDatetime)}</span></div>
                  <div className="dash-row-actions">
                    <button type="button" onClick={() => void sendReminder(item.bookingId)} className="dash-button dash-small" disabled={notifying.includes(item.bookingId)}><BellRing size={15} /> {notifying.includes(item.bookingId) ? 'Sending…' : 'Notify'}</button>
                    <Link to="/admin/returns" className="dash-button dash-small dash-primary">Process return</Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="dash-card dash-pending" aria-labelledby="pending-title">
        <header className="dash-panel-header">
          <div className="dash-heading-with-icon"><span className="dash-icon dash-tone-amber"><ClipboardList size={20} /></span><div><h2 id="pending-title">Pending booking requests <span className="dash-count">{stats ? pending.length : '—'}</span></h2><p>Review requests and approve eligible reservations.</p></div></div>
          <Link to="/admin/approvals" className="dash-text-link">Open approval queue <ArrowRight size={16} /></Link>
        </header>
        {loading && !stats ? <TableSkeleton rows={4} /> : !stats ? <div className="dash-empty">Booking data could not be loaded.</div> : pending.length === 0 ? <div className="dash-empty"><CheckCircle2 size={28} /><strong>All caught up</strong><p>No pending booking requests.</p></div> : (
          <div className="dash-table-scroll">
            <table className="dash-table">
              <thead><tr><th scope="col">Requester</th><th scope="col">Equipment</th><th scope="col">Requested slot</th><th scope="col">Status</th><th scope="col" className="dash-right">Action</th></tr></thead>
              <tbody>{pending.slice(0, 6).map((b) => (
                <tr key={b.id}>
                  <td><div className="dash-person"><span aria-hidden="true" className="dash-initials">{b.requesterName.split(' ').filter(Boolean).slice(0, 2).map((n) => n[0]).join('').toUpperCase()}</span><div><strong>{b.requesterName}</strong><p>{b.requesterRole} · {b.requesterRegNo}</p></div></div></td>
                  <td><strong>{b.equipmentName}</strong><p>{b.assetCode}</p></td>
                  <td><span>{formatDateTime(b.startDatetime)}</span><p>to {formatDateTime(b.endDatetime)}</p></td>
                  <td><StatusTag status={b.status} /></td>
                  <td className="dash-right"><Link to="/admin/approvals" className="dash-button dash-small">Review <ArrowRight size={14} /></Link></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {pending.length > 6 && <div className="dash-table-footer">Showing 6 of {pending.length} requests <Link to="/admin/approvals" className="dash-text-link">View all requests <ArrowRight size={15} /></Link></div>}
      </section>
    </div>
  );
}
