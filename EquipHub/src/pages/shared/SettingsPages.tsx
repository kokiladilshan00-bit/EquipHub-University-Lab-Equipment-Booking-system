import React from 'react';
import { Link, NavLink, Navigate, Outlet } from 'react-router-dom';
import { ArrowUpCircle, CheckCircle2, Download, LoaderCircle, Monitor, RefreshCw, Settings2, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { type DesktopUpdateState, useDesktopUpdates } from '../../lib/desktopUpdates.ts';

export function SettingsLayout() {
  const { profile } = useAuth();
  const tabClass = ({ isActive }: {isActive: boolean}) =>
    `inline-flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold transition-colors ${isActive ? 'border-[#1D4ED8] text-[#1D4ED8]' : 'border-transparent text-slate-500 hover:text-slate-800'}`;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Settings</h1>
        <nav aria-label="Settings sections" className="mt-3 flex gap-3 border-b border-slate-200">
          <NavLink to="/settings/account" className={tabClass}>
            <UserRound className="h-4 w-4" /> Account
          </NavLink>
          {profile?.role === 'admin' && (
            <NavLink to="/settings/laboratory" className={tabClass}>
              <Settings2 className="h-4 w-4" /> Laboratory
            </NavLink>
          )}
        </nav>
      </div>
      <Outlet />
    </div>
  );
}
export function SettingsIndex() {
  return <Navigate to="/settings/account" replace />;
}
const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50';
function updateDescription(state: DesktopUpdateState) {
  switch (state.status) {
    case 'checking': return 'Checking GitHub for the latest release…';
    case 'up-to-date': return 'You are running the latest version.';
    case 'available': return `Version ${state.latestVersion ?? 'new'} is available.`;
    case 'downloading': return `Downloading EquipHub ${state.latestVersion ?? 'update'}…`;
    case 'downloaded': return `Version ${state.latestVersion} is ready to install.`;
    case 'installing': return 'Installing the update and restarting EquipHub…';
    case 'error': return state.error || 'Unable to check for updates.';
    case 'unsupported': return 'Updates are available in the installed Windows application.';
    default: return 'EquipHub checks for new releases automatically.';
  }
}
export function AccountSettingsPage() {
  const { profile } = useAuth();
  const { state, available, connectionError, run } = useDesktopUpdates();
  if (!profile) return null;

  const progress = Math.round(state?.progress ?? 0);
  const busy = state?.status === 'checking' || state?.status === 'downloading' || state?.status === 'installing';
  const status = state?.status;
  const downloaded = status === 'downloaded';
  const hasDownload = status === 'available';
  const buttonText = downloaded ? 'Restart & install' : hasDownload ? 'Download update' : status === 'checking' ? 'Checking…' : status === 'downloading' ? 'Downloading…' : status === 'installing' ? 'Installing…' : 'Check for updates';
  const ButtonIcon = busy ? LoaderCircle : downloaded ? ArrowUpCircle : hasDownload ? Download : RefreshCw;
  const role = profile.role === 'admin' ? 'Lab Administrator' : profile.role === 'lecturer' ? 'Lecturer' : 'Student';
  return (
    <div className="max-w-3xl space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6" aria-label="Account information">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
            <UserRound className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-bold text-slate-900">{profile.fullName}</p>
            <p className="break-all text-sm text-slate-500">{profile.email}</p>
            <p className="mt-1 text-xs font-medium text-slate-600">{role}</p>
          </div>
          <Link to="/profile" className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Edit profile</Link>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="updates-title">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Monitor className="h-5 w-5" />
          </div>
          <div>
            <h2 id="updates-title" className="font-display text-lg font-bold text-slate-900">Software updates</h2>
            <p className="mt-1 text-sm text-slate-500">Keep the EquipHub desktop application up to date.</p>
          </div>
        </div>

        {available ? (
          <>
            <div className="my-5 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-slate-500">Installed version</p>
                <p className="mt-1 font-display text-lg font-bold text-slate-900">{state?.currentVersion ? `v${state.currentVersion}` : 'Checking…'}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Latest version</p>
                <p className="mt-1 font-display text-lg font-bold text-slate-900">{state?.latestVersion ? `v${state.latestVersion}` : 'Not checked yet'}</p>
              </div>
            </div>
            <div role="status" aria-live="polite" className="min-h-12">
              <div className={`flex items-start gap-2 text-sm font-medium ${status === 'error' ? 'text-red-700' : downloaded || status === 'up-to-date' ? 'text-emerald-700' : 'text-slate-700'}`}>
                {(downloaded || status === 'up-to-date') && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
                {busy && <LoaderCircle className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />}
                <span>{state ? updateDescription(state) : 'Loading the desktop updater…'}</span>
              </div>
              {status === 'downloading' && (
                <div className="mt-3">
                  <div className="flex justify-between text-xs font-semibold text-slate-600">
                    <span>Download progress</span><span className="tabular-nums">{progress}%</span>
                  </div>
                  <div role="progressbar" aria-label="Update download progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full rounded-full bg-[#1D4ED8] transition-all duration-300" style={{width: `${progress}%`}} />
                  </div>
                </div>
              )}
              {downloaded && <p className="mt-2 text-xs text-slate-500">Restart now, or close EquipHub later to install automatically.</p>}
              {state?.lastCheckedAt && <p className="mt-2 text-xs text-slate-500">Last checked: {new Date(state.lastCheckedAt).toLocaleString()}</p>}
              {(connectionError || (downloaded && state?.error)) && <p className="mt-2 text-sm text-red-700">{connectionError || state?.error}</p>}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
              <button type="button" disabled={Boolean(busy || status === 'unsupported')} className={primary}
                onClick={() => void run(downloaded ? 'install' : hasDownload ? 'download' : 'check')}>
                <ButtonIcon className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} /> {buttonText}
              </button>
              <p className="text-xs text-slate-500">Automatic checks every 10 minutes · Downloads install on exit</p>
            </div>
          </>
        ) : (
          <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm text-slate-600">In-app updates are available in the installed Windows application.</p>
            <a href="https://github.com/kokiladilshan00-bit/EquipHub-University-Lab-Equipment-Booking-system/releases/latest" className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#1D4ED8] hover:underline">
              <Download className="h-4 w-4" /> Windows releases
            </a>
          </div>
        )}
      </section>
    </div>
  );
}
