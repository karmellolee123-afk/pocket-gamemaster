/* Automatic updates from the project's public GitHub Releases (installer builds only).
   Checks at start and every few hours, downloads in the background, shows progress, and installs
   when the player restarts or closes the app. Everything it does is written to updates.log. */
const path = require('path');
const fs = require('fs');

let win = null, ready = null, logFile = null, lastPct = -1;
const send = (ev) => { if (win && !win.isDestroyed()) win.webContents.send('app:update', ev); };
const log = (msg) => {
  try { if (logFile) fs.appendFileSync(logFile, new Date().toISOString() + '  ' + msg + '\n'); } catch (e) { /* ignore */ }
};

function setup(app, ipcMain, getWin) {
  const backup=()=>{
    try {
      const count=require('./store').snapshotBeforeUpdate(app.getVersion());
      log('Saved '+count+' character copies before update');
    } catch(error){
      log('Character snapshot failed: '+error.message);
      send({state:'error',message:'Pre-update backup failed. Export your characters before closing.'});
    }
  };
  app.on('will-quit',()=>{if(ready)backup();});
  try { logFile = path.join(app.getPath('userData'), 'updates.log'); } catch (e) { logFile = null; }
  ipcMain.handle('app:update:install', () => { if (ready) { log('installing now (Restart now)'); ready.quitAndInstall(false, true); } return !!ready; });
  ipcMain.handle('app:update:check', () => check(true));
  if (!app.isPackaged) return;
  // only installer builds carry update settings; the zip test build and unconfigured builds skip this
  const file = path.join(process.resourcesPath, 'app-update.yml');
  if (!fs.existsSync(file) || /YOUR-GITHUB-NAME/.test(fs.readFileSync(file, 'utf8'))) { log('no app-update.yml: this copy was not installed from the Setup .exe, so it cannot update itself'); return; }
  let autoUpdater;
  try { ({ autoUpdater } = require('electron-updater')); } catch (e) { log('electron-updater missing: ' + e.message); return; }
  autoUpdater.logger = { info: (m) => log('info  ' + m), warn: (m) => log('warn  ' + m), error: (m) => log('error ' + m), debug: () => {} };
  autoUpdater.autoDownload = true;
  autoUpdater.allowPrerelease = false; // only stable desktop releases, never Foundry module releases
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => log('checking (this is v' + app.getVersion() + ')'));
  autoUpdater.on('update-not-available', (i) => { log('up to date'); win = getWin(); send({ state: 'none', version: app.getVersion() }); });
  autoUpdater.on('update-available', (i) => { log('found v' + (i && i.version) + ', downloading'); lastPct = -1; win = getWin(); send({ state: 'downloading', version: i && i.version, percent: 0 }); });
  autoUpdater.on('download-progress', (p) => {
    const pct = Math.floor((p && p.percent) || 0);
    if (pct >= lastPct + 10 || pct === 100) { lastPct = pct; log('downloaded ' + pct + '%'); win = getWin(); send({ state: 'progress', percent: pct }); }
  });
  autoUpdater.on('update-downloaded', (i) => { log('downloaded v' + (i && i.version) + ', ready to install'); win = getWin(); ready = autoUpdater; backup(); send({ state: 'ready', version: i && i.version }); });
  autoUpdater.on('error', (err) => { const m = (err && err.message) || String(err); log('error ' + m); win = getWin(); send({ state: 'error', message: m.split('\n')[0].slice(0, 200) }); });
  check = (manual) => { if (manual) log('manual check'); return autoUpdater.checkForUpdates().then(() => true).catch(() => false); };
  setTimeout(check, 8000);
  setInterval(check, 4 * 60 * 60 * 1000);
}
let check = async () => false;

module.exports = { setup };
