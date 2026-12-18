/* Link to Foundry VTT. The Pocket Gamemaster module running in your Foundry browser tab connects to this app over
   a local WebSocket (127.0.0.1 only). A link code shown in the app keeps other websites out.
   Also: publishing app updates to your group through Foundry, and installing ones you receive, verified with an
   Ed25519 signature from the publisher's key (the first key you accept is the one trusted after that). */
'use strict';
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
let server = null, clients = new Set(), getWin = () => null, store = null, app = null;
let status = { listening: false, port: 0, connected: false, user: '', world: '', isGM: false, error: '', stage: 'starting', lastAttempt: 0, lastDenied: 0, lastLinked: 0 };
const validPort = p => Number.isInteger(p) && p >= 1024 && p <= 65535;
const HEALTH = 'Pocket Gamemaster is running.';

const send2win = (ch, data) => { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send(ch, data); };
const settings = () => store.getSettings() || {};
const token = () => { let t = settings().bridgeToken; if (!t) { t = String(crypto.randomInt(100000, 999999)); store.setSettings({ bridgeToken: t }); } return t; };

/* ---------- a minimal WebSocket server (text frames, ping/pong, close) ---------- */
function frame(str) {
  const data = Buffer.from(str, 'utf8'); const len = data.length;
  let head;
  if (len < 126) head = Buffer.from([0x81, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([head, data]);
}
function attach(sock) {
  const c = { sock, buf: Buffer.alloc(0), authed: false, info: {}, parts: [] };
  clients.add(c);
  status = { ...status, lastAttempt: Date.now(), stage: 'handshake' }; refresh();
  const authTimer = setTimeout(() => { if (!c.authed) sock.destroy(); }, 10000); authTimer.unref();
  const close = () => { clearTimeout(authTimer); clients.delete(c); try { sock.destroy(); } catch (e) { /* gone */ } refresh(); };
  sock.on('data', (chunk) => {
    c.buf = Buffer.concat([c.buf, chunk]);
    if (c.buf.length > 64 * 1024 * 1024) return close();
    for (;;) {
      if (c.buf.length < 2) return;
      const b0 = c.buf[0], b1 = c.buf[1], fin = !!(b0 & 0x80), op = b0 & 0x0f, masked = !!(b1 & 0x80);
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (c.buf.length < 4) return; len = c.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (c.buf.length < 10) return; len = Number(c.buf.readBigUInt64BE(2)); off = 10; }
      const need = off + (masked ? 4 : 0) + len; if (c.buf.length < need) return;
      let payload = c.buf.subarray(off + (masked ? 4 : 0), need);
      if (masked) { const mask = c.buf.subarray(off, off + 4); payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3]; }
      c.buf = c.buf.subarray(need);
      if (op === 0x8) return close();
      if (op === 0x9) { sock.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload])); continue; }
      if (op === 0x1 || op === 0x0) { c.parts.push(payload); if (fin) { const text = Buffer.concat(c.parts).toString('utf8'); c.parts = []; onMessage(c, text); } }
    }
  });
  sock.on('error', close); sock.on('close', close);
}
function onMessage(c, text) {
  let msg; try { msg = JSON.parse(text); } catch (e) { return; }
  if (!c.authed) {
    if (msg && msg.type === 'hello' && String(msg.token || '') === token()) {
      status = { ...status, lastLinked: Date.now(), stage: 'linked', module: String(msg.module || '') }; c.authed = true; c.info = { module: String(msg.module || ''), user: String(msg.user || ''), userId: String(msg.userId || ''), world: String(msg.world || ''), isGM: !!msg.isGM, system: String(msg.system || ''), actor: msg.actor || null, pgmSceneSession: crypto.randomBytes(16).toString('hex'), url: String(msg.url || '') };
      c.sock.write(frame(JSON.stringify({ type: 'welcome', app: app.getVersion() })));
      refresh();
      send2win('bridge:msg', { type: 'hello', info: c.info });
    } else { status = { ...status, lastDenied: Date.now(), stage: 'denied' }; refresh(); c.sock.write(frame(JSON.stringify({ type: 'denied', reason: 'Wrong link code. Copy it from Pocket Gamemaster (Foundry panel).' }))); setTimeout(() => { try { c.sock.end(); } catch (e) { /* gone */ } }, 200); }
    return;
  }
  const active=[...clients].filter(x=>x.authed).at(-1);if(c!==active)return;
  if(msg?.type==='gm'&&msg.verified!==true)return;
  if(msg?.type==='from-player')return;
  if (msg && msg.type === 'update-offer') return; // old whole-app offers stay blocked
  if (msg && msg.type === 'update-offer2') { onUpdateOffer2(msg).catch(() => {}); return; }
  if (msg && msg.type === 'publish-need') { pubSend(msg).catch((e) => pubFail(e)); return; }
  if (msg && msg.type === 'publish-blob-ok') { pubAck(msg); return; }
  if (msg && ['pgm-scene-roster','pgm-scene-result','pgm-token-result','pgm-token-placed'].includes(msg.type)) {
    const active = [...clients].filter(x => x.authed).at(-1);
    if (c !== active || !c.info.isGM) return;
    msg.session = c.info.pgmSceneSession;
  }
  send2win('bridge:msg', msg);
}
function refresh() {
  const authed = [...clients].filter((c) => c.authed);
  const c = authed[authed.length - 1];
  status = Object.assign({}, status, { connected: !!c, module:c?c.info.module:'', user: c ? c.info.user : '', world: c ? c.info.world : '', isGM: c ? c.info.isGM : false, system: c ? c.info.system : '', pgmSceneSession: c && c.info.isGM ? c.info.pgmSceneSession : '', url: c ? c.info.url : '' });
  send2win('bridge:status', Object.assign({ token: token() }, status));
}
function start(port) {
  if (!validPort(port)) return;
  if (server) { try { server.close(); } catch (e) { /* ok */ } server = null; }
  status = { ...status, listening: false, port, error: '', stage: 'starting', lastAttempt: 0, lastDenied: 0, lastLinked: 0 };
  for (const c of clients) { try { c.sock.destroy(); } catch (e) { /* ok */ } } clients.clear();
  server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'x-pgm-health': '1' }); res.end(HEALTH + ' Open Foundry and enter your link code in the module settings. This page confirms the local listener, not browser permission to connect from Foundry.'); });
  const current = server;
  server.on('upgrade', (req, sock) => {
    const key = req.headers['sec-websocket-key'];
    if (!key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') { sock.destroy(); return; }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    sock.setNoDelay(true);
    attach(sock);
  });
  server.on('error', (e) => { if (server !== current) return; status = Object.assign({}, status, { listening: false, stage: 'error', error: e.code === 'EADDRINUSE' ? 'Port ' + port + ' is in use. Pick another in the Foundry panel.' : String(e.message || e) }); refresh(); });
  server.listen(port, '127.0.0.1', () => { if (server !== current) return; status = Object.assign({}, status, { listening: true, port, error: '', stage: 'waiting' }); refresh(); });
}
async function diagnose() {
  const port = status.port;
  if (!validPort(port) || !status.listening) return { ok: false, detail: status.error || 'Local listener is not running.' };
  return new Promise(resolve => {
    const req = http.get({ hostname: '127.0.0.1', port, path: '/', timeout: 2500, agent: false }, res => {
      let body = ''; res.setEncoding('utf8'); res.on('data', c => { if (body.length < 2048) body += c; });
      res.on('end', () => { const ok = res.statusCode === 200 && res.headers['x-pgm-health'] === '1' && body.startsWith(HEALTH); resolve({ ok, detail: ok ? 'Pocket Gamemaster answered the local HTTP check.' : 'The port responded, but not with Pocket Gamemaster’s health response.' }); });
      res.on('error', e => resolve({ ok: false, detail: String(e.message || e) }));
    });
    req.on('timeout', () => req.destroy(new Error('Local check timed out.')));
    req.on('error', e => resolve({ ok: false, detail: String(e.message || e) }));
  });
}
function broadcast(msg) {
  if(msg?.type==='publish-update')return 0;
  if(msg&&['gm','pgm-policy-set','pgm-clear-snapshots','combat-cmd'].includes(msg.type)){const c=[...clients].filter(x=>x.authed).at(-1);if(!c?.info.isGM)return 0;try{c.sock.write(frame(JSON.stringify(msg)));return 1;}catch(e){return 0;}}
  if (msg && ['pgm-scene-request','pgm-scene-hp','pgm-target-hp','pgm-scene-combat','pgm-scene-roll','pgm-token-prepare','pgm-token-center','pgm-token-resize'].includes(msg.type)) {
    const c = [...clients].filter(x => x.authed).at(-1);
    if (!c || !c.info.isGM || msg.session !== c.info.pgmSceneSession) return 0;
    try { c.sock.write(frame(JSON.stringify(msg))); return 1; } catch (e) { return 0; }
  }
  const c=[...clients].filter(x=>x.authed).at(-1);if(!c)return 0;try{c.sock.write(frame(JSON.stringify(msg)));return 1;}catch(e){return 0;} }

