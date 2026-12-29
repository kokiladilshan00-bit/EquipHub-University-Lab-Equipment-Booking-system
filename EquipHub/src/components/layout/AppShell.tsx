import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowUpCircle,
  AlertTriangle,
  BarChart3,
  Bell,
  Calendar,
  CheckCheck,
  CheckSquare,
  ClipboardList,
  Cpu,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Sun,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  PackageCheck,
  PackageOpen,
  PlusSquare,
  Settings,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import { hasNewUpdate, useDesktopUpdates } from '../../lib/desktopUpdates.ts';
import type { NotificationItem, Profile } from '../../types/equipHub.ts';
import { formatDateTime } from '../ui/Common.tsx';
import { EquipHubMark } from '../brand/EquipHubMark.tsx';
import './workspace.css';

function readPreference(key: string, fallback: string) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
function writePreference(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* Storage unavailable */ }
}

interface NavEntry {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
}

export function AppShell() {
  const { profile, logout, updateLocalProfile } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => readPreference('equiphub.sidebar', 'expanded') === 'collapsed');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => readPreference('equiphub.theme', 'light') === 'dark' ? 'dark' : 'light');
  useEffect(() => { writePreference('equiphub.sidebar', collapsed ? 'collapsed' : 'expanded'); }, [collapsed]);
  useEffect(() => { writePreference('equiphub.theme', theme); }, [theme]);
  useEffect(() => {
    if (!mobileOpen) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [mobileOpen]);
  const [bellOpen, setBellOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const { state: updateState } = useDesktopUpdates();
  const newUpdate = hasNewUpdate(updateState);
  const announcedVersion = useRef<string | null>(null);

  useEffect(() => {
    if (newUpdate && updateState?.latestVersion && announcedVersion.current !== updateState.latestVersion) {
      announcedVersion.current = updateState.latestVersion;
      pushToast(`EquipHub v${updateState.latestVersion} is available`, 'info', 'Open Settings → Account to view the download and install it.');
    }
  }, [newUpdate, updateState?.latestVersion, pushToast]);

  // Onboarding modal state for first-time Google OAuth users with PENDING regNo
  const [regNo, setRegNo] = useState('');
  const [department, setDepartment] = useState('Computer & Systems Engineering');
  const [phone, setPhone] = useState('');
  const [onboardRole, setOnboardRole] = useState<'student' | 'lecturer'>('student');
  const [savingOnboard, setSavingOnboard] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!profile) return;
    try {
      const data = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>(
        '/api/notifications',
      );
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // Silently ignore transient poll failure
    }
  }, [profile]);

  useEffect(() => {
    loadNotifications();
    const timer = window.setInterval(loadNotifications, 30000);
    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  useEffect(() => {
    setMobileOpen(false);
    setBellOpen(false);
  }, [location.pathname]);

  if (!profile) return null;

  const isAdmin = profile.role === 'admin';

  const navItems: NavEntry[] = isAdmin
    ? [
        { to: '/admin', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
        { to: '/admin/equipment', label: 'Equipment Management', icon: <Cpu className="h-4 w-4" /> },
        { to: '/admin/categories', label: 'Category Management', icon: <FolderKanban className="h-4 w-4" /> },
        { to: '/admin/bookings', label: 'Booking Requests', icon: <ClipboardList className="h-4 w-4" /> },
        { to: '/admin/calendar', label: 'Booking Calendar', icon: <Calendar className="h-4 w-4" /> },
        { to: '/admin/approvals', label: 'Booking Approvals', icon: <CheckSquare className="h-4 w-4" /> },
        { to: '/admin/issues', label: 'Issue Equipment', icon: <PackageOpen className="h-4 w-4" /> },
        { to: '/admin/returns', label: 'Return Equipment', icon: <PackageCheck className="h-4 w-4" /> },
        { to: '/admin/damage', label: 'Damage Reports', icon: <AlertTriangle className="h-4 w-4" /> },
        { to: '/admin/users', label: 'User Management', icon: <Users className="h-4 w-4" /> },
        { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
        { to: '/admin/reports', label: 'Reports & Analytics', icon: <BarChart3 className="h-4 w-4" /> },
        { to: '/admin/logs', label: 'Activity Logs', icon: <Activity className="h-4 w-4" /> },
        { to: '/settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
      ]
    : [
        { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
        { to: '/equipment', label: 'Browse Equipment', icon: <Cpu className="h-4 w-4" /> },
        { to: '/book', label: 'Book Equipment', icon: <PlusSquare className="h-4 w-4" /> },
        { to: '/bookings', label: 'My Bookings', icon: <ClipboardList className="h-4 w-4" /> },
        { to: '/calendar', label: 'Booking Calendar', icon: <Calendar className="h-4 w-4" /> },
        { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
        { to: '/profile', label: 'My Profile', icon: <UserCircle className="h-4 w-4" /> },
        { to: '/settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
      ];

  const handleMarkRead = async (id: string) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regNo.trim()) {
      pushToast('Registration number is required', 'error');
      return;
    }
    setSavingOnboard(true);
    try {
      const data = await apiRequest<{ profile: Profile }>('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          registrationNo: regNo.trim(),
          department: department.trim(),
          phone: phone.trim(),
          role: onboardRole,
        }),
      });
      updateLocalProfile(data.profile);
      pushToast('University profile completed', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save profile', 'error');
    } finally {
      setSavingOnboard(false);
    }
  };

  const currentNavLabel =
    navItems.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
    )?.label ?? 'EquipHub';

  const roleTitle =
    profile.role === 'admin'
      ? 'Lab Administrator'
      : profile.role === 'lecturer'
        ? 'Lecturer'
        : 'Student';

  const navGroups = isAdmin
    ? [{ label: 'Overview', items: navItems.slice(0, 1) },
       { label: 'Inventory', items: navItems.slice(1, 3) },
       { label: 'Reservations', items: navItems.slice(3, 6) },
       { label: 'Lab operations', items: navItems.slice(6, 9) },
       { label: 'Management', items: navItems.slice(9, 13) },
       { label: 'Preferences', items: navItems.slice(13) }]
    : [{ label: 'Workspace', items: navItems.slice(0, 5) },
       { label: 'Account', items: navItems.slice(5) }];

  const initials = profile.fullName.split(' ').filter(Boolean).slice(0, 2).map(n => n[0]).join('').toUpperCase();
  const sidebarContent = (compact: boolean, mobile: boolean) => (
    <div className={`eh-sidebar-content ${compact ? 'eh-sidebar-compact' : ''}`}>
      <div className="eh-sidebar-brand">
        <Link to={isAdmin ? '/admin' : '/dashboard'} className="eh-brand-link" aria-label="EquipHub dashboard">
          <EquipHubMark compact />
          {!compact && <div><strong>EquipHub</strong><span>University of Vavuniya</span></div>}
        </Link>
        {mobile && <button type="button" className="eh-sidebar-toggle" onClick={() => setMobileOpen(false)} aria-label="Close navigation menu"><X size={19} /></button>}
      </div>
      <nav className="eh-sidebar-nav" aria-label="Main navigation">
        {navGroups.map(group => (
          <div className="eh-nav-group" key={group.label}>
            {!compact && <p className="eh-nav-label">{group.label}</p>}
            {group.items.map(item => (
              <NavLink key={item.to} to={item.to} end={item.end} title={compact ? item.label : undefined} aria-label={item.label}
                className={({ isActive }) => `eh-nav-item ${isActive ? 'eh-nav-active' : ''}`}>
                {item.icon}
                {!compact && <span className="eh-nav-text">{item.label}</span>}
                {item.to === '/settings' && newUpdate && <span className="eh-nav-update" aria-label="Software update available" />}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="eh-sidebar-footer">
        {!compact && <div className="eh-sidebar-profile"><span className="eh-user-avatar" aria-hidden="true">{initials}</span><div><strong>{profile.fullName}</strong><span>{roleTitle}</span></div></div>}
        <button type="button" onClick={handleLogout} className="eh-nav-item" aria-label="Logout" title={compact ? 'Logout' : undefined}><LogOut size={17} />{!compact && <span>Logout</span>}</button>
      </div>
    </div>
  );

  return (
    <div className="equip-workspace" data-theme={theme}>
      <aside className={`eh-desktop-sidebar no-print ${collapsed ? 'eh-collapsed' : ''}`}>{sidebarContent(collapsed, false)}</aside>
      {mobileOpen && (
        <div className="eh-mobile-overlay no-print">
          <aside className="eh-mobile-sidebar">{sidebarContent(false, true)}</aside>
          <button type="button" aria-label="Close overlay" className="eh-backdrop" onClick={() => setMobileOpen(false)} />
        </div>
      )}
      <div className="eh-main">
        <header className="eh-header no-print">
          <div className="eh-header-left">
            <button type="button" onClick={() => setMobileOpen(true)} className="eh-header-icon eh-mobile-open" aria-label="Open menu" aria-expanded={mobileOpen}><Menu size={19} /></button>
            <button type="button" onClick={() => setCollapsed(c => !c)} className="eh-header-icon eh-desktop-collapse" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}</button>
            <div className="eh-breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{currentNavLabel}</strong></div>
          </div>

          <div className="eh-header-actions">
            <button type="button" className="eh-header-icon" onClick={() => setTheme(t => t === 'light' ? 'dark' : 'light')} aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'} title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</button>
            {newUpdate && (
              <Link to="/settings/account" aria-label="Software update available" className="flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100">
                <ArrowUpCircle className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">{updateState?.status === 'downloaded' ? 'Update ready' : updateState?.status === 'downloading' ? `Update ${Math.round(updateState.progress ?? 0)}%` : 'New update'}</span>
              </Link>
            )}
            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((o) => !o)}
                className="eh-header-icon relative"
                aria-label="Notifications"
                aria-expanded={bellOpen}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-md bg-red-600 px-1 text-[11px] font-bold text-white tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white shadow-xl z-40">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                    <span className="font-display text-sm font-semibold text-slate-900">
                      Notifications
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-8 text-center text-xs text-slate-500">
                        You have no notifications yet.
                      </p>
                    ) : (
                      notifications.slice(0, 6).map((item) => (
                        <div
                          key={item.id}
                          onClick={() => !item.isRead && handleMarkRead(item.id)}
                          className={`cursor-pointer px-4 py-3 transition-colors hover:bg-slate-50 ${
                            item.isRead ? 'bg-white' : 'bg-blue-50/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                            {!item.isRead && (
                              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#1D4ED8]" />
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-600 line-clamp-2">{item.message}</p>
                          <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                            {formatDateTime(item.createdAt)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="border-t border-slate-200 px-4 py-2.5 text-center">
                    <Link
                      to="/notifications"
                      className="text-xs font-medium text-[#1D4ED8] hover:underline"
                    >
                      View all notifications
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/settings/account"
              className="eh-header-profile"
            >
              <span className="eh-user-avatar" aria-hidden="true">{initials}</span>
              <div className="eh-header-profile-text leading-tight">
                <p className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                  {profile.fullName}
                </p>
                <p className="text-[11px] text-slate-500 whitespace-nowrap">{roleTitle}</p>
              </div>
            </Link>
          </div>
        </header>

        <main className="eh-content">
          <Outlet />
        </main>
      </div>

      {/* Onboarding dialog for newly signed-in Google users */}
      {profile.registrationNo === 'PENDING' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Complete Your University Profile
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Confirm your registration number and academic role to access laboratory equipment booking.
            </p>
            <form onSubmit={handleOnboardingSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Academic Role</label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(['student', 'lecturer'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setOnboardRole(r)}
                      className={`rounded-lg border px-3 py-2 text-sm font-medium capitalize ${
                        onboardRole === r
                          ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                          : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  University Registration / Staff ID
                </label>
                <input
                  type="text"
                  required
                  value={regNo}
                  onChange={(e) => setRegNo(e.target.value)}
                  placeholder="e.g. ENG/2024/0315"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Department</label>
                <input
                  type="text"
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Phone Number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+94 77 000 0000"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={savingOnboard}
                className="w-full rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
              >
                {savingOnboard ? 'Saving Profile...' : 'Continue to EquipHub'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
