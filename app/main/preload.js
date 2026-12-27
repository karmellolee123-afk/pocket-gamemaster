/* The only bridge between the page and the computer. Exposes a small, fixed API as window.pg. */
const { contextBridge, ipcRenderer, webFrame } = require('electron');

const listeners = new Set();
ipcRenderer.on('ai:event', (e, ev) => { for (const fn of listeners) { try { fn(ev); } catch (err) { /* ignore */ } } });
const updateListeners = new Set();
ipcRenderer.on('app:update', (e, ev) => { for (const fn of updateListeners) { try { fn(ev); } catch (err) { /* ignore */ } } });

const bridgeMsg = new Set(), bridgeStatus = new Set();
ipcRenderer.on('bridge:msg', (e, m) => { for (const fn of bridgeMsg) { try { fn(m); } catch (err) { /* ignore */ } } });
ipcRenderer.on('bridge:status', (e, s) => { for (const fn of bridgeStatus) { try { fn(s); } catch (err) { /* ignore */ } } });

contextBridge.exposeInMainWorld('pg', {
  bridge: {
    status: () => ipcRenderer.invoke('bridge:status'),
    send: (msg) => ipcRenderer.invoke('bridge:send', msg),
    config: (o) => ipcRenderer.invoke('bridge:config', o),
    publish: () => ipcRenderer.invoke('bridge:publish'),
    installUpdate: (trustNew) => ipcRenderer.invoke('bridge:installUpdate', trustNew),
    rollback: () => ipcRenderer.invoke('bridge:rollback'),
    lastUpdate: () => ipcRenderer.invoke('bridge:lastUpdate'),
    onMsg: (fn) => { bridgeMsg.add(fn); return () => bridgeMsg.delete(fn); },
    onStatus: (fn) => { bridgeStatus.add(fn); return () => bridgeStatus.delete(fn); },
  },
  info: () => ipcRenderer.invoke('app:info'),
  lan: {
    start: () => ipcRenderer.invoke('lan:start'),
    stop: () => ipcRenderer.invoke('lan:stop'),
    push: (state) => ipcRenderer.invoke('lan:push', state),
    info: () => ipcRenderer.invoke('lan:info'),
  },
  zoom: { set: (f) => webFrame.setZoomFactor(Math.min(2, Math.max(0.5, Number(f) || 1))), get: () => webFrame.getZoomFactor() },
  updates: {
    onEvent: (fn) => { updateListeners.add(fn); return () => updateListeners.delete(fn); },
    install: () => ipcRenderer.invoke('app:update:install'),
    check: () => ipcRenderer.invoke('app:update:check'),
  },
  store: {
    list: () => ipcRenderer.invoke('store:list'),
    recovered: () => ipcRenderer.invoke('store:recovered'),
    history: id => ipcRenderer.invoke('store:history',id),
    version: (id,day) => ipcRenderer.invoke('store:version',id,day),
    backup: (id) => ipcRenderer.invoke('store:backup', id),
    save: (id, json) => ipcRenderer.invoke('store:save', id, json),
    remove: (id) => ipcRenderer.invoke('store:remove', id),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (patch) => ipcRenderer.invoke('settings:set', patch),
  },
  files: {
    saveText: (opts) => ipcRenderer.invoke('files:saveText', opts),
    openText: (opts) => ipcRenderer.invoke('files:openText', opts || {}),
    openFolder: (which) => ipcRenderer.invoke('files:openFolder', which),
    openExternal: (url) => ipcRenderer.invoke('files:openExternal', url),
  },
  mascots: {
    list: () => ipcRenderer.invoke('mascots:list'),
    save: (pack) => ipcRenderer.invoke('mascots:save', pack),
    load: (id) => ipcRenderer.invoke('mascots:load', id),
    remove: (id) => ipcRenderer.invoke('mascots:remove', id),
  },
  ai: {
    status: () => ipcRenderer.invoke('ai:status'),
    configure: (patch) => ipcRenderer.invoke('ai:configure', patch),
    download: (modelId) => ipcRenderer.invoke('ai:download', modelId),
    cancelDownload: () => ipcRenderer.invoke('ai:cancelDownload'),
    ask: (req) => ipcRenderer.invoke('ai:ask', req),
    cancel: (id) => ipcRenderer.invoke('ai:cancel', id),
    pickModelFile: () => ipcRenderer.invoke('ai:pickModelFile'),
    onEvent: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  },
});