/* ---------- app updates through Foundry ----------
   Only files that changed travel. The publisher's app signs a list of every program file with its SHA-256;
   the Foundry module keeps one copy of each file by its hash, so it uploads only files it doesn't have yet.
   Receivers fetch the signed list, compare it with their own files, and download only what differs.
   Signed with the publisher's Ed25519 key: the first key accepted is the only one trusted after that. */
const zlib = require('zlib');
const keyFile = () => path.join(app.getPath('userData'), 'publisher-key.json');
function publisherKey() {
  try { return JSON.parse(fs.readFileSync(keyFile(), 'utf8')); } catch (e) { /* make one */ }
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const k = { pub: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), priv: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64') };
  fs.writeFileSync(keyFile(), JSON.stringify(k), { mode: 0o600 });
  return k;
}
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const SAFE = /^(renderer|main)\/[\w.\-/ ()+]+$/;
function walkNames(dir, base, out) { for (const n of fs.readdirSync(dir)) { const p = path.join(dir, n); const st = fs.statSync(p); if (st.isDirectory()) walkNames(p, base, out); else out.push(path.relative(base, p).split(path.sep).join('/')); } return out; }
const appFile = (root, n) => path.join(root, ...n.split('/'));
function buildManifest() {
  const root = app.getAppPath();
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const names = ['renderer', 'main'].flatMap((d) => walkNames(path.join(root, d), root, [])).filter((n) => SAFE.test(n) && !/\/_test_|\.map$/.test(n));
  const files = names.map((n) => { const b = fs.readFileSync(appFile(root, n)); return [n, sha256(b), b.length]; });
  const manifest = JSON.stringify({ format: 2, version: pkg.version, at: Date.now(), files });
  const k = publisherKey();
  const sig = crypto.sign(null, Buffer.from(manifest), crypto.createPrivateKey({ key: Buffer.from(k.priv, 'base64'), format: 'der', type: 'pkcs8' })).toString('base64');
  return { version: pkg.version, manifest, sig, pub: k.pub, files };
}
const cmpVer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };

