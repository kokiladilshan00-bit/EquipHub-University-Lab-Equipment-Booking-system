'use strict';

// The updater owns the feed, download verification and install path. The
// renderer receives only serializable status data and fixed update actions.
const UPDATE_INTERVAL_MS = 10 * 60 * 1000;
function createUpdateController({ updater, currentVersion, packaged, onState = () => {}, logger = console }) {
  let state = {
    revision: 0, currentVersion, status: packaged ? 'idle' : 'unsupported',
    latestVersion: null, progress: null, lastCheckedAt: null, error: null,
  };
  let checking = null;
  let downloading = null;
  const snapshot = () => ({ ...state });
  const publish = patch => {
    state = { ...state, ...patch, revision: state.revision + 1 };
    onState(snapshot());
    return snapshot();
  };
  const reportError = (error, message) => {
    logger.error('EquipHub updater:', error?.message || String(error));
    if (state.status === 'installing') return publish({status:'downloaded',error:'Installation did not complete. Please try again.'});
    if (state.status === 'downloaded') return snapshot();
    return publish({ status: 'error', error: message, progress: null });
  };
  function download() {
    if (downloading) return downloading;
    if (!packaged || state.status !== 'available') return Promise.resolve(snapshot());
    publish({ status: 'downloading', progress: 0, error: null });
    const task = Promise.resolve().then(() => updater.downloadUpdate()).then(() => {
      // Only the verified update-downloaded event may unlock installation.
      if (state.status === 'downloading') reportError(new Error('Download did not emit completion'), 'The update could not be verified. Check for updates and try again.');
      return snapshot();
    }).catch(error => reportError(error, 'Update download failed. Check your connection and try again.'))
      .finally(() => { downloading = null; });
    downloading = task;
    return task;
  }
  function check() {
    if (checking) return checking;
    if (!packaged || ['available', 'downloading', 'downloaded', 'installing'].includes(state.status)) return Promise.resolve(snapshot());
    publish({ status: 'checking', progress: null, error: null });
    checking = Promise.resolve().then(() => updater.checkForUpdates()).then(result => {
      if (result?.isUpdateAvailable && state.status === 'checking') {
        publish({ status: 'available', latestVersion: result.updateInfo?.version || null });
      } else if (state.status === 'checking' && result?.isUpdateAvailable === false) publish({ status: 'up-to-date', latestVersion: currentVersion });
      else if (state.status === 'checking') reportError(new Error('No update result'), 'Could not confirm the latest version. Please try again.');
      if (state.status !== 'error') publish({ lastCheckedAt: new Date().toISOString() });
      if (state.status === 'available') void download();
      return snapshot();
    }).catch(error => reportError(error, 'Could not check for updates. Check your connection and try again.'))
      .finally(() => { checking = null; });
    return checking;
  }
  function install() {
    if (!packaged || state.status !== 'downloaded') return snapshot();
    publish({ status: 'installing', error: null });
    try { updater.quitAndInstall(false, true); }
    catch (error) {
      logger.error('EquipHub installation:', error?.message || String(error));
      publish({ status: 'downloaded', error: 'Could not start installation. Please try again.' });
    }
    return snapshot();
  }
  if (packaged) {
    // We initiate the automatic download ourselves to keep the UI state,
    // manual actions and polling in sync and to avoid overlapping downloads.
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = true;
    updater.allowDowngrade = false;
    updater.allowPrerelease = false;
    updater.on('update-available', info => {
      if (state.status === 'checking') publish({ status: 'available', latestVersion: info.version, error: null });
    });
    updater.on('update-not-available', () => {
      if (state.status === 'checking') publish({ status: 'up-to-date', latestVersion: currentVersion, error: null });
    });
    updater.on('download-progress', info => {
      if (state.status === 'downloading' && Number.isFinite(info.percent)) {
        publish({ progress: Math.max(0, Math.min(100, info.percent)) });
      }
    });
    updater.on('update-downloaded', info => {
      if (state.status === 'downloading') publish({ status: 'downloaded', latestVersion: info.version, progress: 100, error: null });
    });
    updater.on('error', error => reportError(error, 'Update unavailable. Check your connection and try again.'));
  }
  return { snapshot, check, download, install };
}
module.exports = { createUpdateController, UPDATE_INTERVAL_MS };
