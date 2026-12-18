/* Share the turn order on your own Wi-Fi, read-only, so players can follow it on their phones or laptops.
   Off until you turn it on; stops when you turn it off or close the app. Players open a link (or scan its QR code)
   that carries a random secret; without it the server answers nothing. It only ever sends what the turn order
   shows (names, initiative, whose turn): never character sheets, files or anything from the app itself, and it
   accepts no input from the network. */
const http = require('http');
const os = require('os');
const crypto = require('crypto');

const PORT = 47350;
let server = null, token = '', state = null, url = '', addr = '';
const clients = new Set();

// a private-network IPv4 address (home Wi-Fi), so the link never points at the open internet
function lanAddress() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const a of list || []) {
    if (a.family !== 'IPv4' && a.family !== 4) continue;
    if (a.internal) continue;
    if (!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) continue;
    // virtual adapters (WSL, Hyper-V, VPNs, VirtualBox) are a poor guess for "the Wi-Fi your players are on"
    const virt = /vethernet|virtual|vmware|vbox|hyper-v|wsl|docker|tailscale|zerotier|hamachi/i.test(name);
    out.push({ address: a.address, name, virt });
  }
  out.sort((a, b) => a.virt - b.virt || (b.address.startsWith('192.168.') - a.address.startsWith('192.168.')));
  return out[0] || null;
}

const sameToken = (t) => { const a = Buffer.from(String(t || '')), b = Buffer.from(token); return a.length === b.length && crypto.timingSafeEqual(a, b); };

// only the fields the table view shows, cleaned and capped
function clean(s) {
  if (!s || typeof s !== 'object') return null;
  const str = (v, n) => String(v == null ? '' : v).slice(0, n);
  const list = Array.isArray(s.list) ? s.list.slice(0, 60).map((o) => ({ name: str(o.name, 60), init: o.init == null || o.init === '' ? null : str(o.init, 6), now: !!o.now, down: !!o.down, held: !!o.held })) : [];
  return { title: str(s.title, 80), round: str(s.round, 30), now: str(s.now, 60), list, at: Date.now() };
}