// publishing: start → the module answers with the hashes it lacks → send those one at a time → done
let pub = null;
function pubFail(e) { const err = String((e && e.message) || e); pub = null; send2win('bridge:msg', { type: 'publish-result', ok: false, error: err }); }
async function pubSend(msg) {
  if (!pub || msg.version !== pub.version) return;
  const need = new Set((msg.need || []).filter((h) => /^[0-9a-f]{64}$/.test(h)));
  const byHash = new Map(); for (const f of pub.files) if (need.has(f[1]) && !byHash.has(f[1])) byHash.set(f[1], f);
  pub.queue = [...byHash.values()]; pub.total = pub.queue.length; pub.done = 0; pub.bytes = pub.queue.reduce((t, f) => t + f[2], 0);
  pubNext();
}
function pubNext() {
  if (!pub) return;
  send2win('bridge:msg', { type: 'publish-progress', done: pub.done, total: pub.total });
  const f = pub.queue.shift();
  if (!f) { broadcast({ type: 'publish-done', version: pub.version, manifest: pub.manifest, sig: pub.sig, pub: pub.pub, changed: pub.total, bytes: pub.bytes }); pub = null; return; }
  const data = zlib.gzipSync(fs.readFileSync(appFile(app.getAppPath(), f[0])), { level: 9 }).toString('base64');
  pub.waiting = f[1];
  if (!broadcast({ type: 'publish-blob', sha: f[1], data })) pubFail('Foundry disconnected while publishing.');
}
function pubAck(msg) {
  if (!pub || msg.sha !== pub.waiting) return;
  if (!msg.ok) return pubFail(msg.error || 'Foundry refused a file upload.');
  pub.done++; pubNext();
}
async function publish() {
  if (pub) return { ok: false, error: 'Already publishing.' };
  const m = buildManifest();
  pub = Object.assign({}, m);
  const hashes = [...new Set(m.files.map((f) => f[1]))];
  if (!broadcast({ type: 'publish-start', version: m.version, hashes })) { pub = null; return { ok: false, error: 'Foundry isn’t connected.' }; }
  return { ok: true, version: m.version, files: m.files.length };
}

