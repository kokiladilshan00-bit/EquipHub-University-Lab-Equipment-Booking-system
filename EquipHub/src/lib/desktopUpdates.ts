import { useCallback, useEffect, useState } from 'react';

export type UpdateStatus = 'idle' | 'checking' | 'up-to-date' | 'available' | 'downloading' | 'downloaded' | 'installing' | 'error' | 'unsupported';
export interface DesktopUpdateState {
  revision: number;
  currentVersion: string;
  latestVersion: string | null;
  status: UpdateStatus;
  progress: number | null;
  lastCheckedAt: string | null;
  error: string | null;
}
interface UpdateBridge {
  get: () => Promise<DesktopUpdateState>;
  check: () => Promise<DesktopUpdateState>;
  download: () => Promise<DesktopUpdateState>;
  install: () => Promise<DesktopUpdateState>;
  subscribe: (listener: (state: DesktopUpdateState) => void) => () => void;
}
export function getUpdateBridge(): UpdateBridge | null {
  const desktop = (window as Window & { equipHubDesktop?: { mode?: string; updates?: UpdateBridge } }).equipHubDesktop;
  return desktop?.mode === 'supabase' && desktop.updates ? desktop.updates : null;
}
export function hasNewUpdate(state: DesktopUpdateState | null) {
  return state !== null && ['available','downloading','downloaded','installing'].includes(state.status);
}

export function useDesktopUpdates() {
  const bridge = getUpdateBridge();
  const [state, setState] = useState<DesktopUpdateState | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const apply = useCallback((incoming: DesktopUpdateState) => {
    setState(previous => !previous || incoming.revision >= previous.revision ? incoming : previous);
    setConnectionError(null);
  }, []);
  useEffect(() => {
    if (!bridge) return;
    let active = true;
    const receive = (incoming: DesktopUpdateState) => { if (active) apply(incoming); };
    const unsubscribe = bridge.subscribe(receive);
    bridge.get().then(receive).catch(() => {
      if (active) setConnectionError('Could not read the desktop updater. Please try again.');
    });
    return () => { active = false; unsubscribe(); };
  }, [bridge, apply]);
  const run = useCallback(async (action: 'check' | 'download' | 'install') => {
    if (!bridge) return;
    try {
      setConnectionError(null);
      apply(await bridge[action]());
    } catch {
      setConnectionError('Could not contact the desktop updater. Please try again.');
    }
  }, [bridge, apply]);
  return { state, available: Boolean(bridge), connectionError, run };
}
