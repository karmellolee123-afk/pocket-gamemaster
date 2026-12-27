/* Pocket Gamemaster — Electron main process.
   Owns the window, the character files on disk, app settings and the local AI (see ai.js). */
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const store = require('./store');
const ai = require('./ai');
const updates = require('./updates');
const mascots = require('./mascots');

app.setName('Pocket Gamemaster');
if (process.platform === 'win32') app.setAppUserModelId('com.pocketgamemaster.app');
if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null;
const isDev = !app.isPackaged;

function createWindow() {
  const s = store.getSettings();
  const b = s.window || {};
  win = new BrowserWindow({
    width: b.width || 1440, height: b.height || 900, x: b.x, y: b.y,
    minWidth: 1024, minHeight: 680,
    backgroundColor: '#0d0b09', show: false, autoHideMenuBar: true,
    title: 'Pocket Gamemaster',
    icon: path.join(__dirname, '..', 'renderer', 'img', 'app-icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  if (b.maximized) win.maximize();
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  if (process.env.PG_SMOKE) {
    // automated check used during development: run a script in the page, write the result, quit
    win.webContents.on('console-message', (e) => { if (e.level === 'warning' || e.level === 'error') console.log('[renderer]', e.message); });
    win.webContents.once('did-finish-load', async () => {
      try {
        const r = await win.webContents.executeJavaScript(require('fs').readFileSync(process.env.PG_SMOKE, 'utf8'));
        require('fs').writeFileSync(process.env.PG_SMOKE + '.out.json', JSON.stringify(r, null, 1));
      } catch (err) { require('fs').writeFileSync(process.env.PG_SMOKE + '.out.json', JSON.stringify({ error: String(err) })); }
      setTimeout(() => app.quit(), 300);
    });
  }
  // links to the web open in the person's browser, never inside the app
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  const remember = () => {
    if (!win || win.isDestroyed()) return;
    const max = win.isMaximized(); const r = win.getNormalBounds();
    store.setSettings({ window: { x: r.x, y: r.y, width: r.width, height: r.height, maximized: max } });
  };
  // before the window closes (including a restart to install an update), let the page finish saving characters
  let saved = false, askedAt = 0;
  win.on('close', (e) => {
    remember();
    if (saved) return;
    e.preventDefault();
    const w = win;
    const done = () => { saved = true; askedAt = 0; if (w && !w.isDestroyed()) w.close(); };
    if (w.webContents.isCrashed()) return done();
    // already asking: a second click on X after 10 seconds closes even if the page is frozen
    if (askedAt) { if (Date.now() - askedAt > 10000) done(); return; }
    askedAt = Date.now();
    // Only a clear true from the page (all saved, or the player chose "Close anyway") closes. Anything else keeps
    // the window open, so an error can never throw away unsaved work; a frozen page still closes on a second X
    // after 10 seconds (above), and a crashed one closes straight away.
    w.webContents.executeJavaScript('(window.App && window.App.confirmClose) ? window.App.confirmClose() : true')
      .then((ok) => { if (ok === true) done(); else askedAt = 0; })
      .catch((err) => { console.warn('close check failed:', err && err.message); askedAt = Date.now() - 10001; });
  });
  win.on('closed', () => { win = null; });
  ai.attach(win);
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  Menu.setApplicationMenu(isDev ? Menu.buildFromTemplate([{ role: 'viewMenu' }, { role: 'editMenu' }]) : null);
  store.init(app);
  ai.init(app, store);
  mascots.init(app);
  createWindow();
  ai.autoDownload();
  updates.setup(app, ipcMain, () => win);
  try { require('./bridge').setup(app, ipcMain, () => win, store); } catch (e) { console.error('Foundry link failed to start', e); }
  try { require('./lanshare').setup(app, ipcMain, () => win); } catch (e) { console.error('Wi-Fi share failed to start', e); }
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { ai.shutdown(); app.quit(); });
app.on('before-quit', () => ai.shutdown());

/* ---------- IPC: characters & settings ---------- */
ipcMain.handle('app:info', () => ({ version: app.getVersion(), dataDir: store.dataDir(), platform: process.platform, dev: isDev }));
ipcMain.handle('store:list', () => store.listCharacters());
ipcMain.handle('store:recovered', () => store.takeRecoveries());
ipcMain.handle('store:history', (e,id) => store.history(id));
ipcMain.handle('store:version', (e,id,day) => store.readVersion(id,day));
ipcMain.handle('store:backup', (e, id) => store.readBackup(id));
ipcMain.handle('store:save', (e, id, json) => store.saveCharacter(id, json));
ipcMain.handle('store:remove', (e, id) => store.removeCharacter(id));
ipcMain.handle('settings:get', () => store.getSettings());
ipcMain.handle('settings:set', (e, patch) => store.setSettings(patch));
ipcMain.handle('files:openFolder', (e, which) => shell.openPath(which === 'models' ? ai.modelsDir() : which === 'foundry' ? path.join(app.getAppPath(), 'foundry-module') : store.dataDir()));

ipcMain.handle('files:saveText', async (e, { name, text, kind }) => {
  const filters = kind === 'json' ? [{ name: 'Character file', extensions: ['json'] }] : [{ name: 'All files', extensions: ['*'] }];
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), String(name || 'export.json').replace(/[\\/:*?"<>|]+/g, '-')), filters });
  if (r.canceled || !r.filePath) return { ok: false };
  fs.writeFileSync(r.filePath, String(text), 'utf8');
  return { ok: true, path: r.filePath };
});
ipcMain.handle('files:openText', async (e, { kind }) => {
  const filters = kind === 'json' ? [{ name: 'Character file', extensions: ['json'] }] : [{ name: 'All files', extensions: ['*'] }];
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = r.filePaths[0];
  const st = fs.statSync(p);
  if (st.size > 50 * 1024 * 1024) throw new Error('That file is too big.');
  return { name: path.basename(p), text: fs.readFileSync(p, 'utf8') };
});

/* ---------- IPC: local AI ---------- */
ipcMain.handle('ai:status', () => ai.status());
ipcMain.handle('ai:configure', (e, patch) => ai.configure(patch));
ipcMain.handle('ai:download', (e, modelId) => ai.download(modelId));
ipcMain.handle('ai:cancelDownload', () => ai.cancelDownload());
ipcMain.handle('ai:ask', (e, req) => ai.ask(req));
ipcMain.handle('ai:cancel', (e, id) => ai.cancel(id));
ipcMain.handle('files:openExternal', (e, url) => { if (/^https:\/\/[a-z0-9.-]+(\/[^\s]*)?$/i.test(String(url || ''))) shell.openExternal(url); });
ipcMain.handle('mascots:list', () => mascots.list());
ipcMain.handle('mascots:save', (e, pack) => mascots.save(pack));
ipcMain.handle('mascots:load', (e, id) => mascots.load(id));
ipcMain.handle('mascots:remove', (e, id) => mascots.remove(id));
ipcMain.handle('ai:pickModelFile', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'GGUF model', extensions: ['gguf'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  return ai.configure({ customPath: r.filePaths[0], model: 'custom' });
});