// receiving
let pending = null;
const upDir = () => path.join(app.getPath('userData'), 'app-updates');
async function fetchManifest(msg) {
  const res = await fetch(msg.manifestUrl); if (!res.ok) throw Error('Couldn’t download the update list (' + res.status + ').');
  const text = await res.text();
  const pubKey = crypto.createPublicKey({ key: Buffer.from(msg.pub, 'base64'), format: 'der', type: 'spki' });
  if (!crypto.verify(null, Buffer.from(text), pubKey, Buffer.from(msg.sig, 'base64'))) throw Error('The signature didn’t match. Nothing was installed.');
  const m = JSON.parse(text);
  if (m.format !== 2 || m.version !== msg.version || !Array.isArray(m.files)) throw Error('The update list is damaged.');
  return m;
}
function changedFiles(m) {
  const root = app.getAppPath(), out = [];
  for (const [n, h, size] of m.files) {
    if (!SAFE.test(n) || n.includes('..') || !/^[0-9a-f]{64}$/.test(h)) continue;
    let same = false; try { same = sha256(fs.readFileSync(appFile(root, n))) === h; } catch (e) { /* new file */ }
    if (!same) out.push([n, h, size]);
  }
  return out;
}
async function onUpdateOffer2(msg) {
  if (!msg || !msg.version || !msg.manifestUrl || !msg.filesUrl || !msg.sig || !msg.pub) return;
  if (cmpVer(msg.version, app.getVersion()) <= 0) return;
  if (pending && pending.msg.version === msg.version) return;
  const m = await fetchManifest(msg), ch = changedFiles(m);
  if (!ch.length) return;
  const trusted = settings().trustedPublisher;
  pending = { msg, m, ch };
  send2win('bridge:msg', { type: 'update-available', version: msg.version, from: msg.from || '', trusted: trusted === msg.pub, firstKey: !trusted, changed: ch.length, bytes: ch.reduce((t, f) => t + (f[2] || 0), 0) });
}
async function installPending(trustNew) {
  const p = pending; if (!p) return { ok: false, error: 'No update waiting.' };
  const trusted = settings().trustedPublisher;
  if (trusted && trusted !== p.msg.pub && !trustNew) return { ok: false, error: 'This update was signed by a different publisher than the one you trust.' };
  const root = app.getAppPath(), from = app.getVersion(), to = p.m.version;
  const stage = path.join(upDir(), 'staging-' + to); fs.rmSync(stage, { recursive: true, force: true });
  // download everything first and check every hash; the app is only touched once all of it is good
  let i = 0;
  for (const [n, h] of p.ch) {
    const res = await fetch(new URL(h + '.json', p.msg.filesUrl).href); if (!res.ok) throw Error('Download failed for ' + n + ' (' + res.status + ').');
    const body = await res.json(); const buf = zlib.gunzipSync(Buffer.from(String(body.d || ''), 'base64'));
    if (sha256(buf) !== h) throw Error('A downloaded file didn’t match its checksum (' + n + '). Nothing was installed.');
    const dest = appFile(stage, n); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, buf);
    send2win('bridge:msg', { type: 'update-progress', done: ++i, total: p.ch.length });
  }
  // keep the old copies so the update can be undone
  const backup = path.join(upDir(), 'backup-' + from), record = { from, to, at: Date.now(), replaced: [], added: [] };
  fs.rmSync(backup, { recursive: true, force: true });
  for (const [n] of p.ch) {
    const cur = appFile(root, n);
    if (fs.existsSync(cur)) { const b = appFile(backup, n); fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(cur, b); record.replaced.push(n); } else record.added.push(n);
  }
  fs.mkdirSync(backup, { recursive: true }); fs.writeFileSync(path.join(backup, 'update.json'), JSON.stringify(record));
  for (const [n] of p.ch) { const dest = appFile(root, n); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(appFile(stage, n), dest); }
  setVersion(root, to);
  fs.writeFileSync(path.join(upDir(), 'last.json'), JSON.stringify({ backup, from, to }));
  fs.rmSync(stage, { recursive: true, force: true });
  if (!trusted || trustNew) store.setSettings({ trustedPublisher: p.msg.pub });
  setTimeout(() => { app.relaunch(); app.exit(0); }, 600);
  return { ok: true };
}
function setVersion(root, v) { const pj = path.join(root, 'package.json'); try { const x = JSON.parse(fs.readFileSync(pj, 'utf8')); x.version = v; fs.writeFileSync(pj, JSON.stringify(x, null, 2)); } catch (e) { /* shows after a reinstall */ } }
function lastUpdate() { try { return JSON.parse(fs.readFileSync(path.join(upDir(), 'last.json'), 'utf8')); } catch (e) { return null; } }
function rollback() {
  const last = lastUpdate(); if (!last) return { ok: false, error: 'There’s no update to undo.' };
  const root = app.getAppPath(), rec = JSON.parse(fs.readFileSync(path.join(last.backup, 'update.json'), 'utf8'));
  for (const n of rec.replaced) if (SAFE.test(n)) fs.copyFileSync(appFile(last.backup, n), appFile(root, n));
  for (const n of rec.added) if (SAFE.test(n)) fs.rmSync(appFile(root, n), { force: true });
  setVersion(root, rec.from);
  fs.rmSync(path.join(upDir(), 'last.json'), { force: true });
  setTimeout(() => { app.relaunch(); app.exit(0); }, 600);
  return { ok: true, version: rec.from };
}

