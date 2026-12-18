// Wi-Fi share (main/lanshare.js): read-only, secret link, only the turn order goes out.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const lan = require('../app/main/lanshare');

const get = (url, opts = {}) => new Promise((resolve, reject) => {
  const req = http.request(url, { method: opts.method || 'GET' }, (res) => {
    if (opts.stream) return resolve(res);
    let body = ''; res.on('data', (d) => (body += d)); res.on('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
  });
  req.on('error', reject); req.end();
});

let info;
test.before(async () => { info = await lan.start({ host: '127.0.0.1', port: 0 }); });
test.after(() => lan.stop());

test('the link carries a long random secret', () => {
  const t = new URL(info.url).searchParams.get('t');
  assert.ok(t && t.length >= 16);
});

test('without the secret (or with a wrong one) there is nothing to see', async () => {
  const base = info.url.split('?')[0];
  assert.equal((await get(base)).status, 404);
  assert.equal((await get(base + '?t=nope')).status, 404);
  assert.equal((await get(info.url.replace('/?', '/events?').replace(/t=./, 't=x'))).status, 404);
});

test('with the secret: the phone page, locked down', async () => {
  const r = await get(info.url);
  assert.equal(r.status, 200);
  assert.match(r.body, /Turn order/);
  assert.match(r.body, /Content-Security-Policy/);
  assert.equal(r.headers['cache-control'], 'no-store');
});

test('nothing can be sent in', async () => {
  assert.equal((await get(info.url, { method: 'POST' })).status, 404);
  assert.equal((await get(info.url, { method: 'PUT' })).status, 404);
});

test('players get live updates, and only the turn-order fields', async () => {
  const res = await get(info.url.replace('/?', '/events?'), { stream: true });
  assert.equal(res.statusCode, 200);
  const got = new Promise((resolve) => { let buf = ''; res.on('data', (d) => { buf += d; const m = /data: (.*)\n\n/.exec(buf); if (m) { resolve(JSON.parse(m[1])); res.destroy(); } }); });
  lan.push({ title: 'Table', round: 'Round 2', now: 'Mira', list: [{ name: 'Mira', init: 22, now: true, hp: 31, secret: 'x' }, { name: 'Ogre', init: 5, down: true }], sheet: { big: 'no' } });
  const s = await got;
  assert.equal(s.now, 'Mira');
  assert.deepEqual(Object.keys(s).sort(), ['at', 'list', 'now', 'round', 'title']);
  assert.deepEqual(Object.keys(s.list[0]).sort(), ['down', 'held', 'init', 'name', 'now']);
  assert.equal(s.list[1].down, true);
});

test('long or odd values are cut down', () => {
  const s = lan._clean({ title: 'x'.repeat(500), list: Array.from({ length: 200 }, (_, i) => ({ name: 'n' + i })) });
  assert.equal(s.title.length, 80);
  assert.equal(s.list.length, 60);
});

test('stopping ends it: the old link no longer works', async () => {
  const old = info.url; lan.stop();
  await assert.rejects(get(old));
  info = await lan.start({ host: '127.0.0.1', port: 0 });
  assert.notEqual(new URL(info.url).searchParams.get('t'), new URL(old).searchParams.get('t'), 'a new secret each time');
});

test('QR code for the link', { skip: (() => { try { require.resolve('qrcode-generator', { paths: [require('path').join(__dirname, '../app/main')] }); return false; } catch (e) { return 'qrcode-generator not installed here'; } })() }, () => {
  assert.match(lan.qr(info.url), /^<svg/);
});
