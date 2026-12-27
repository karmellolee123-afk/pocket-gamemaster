/* Link to Foundry VTT. The Pocket Gamemaster module running in your Foundry browser tab connects to this app over
   a local WebSocket (127.0.0.1 only). A link code shown in the app keeps other websites out.
   Remote program updates are disabled; use verified local release packages. */
'use strict';
const http = require('http');
const crypto = require('crypto');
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
  if (msg?.type === 'from-player') {
    if (!c.info.isGM || !msg.fromUserId || !['casino-move','party-request'].includes(msg.payload?.kind)) return;
    msg.session34 = c.info.pgmSceneSession;
  }
  if(msg?.type==='pgm-condition-request32'&&!c.info.isGM)return;
  if (msg && ['update-offer','update-offer2','publish-need','publish-blob-ok'].includes(msg.type)) return;
  if (msg && ['pgm-scene-roster','pgm-scene-result','pgm-token-result','pgm-token-placed'].includes(msg.type)) {
    const active = [...clients].filter(x => x.authed).at(-1);
    if (c !== active || !c.info.isGM) return;
    msg.session = c.info.pgmSceneSession;
  }
  if(msg&&['actor-hp','statuses','incoming','combat','gm','pgm-condition-ack32','pgm-calendar32'].includes(msg.type))msg.session34=c.info.pgmSceneSession;
  send2win('bridge:msg', msg);
}
function refresh() {
  const authed = [...clients].filter((c) => c.authed);
  const c = authed[authed.length - 1];
  status = Object.assign({}, status, { connected: !!c, module:c?c.info.module:'', user: c ? c.info.user : '', world: c ? c.info.world : '', isGM: c ? c.info.isGM : false, system: c ? c.info.system : '', pgmSceneSession: c && c.info.isGM ? c.info.pgmSceneSession : '', url: c ? c.info.url : '', userId34:c?c.info.userId:'', actor34:c?.info?.actor?.id?{id:String(c.info.actor.id),name:String(c.info.actor.name||'')}:null, session34:c?c.info.pgmSceneSession:'', module:c?c.info.module:'' });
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
  if(msg&&['gm','pgm-policy-set','pgm-clear-snapshots','combat-cmd','pgm-calendar32'].includes(msg.type)){const c=[...clients].filter(x=>x.authed).at(-1);if(!c?.info.isGM)return 0;try{c.sock.write(frame(JSON.stringify(msg)));return 1;}catch(e){return 0;}}
  if (msg && ['pgm-scene-request','pgm-scene-hp','pgm-target-hp','pgm-scene-combat','pgm-scene-roll','pgm-token-prepare','pgm-token-center','pgm-token-resize'].includes(msg.type)) {
    const c = [...clients].filter(x => x.authed).at(-1);
    if (!c || !c.info.isGM || msg.session !== c.info.pgmSceneSession) return 0;
    try { c.sock.write(frame(JSON.stringify(msg))); return 1; } catch (e) { return 0; }
  }
  const c=[...clients].filter(x=>x.authed).at(-1);if(!c)return 0;if(['hp','conditions','sheet','pgm-condition-request32'].includes(msg.type)||(!c.info.isGM&&msg.type==='roll')){if(msg.session34!==c.info.pgmSceneSession||String(msg.actor34||'')!==String(c.info.actor?.id||'')||!c.info.actor?.id)return 0;}try{c.sock.write(frame(JSON.stringify(msg)));return 1;}catch(e){return 0;} }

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
  const manualOnly=()=>({ok:false,error:'Remote application updates are disabled. Use a locally verified release package.'});
  ipcMain.handle('bridge:publish',manualOnly);
  ipcMain.handle('bridge:installUpdate',manualOnly);
  ipcMain.handle('bridge:rollback',manualOnly);
  ipcMain.handle('bridge:lastUpdate',()=>null);
};