module.exports.setup = (theApp, ipcMain, winGetter, theStore) => {
  app = theApp; getWin = winGetter; store = theStore;
  start(validPort(Number(settings().bridgePort)) ? Number(settings().bridgePort) : 47817);
  ipcMain.handle('bridge:status', () => Object.assign({ token: token() }, status));
  ipcMain.handle('bridge:send', (e, msg) => broadcast(msg));
  ipcMain.handle('bridge:config', async (e, o = {}) => {
    const snapshot = () => Object.assign({ token: token() }, status);
    if (o.port !== undefined) {
      const p = Number(o.port);
      if (!validPort(p)) return { ...snapshot(), configError: 'Enter a whole-number port from 1024 to 65535.' };
      store.setSettings({ bridgePort: p }); if (p !== status.port || !status.listening) start(p);
    }
    if (o.restart) start(validPort(status.port) ? status.port : 47817);
    if (o.newToken) { store.setSettings({ bridgeToken: String(crypto.randomInt(100000, 999999)) }); for (const c of clients) { try { c.sock.destroy(); } catch (err) { /* ok */ } } clients.clear(); status = { ...status, stage: status.listening ? 'waiting' : 'error', lastAttempt: 0, lastDenied: 0, lastLinked: 0 }; refresh(); }
    if (o.copyCode || o.openTest) {
      try { const { clipboard, shell } = require('electron'); if (o.copyCode) clipboard.writeText(token()); if (o.openTest) { if (!status.listening) throw Error('Start the local listener first.'); await shell.openExternal('http://127.0.0.1:' + status.port + '/'); } }
      catch (err) { return { ...snapshot(), configError: String(err.message || err) }; }
    }
    if (o.diagnose) { const probe = await diagnose(); return { ...snapshot(), probe }; }
    return snapshot();
  });
  ipcMain.handle('bridge:publish', async () => { try { return await publish(); } catch (err) { pub = null; return { ok: false, error: String(err.message || err) }; } });
  ipcMain.handle('bridge:installUpdate', (e, trustNew) => installPending(!!trustNew).catch((err) => ({ ok: false, error: String(err.message || err) })));
  ipcMain.handle('bridge:rollback', () => { try { return rollback(); } catch (err) { return { ok: false, error: String(err.message || err) }; } });
  ipcMain.handle('bridge:lastUpdate', () => lastUpdate());
};
