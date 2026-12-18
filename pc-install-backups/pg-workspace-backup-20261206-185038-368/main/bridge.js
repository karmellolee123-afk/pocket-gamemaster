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
let status = { listening: false, port: 0, connected: false, user: '', world: '', isGM: false, error: '' };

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
  const close = () => { clients.delete(c); try { sock.destroy(); } catch (e) { /* gone */ } refresh(); };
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
      c.authed = true; c.info = { user: String(msg.user || ''), userId: String(msg.userId || ''), world: String(msg.world || ''), isGM: !!msg.isGM, system: String(msg.system || ''), actor: msg.actor || null, url: String(msg.url || '') };
      c.sock.write(frame(JSON.stringify({ type: 'welcome', app: app.getVersion() })));
      refresh();
      send2win('bridge:msg', { type: 'hello', info: c.info });
    } else { c.sock.write(frame(JSON.stringify({ type: 'denied', reason: 'Wrong link code. Copy it from Pocket Gamemaster (Foundry panel).' }))); setTimeout(() => { try { c.sock.end(); } catch (e) { /* gone */ } }, 200); }
    return;
  }
  if (msg && msg.type === 'update-offer') return onUpdateOffer(msg);
  send2win('bridge:msg', msg);
}
function refresh() {
  const authed = [...clients].filter((c) => c.authed);
  const c = authed[authed.length - 1];
  status = Object.assign({}, status, { connected: !!c, user: c ? c.info.user : '', world: c ? c.info.world : '', isGM: c ? c.info.isGM : false, system: c ? c.info.system : '', url: c ? c.info.url : '' });
  send2win('bridge:status', Object.assign({ token: token() }, status));
}
function start(port) {
  if (server) { try { server.close(); } catch (e) { /* ok */ } server = null; }
  for (const c of clients) { try { c.sock.destroy(); } catch (e) { /* ok */ } } clients.clear();
  server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/plain', 'access-control-allow-origin': '*' }); res.end('Pocket Gamemaster is running. Open Foundry and enter your link code in the module settings.'); });
  server.on('upgrade', (req, sock) => {
    const key = req.headers['sec-websocket-key'];
    if (!key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') { sock.destroy(); return; }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    sock.setNoDelay(true);
    attach(sock);
  });
  server.on('error', (e) => { status = Object.assign({}, status, { listening: false, error: e.code === 'EADDRINUSE' ? 'Port ' + port + ' is in use. Pick another in the Foundry panel.' : String(e.message || e) }); refresh(); });
  server.listen(port, '127.0.0.1', () => { status = Object.assign({}, status, { listening: true, port, error: '' }); refresh(); });
}
function broadcast(msg) { const t = frame(JSON.stringify(msg)); let n = 0; for (const c of clients) if (c.authed) { try { c.sock.write(t); n++; } catch (e) { /* gone */ } } return n; }

/* ---------- app updates through Foundry ---------- */
const keyFile = () => path.join(app.getPath('userData'), 'publisher-key.json');
function publisherKey() {
  try { return JSON.parse(fs.readFileSync(keyFile(), 'utf8')); } catch (e) { /* make one */ }
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const k = { pub: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), priv: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64') };
  fs.writeFileSync(keyFile(), JSON.stringify(k), { mode: 0o600 });
  return k;
}
function walk(dir, base, out) { for (const n of fs.readdirSync(dir)) { const p = path.join(dir, n); const st = fs.statSync(p); if (st.isDirectory()) walk(p, base, out); else out.push([path.relative(base, p).split(path.sep).join('/'), fs.readFileSync(p)]); } return out; }
// a simple archive: JSON manifest + files, base64. Small enough for the renderer and main folders.
async function buildPackage() {
  const root = app.getAppPath();
  const files = walk(path.join(root, 'renderer'), root, []).concat(walk(path.join(root, 'main'), root, [])).filter(([n]) => !/\/_test_|\.map$/.test(n));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const body = Buffer.from(JSON.stringify({ version: pkg.version, files: files.map(([n, b]) => [n, b.toString('base64')]) }));
  const zlib = require('zlib');
  const data = zlib.gzipSync(body, { level: 9 });
  const k = publisherKey();
  const sig = crypto.sign(null, data, crypto.createPrivateKey({ key: Buffer.from(k.priv, 'base64'), format: 'der', type: 'pkcs8' })).toString('base64');
  return { version: pkg.version, data, sig, pub: k.pub };
}
const cmpVer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
let pendingUpdate = null;
async function onUpdateOffer(msg) {
  if (!msg || !msg.version || !msg.url || !msg.sig || !msg.pub) return;
  if (cmpVer(msg.version, app.getVersion()) <= 0) return;
  const trusted = settings().trustedPublisher;
  send2win('bridge:msg', { type: 'update-available', version: msg.version, from: msg.from || '', trusted: trusted === msg.pub, firstKey: !trusted, url: msg.url });
  pendingUpdate = msg;
}
async function installPending(trustNew) {
  const msg = pendingUpdate; if (!msg) return { ok: false, error: 'No update waiting.' };
  const trusted = settings().trustedPublisher;
  if (trusted && trusted !== msg.pub && !trustNew) return { ok: false, error: 'This update was signed by a different publisher than the one you trust.' };
  if (!/^https?:\/\//i.test(msg.url)) return { ok: false, error: 'Bad update address.' };
  const res = await fetch(msg.url); if (!res.ok) return { ok: false, error: 'Download failed (' + res.status + ').' };
  const data = Buffer.from(await res.arrayBuffer());
  const pub = crypto.createPublicKey({ key: Buffer.from(msg.pub, 'base64'), format: 'der', type: 'spki' });
  if (!crypto.verify(null, data, pub, Buffer.from(msg.sig, 'base64'))) return { ok: false, error: 'The signature didn’t match. The update was not installed.' };
  const zlib = require('zlib');
  const pkg = JSON.parse(zlib.gunzipSync(data).toString('utf8'));
  if (pkg.version !== msg.version) return { ok: false, error: 'Version mismatch.' };
  const root = app.getAppPath();
  for (const [name, b64] of pkg.files) {
    if (!/^(renderer|main)\/[\w.\-/ ]+$/.test(name) || name.includes('..')) continue;
    const dest = path.join(root, ...name.split('/'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(b64, 'base64'));
  }
  const pj = path.join(root, 'package.json');
  try { const p = JSON.parse(fs.readFileSync(pj, 'utf8')); p.version = pkg.version; fs.writeFileSync(pj, JSON.stringify(p, null, 2)); } catch (e) { /* version shows after restart anyway */ }
  if (!trusted || trustNew) store.setSettings({ trustedPublisher: msg.pub });
  setTimeout(() => { app.relaunch(); app.exit(0); }, 600);
  return { ok: true };
}

module.exports.setup = (theApp, ipcMain, winGetter, theStore) => {
  app = theApp; getWin = winGetter; store = theStore;
  start(Number(settings().bridgePort) || 47817);
  ipcMain.handle('bridge:status', () => Object.assign({ token: token() }, status));
  ipcMain.handle('bridge:send', (e, msg) => broadcast(msg));
  ipcMain.handle('bridge:config', (e, o) => { if (o && o.port) { store.setSettings({ bridgePort: Number(o.port) }); start(Number(o.port)); } if (o && o.newToken) { store.setSettings({ bridgeToken: String(crypto.randomInt(100000, 999999)) }); for (const c of clients) { try { c.sock.destroy(); } catch (err) { /* ok */ } } clients.clear(); refresh(); } return Object.assign({ token: token() }, status); });
  ipcMain.handle('bridge:publish', async () => {
    try { const p = await buildPackage(); const n = broadcast({ type: 'publish-update', version: p.version, sig: p.sig, pub: p.pub, data: p.data.toString('base64') }); return { ok: n > 0, version: p.version, size: p.data.length, error: n ? '' : 'Foundry isn’t connected.' }; }
    catch (err) { return { ok: false, error: String(err.message || err) }; }
  });
  ipcMain.handle('bridge:installUpdate', (e, trustNew) => installPending(!!trustNew).catch((err) => ({ ok: false, error: String(err.message || err) })));
};