function page() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'">
<title>Turn order</title><style>
*{box-sizing:border-box}body{margin:0;font:16px/1.35 system-ui,sans-serif;background:#0b0d0e;color:#e9e2cf;padding:18px 16px 40px}
h1{font-size:15px;letter-spacing:.18em;text-transform:uppercase;color:#a99a72;margin:0 0 4px;font-weight:600}
.round{font-size:22px;color:#f0d68b;margin:0 0 14px}
.hero{text-align:center;margin:10px 0 18px}.hero small{display:block;letter-spacing:.2em;text-transform:uppercase;color:#8d8670;font-size:12px}
.hero b{display:block;font-size:clamp(34px,11vw,72px);line-height:1.05;color:#f0d68b}
.you{display:none;margin:0 0 14px;padding:12px;border-radius:10px;background:#3a3011;border:1px solid #d4af37;color:#f8e3a1;text-align:center;font-weight:700;font-size:20px}
.soon{display:none;margin:0 0 14px;padding:8px;border-radius:10px;border:1px dashed #8d7a3c;color:#d9c486;text-align:center}
ol{list-style:none;padding:0;margin:0}li{display:flex;justify-content:space-between;padding:12px 14px;margin:0 0 6px;border-radius:9px;background:#15191b;border:1px solid transparent;font-size:18px}
li.now{border-color:#d4af37;background:#2a2410;color:#f8e3a1}li.down{opacity:.4;text-decoration:line-through}li.held{border-style:dashed;border-color:#555}
li.mine b:first-child::after{content:"  (you)";color:#a99a72;font-weight:400;font-size:13px}
.pick{margin:18px 0 0;font-size:14px;color:#a99a72}select{font-size:16px;padding:6px;background:#15191b;color:#e9e2cf;border:1px solid #444;border-radius:6px}
.off{color:#d77;margin-top:10px;font-size:13px}
</style></head><body>
<h1 id="t">Turn order</h1><p class="round" id="r">Waiting…</p>
<div class="you" id="you">It's your turn!</div><div class="soon" id="soon">You're up next</div>
<div class="hero"><small>Now</small><b id="n">—</b></div><ol id="l"></ol>
<p class="pick">I'm playing: <select id="me"><option value="">(choose to get a buzz on your turn)</option></select></p>
<p class="off" id="off" hidden>Lost the connection. Retrying…</p>
<script>
var me='';try{me=localStorage.getItem('pgm-me')||''}catch(e){}
var sel=document.getElementById('me'),last={},was='';
sel.onchange=function(){me=sel.value;try{localStorage.setItem('pgm-me',me)}catch(e){};draw(last)};
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function draw(s){last=s||{};var l=last.list||[];
document.getElementById('t').textContent=last.title||'Turn order';document.getElementById('r').textContent=last.round||'Not started';
document.getElementById('n').textContent=last.now||'—';
document.getElementById('l').innerHTML=l.map(function(o){return'<li class="'+(o.now?'now ':'')+(o.down?'down ':'')+(o.held?'held ':'')+(me&&o.name===me?'mine':'')+'"><b>'+esc(o.name)+'</b><span>'+(o.init==null?'—':esc(o.init))+'</span></li>'}).join('');
var names=[];l.forEach(function(o){if(names.indexOf(o.name)<0)names.push(o.name)});
var cur=sel.value;sel.innerHTML='<option value="">(choose to get a buzz on your turn)</option>'+names.map(function(n){return'<option'+(n===me?' selected':'')+'>'+esc(n)+'</option>'}).join('');
var i=-1;l.forEach(function(o,k){if(o.now)i=k});var mine=!!me&&i>=0&&l[i].name===me,next=null;
for(var k=1;k<=l.length&&i>=0;k++){var o=l[(i+k)%l.length];if(!o.down&&!o.held){next=o;break}}
document.getElementById('you').style.display=mine?'block':'none';document.getElementById('soon').style.display=!mine&&me&&next&&next.name===me?'block':'none';
var key=mine?(last.round+'|'+i):'';if(mine&&key!==was){try{navigator.vibrate&&navigator.vibrate([200,100,200])}catch(e){}}was=key}
var es=new EventSource('events'+location.search);es.onmessage=function(e){document.getElementById('off').hidden=true;try{draw(JSON.parse(e.data))}catch(x){}};es.onerror=function(){document.getElementById('off').hidden=false};
</script></body></html>`;
}

function send(res) { if (state) res.write('data: ' + JSON.stringify(state) + '\n\n'); }

function handler(req, res) {
  const u = new URL(req.url, 'http://x');
  const head = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' };
  if (req.method !== 'GET' || !sameToken(u.searchParams.get('t'))) { res.writeHead(404, head); return res.end(); }
  if (u.pathname === '/') { res.writeHead(200, Object.assign({ 'Content-Type': 'text/html; charset=utf-8' }, head)); return res.end(page()); }
  if (u.pathname === '/events') {
    if (clients.size >= 30) { res.writeHead(503, head); return res.end(); }
    res.writeHead(200, Object.assign({ 'Content-Type': 'text/event-stream', Connection: 'keep-alive' }, head));
    res.write('retry: 2000\n\n'); send(res); clients.add(res);
    const ping = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => { clearInterval(ping); clients.delete(res); });
    return;
  }
  res.writeHead(404, head); res.end();
}

function start(opts = {}) {
  if (server) return Promise.resolve(info());
  const a = opts.host ? { address: opts.host } : lanAddress();
  if (!a) return Promise.reject(new Error('No home network found. Connect this computer to the same Wi-Fi as your players.'));
  token = crypto.randomBytes(12).toString('base64url');
  return new Promise((resolve, reject) => {
    const s = http.createServer(handler);
    s.on('error', (e) => { if (e.code === 'EADDRINUSE' && !opts._retried) { s.close(); opts._retried = true; opts.port = 0; server = null; start(opts).then(resolve, reject); } else reject(e); });
    s.listen(opts.port === undefined ? PORT : opts.port, a.address, () => {
      server = s; addr = a.address; url = 'http://' + a.address + ':' + s.address().port + '/?t=' + token;
      resolve(info());
    });
  });
}
function stop() {
  for (const res of clients) { try { res.end(); } catch (e) { /* gone */ } }
  clients.clear();
  if (server) { server.close(); server = null; }
  token = ''; url = ''; state = null;
  return info();
}
function push(s) { state = clean(s); for (const res of clients) send(res); return clients.size; }
function info() { return { on: !!server, url, address: addr, viewers: clients.size }; }

// qr code as an SVG string for the link
function qr(text) {
  const qrcode = require('qrcode-generator');
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
}

// wire to the window: only the app's own window may control it
function setup(app, ipcMain, getWin) {
  const fromWin = (e) => { const w = getWin(); return w && !w.isDestroyed() && e.sender === w.webContents; };
  ipcMain.handle('lan:start', async (e) => { if (!fromWin(e)) return null; const i = await start(); return Object.assign(i, { qr: qr(i.url) }); });
  ipcMain.handle('lan:stop', (e) => (fromWin(e) ? stop() : null));
  ipcMain.handle('lan:push', (e, s) => (fromWin(e) ? push(s) : 0));
  ipcMain.handle('lan:info', (e) => (fromWin(e) ? info() : null));
  app.on('before-quit', stop);
}

module.exports = { setup, start, stop, push, info, qr, lanAddress, _clean: clean };
