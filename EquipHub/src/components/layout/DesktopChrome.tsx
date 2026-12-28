import React from 'react';
import { Menu } from 'lucide-react';
import { EquipHubMark } from '../brand/EquipHubMark.tsx';

type ChromeBridge = { enabled: boolean; showMenu: () => Promise<void> };
function getChrome(): ChromeBridge | undefined {
  return (window as Window & { equipHubDesktop?: { chrome?: ChromeBridge } }).equipHubDesktop?.chrome;
}

/** Windows owns the caption buttons; the React strip only supplies a safe drag area and menu. */
export function DesktopChrome({ children }: { children: React.ReactNode }) {
  const chrome = getChrome();
  if (!chrome?.enabled) return <>{children}</>;
  return (
    <div className="desktop-frame">
      <header className="desktop-titlebar no-print" aria-label="EquipHub window title bar">
        <div className="desktop-titlebar-safe">
          <button className="desktop-menu-button" type="button" aria-label="Open application menu"
            aria-haspopup="menu" title="Application menu (Alt)"
            onClick={() => void chrome.showMenu().catch(error => console.error('Application menu unavailable', error))}>
            <Menu size={17} aria-hidden="true" />
          </button>
          <EquipHubMark compact />
          <span className="desktop-titlebar-name">EquipHub</span>
          <span className="desktop-titlebar-divider" aria-hidden="true" />
          <span className="desktop-titlebar-workspace">University Lab Management</span>
        </div>
      </header>
      <div className="desktop-viewport">{children}</div>
    </div>
  );
}
