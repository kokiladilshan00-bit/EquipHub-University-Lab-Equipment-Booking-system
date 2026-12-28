import React from 'react';
import {
  ArrowUpCircle, CalendarCheck2, Download, GraduationCap, LoaderCircle,
  PackageSearch, RefreshCw, ShieldCheck,
} from 'lucide-react';
import { EquipHubMark } from '../../components/brand/EquipHubMark.tsx';
import { useDesktopUpdates } from '../../lib/desktopUpdates.ts';
import labPhoto from '../../assets/images/lab_hero_facility_1797266626489.jpg';
import './auth.css';

const features = [
  { icon: CalendarCheck2, label: 'Conflict-Free Booking' },
  { icon: PackageSearch, label: 'Equipment Tracking' },
  { icon: ShieldCheck, label: 'Secure Access' },
];

function UniversityBrand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? 'auth-brand auth-brand--compact' : 'auth-brand'}>
      <div className="auth-brand-name">
        <EquipHubMark />
        <div>
          <span className="auth-wordmark">EquipHub<span className="auth-wordmark-dot">.</span></span>
          <span className="auth-brand-description">Laboratory management</span>
        </div>
      </div>
      <div className="auth-university">
        <GraduationCap aria-hidden="true" size={17} strokeWidth={1.8} />
        <span>University of Vavuniya</span>
      </div>
    </div>
  );
}

function AuthUpdateFooter() {
  const { available, state, connectionError, run } = useDesktopUpdates();
  const status = state?.status;
  const busy = status === 'checking' || status === 'downloading' || status === 'installing';
  const unsupported = status === 'unsupported';
  const progress = Math.round(state?.progress ?? 0);
  const action = status === 'downloaded' ? 'install' : status === 'available' ? 'download' : 'check';
  const buttonText = status === 'downloaded' ? 'Restart & install'
    : status === 'available' ? 'Download update'
    : status === 'checking' ? 'Checking…'
    : status === 'downloading' ? `Downloading ${progress}%`
    : status === 'installing' ? 'Installing…'
    : 'Check for updates';
  const Icon = busy ? LoaderCircle : action === 'install' ? ArrowUpCircle : action === 'download' ? Download : RefreshCw;
  const notice = connectionError || (status === 'error' ? state?.error || 'Could not check for updates.'
    : status === 'up-to-date' ? 'You’re up to date.'
    : status === 'downloaded' ? `Version ${state?.latestVersion ?? ''} is ready to install.`
    : status === 'available' ? `Version ${state?.latestVersion ?? ''} is available.`
    : unsupported ? 'Updates are available in the installed Windows app.'
    : status === 'installing' ? 'Restarting EquipHub…' : null);
  return (
    <footer className="auth-footer">
      <div className="auth-footer-row">
        <span className="auth-footer-version">
          <ShieldCheck size={15} aria-hidden="true" />
          <span>{available ? state?.currentVersion ? `EquipHub v${state.currentVersion}` : 'EquipHub desktop' : 'EquipHub · University of Vavuniya'}</span>
        </span>
        {available && (
          <button type="button" className="auth-update-button"
            onClick={() => void run(action)} disabled={Boolean(busy || unsupported)}
            title={unsupported ? 'Install the Windows release to use automatic updates' : undefined}>
            <Icon size={15} aria-hidden="true" className={busy ? 'auth-spinner' : undefined} />
            {buttonText}
          </button>
        )}
      </div>
      {status === 'downloading' && (
        <div className="auth-update-progress" role="progressbar" aria-label="Update download progress"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <span style={{width: `${progress}%`}} />
        </div>
      )}
      <p role="status" aria-live="polite" className={`auth-footer-status ${status === 'error' || connectionError ? 'auth-footer-error' : ''}`}>{notice}</p>
    </footer>
  );
}

export function AuthLayout({ title, subtitle, children, eyebrow = 'University lab portal', wide = false }: {
  title: string; subtitle: string; children: React.ReactNode; eyebrow?: string; wide?: boolean;
}) {
  return (
    <main className="auth-shell">
      <aside className="auth-brand-panel" aria-label="About EquipHub">
        <img src={labPhoto} alt="" className="auth-brand-photo" fetchPriority="high" />
        <div className="auth-brand-overlay" />
        <div className="auth-brand-content">
          <UniversityBrand />
          <div className="auth-brand-story">
            <h2>Smart equipment.<br />Seamless bookings.</h2>
            <p>Book, manage and track university laboratory equipment in one secure platform.</p>
            <ul className="auth-features">
              {features.map(({ icon: Icon, label }) => (
                <li key={label}><Icon size={21} aria-hidden="true" strokeWidth={1.7} /><span>{label}</span></li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
      <section className="auth-panel" aria-labelledby="auth-title">
        <div className="auth-mobile-brand"><UniversityBrand compact /></div>
        <div className="auth-panel-body">
          <div className={`auth-form-container ${wide ? 'auth-form-container--wide' : ''}`}>
            <div className="auth-intro">
              <p className="auth-eyebrow">{eyebrow}</p>
              <h1 id="auth-title">{title}</h1>
              <p className="auth-subtitle">{subtitle}</p>
            </div>
            {children}
          </div>
        </div>
        <AuthUpdateFooter />
      </section>
    </main>
  );
}
