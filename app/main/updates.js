/* Automatic updates from the project's public GitHub Releases (installer builds only).
   Quietly checks at start and every few hours, downloads in the background, and lets the player restart when it suits them. */
const path = require('path');
const fs = require('fs');

let win = null, ready = null;
const send = (ev) => { if (win && !win.isDestroyed()) win.webContents.send('app:update', ev); };

function setup(app, ipcMain, getWin) {
  ipcMain.handle('app:update:install', () => { if (ready) ready.quitAndInstall(false, true); return !!ready; });
  ipcMain.handle('app:update:check', () => check());
  if (!app.isPackaged) return;
  // only installer builds carry update settings; the zip test build and unconfigured builds skip this
  const file = path.join(process.resourcesPath, 'app-update.yml');
  if (!fs.existsSync(file) || /YOUR-GITHUB-NAME/.test(fs.readFileSync(file, 'utf8'))) return;
  let autoUpdater;
  try { ({ autoUpdater } = require('electron-updater')); } catch (e) { return; }
  autoUpdater.autoDownload = true;
  autoUpdater.allowPrerelease = false; // only stable desktop releases, never Foundry module releases
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-available', (i) => { win = getWin(); send({ state: 'downloading', version: i && i.version }); });
  autoUpdater.on('update-downloaded', (i) => { win = getWin(); ready = autoUpdater; send({ state: 'ready', version: i && i.version }); });
  autoUpdater.on('error', (err) => { console.warn('[updates] check failed, will try again later:', (err && err.message) || err); });
  check = () => autoUpdater.checkForUpdates().then(() => true).catch(() => false);
  setTimeout(check, 8000);
  setInterval(check, 4 * 60 * 60 * 1000);
}
let check = async () => false;

module.exports = { setup };
