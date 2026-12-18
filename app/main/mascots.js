/* Characters the player imported for their gamemaster (Shimeji packs or their own pictures).
   Each lives in its own folder under the app's data folder: images plus a small manifest. */
const fs = require('fs');
const path = require('path');

let dir = '';
const IMG = /\.(png|jpe?g|webp|gif)$/i;
const safe = (s) => String(s || '').replace(/[^a-z0-9._-]/gi, '_').slice(0, 80);

function init(app) { dir = path.join(app.getPath('userData'), 'mascots'); fs.mkdirSync(dir, { recursive: true }); }

function readManifest(id) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, id, 'manifest.json'), 'utf8')); } catch (e) { return null; }
}
const mime = (f) => (/\.png$/i.test(f) ? 'image/png' : /\.webp$/i.test(f) ? 'image/webp' : /\.gif$/i.test(f) ? 'image/gif' : 'image/jpeg');
const dataUrl = (file) => 'data:' + mime(file) + ';base64,' + fs.readFileSync(file).toString('base64');

function list() {
  const out = [];
  for (const id of fs.readdirSync(dir)) {
    const m = readManifest(id); if (!m) continue;
    let thumb = '';
    const first = m.thumb || (m.files || [])[0];
    try { if (first) thumb = dataUrl(path.join(dir, id, safe(first))); } catch (e) { /* missing */ }
    out.push({ id, name: m.name, type: m.type, role: m.role || (m.type === 'home' ? 'home' : 'gm'), credit: m.credit || '', facesLeft: !!m.facesLeft, actions: m.actions || null, files: m.files || [], thumb, added: m.added || 0 });
  }
  return out.sort((a, b) => a.added - b.added);
}

function save(pack) {
  if (!pack || !pack.files || typeof pack.files !== 'object') throw new Error('Nothing to save');
  const names = Object.keys(pack.files).filter((n) => IMG.test(n)).slice(0, 900);
  if (!names.length) throw new Error('No pictures found');
  let total = 0;
  for (const n of names) total += (pack.files[n] && pack.files[n].byteLength) || 0;
  if (total > 80 * 1024 * 1024) throw new Error('That character is too big (over 80 MB)');
  const id = safe((pack.name || 'character').toLowerCase()).replace(/_+/g, '-').slice(0, 40) + '-' + Date.now().toString(36);
  const d = path.join(dir, id);
  fs.mkdirSync(d, { recursive: true });
  const files = [];
  for (const n of names) { const f = safe(n); fs.writeFileSync(path.join(d, f), Buffer.from(pack.files[n])); files.push(f); }
  const type = ['shimeji', 'home'].includes(pack.type) ? pack.type : 'picture';
  const role = type === 'home' ? 'home' : pack.role === 'pet' ? 'pet' : 'gm';
  const manifest = { name: String(pack.name || 'Character').slice(0, 60), type, role, credit: String(pack.credit || '').slice(0, 200), facesLeft: !!pack.facesLeft, fps: Math.max(0, Math.min(30, Number(pack.fps) || 0)), actions: pack.actions || null, files, thumb: pack.thumb ? safe(pack.thumb) : files[0], added: Date.now() };
  fs.writeFileSync(path.join(d, 'manifest.json'), JSON.stringify(manifest));
  return id;
}

function load(id) {
  const m = readManifest(safe(id)); if (!m) throw new Error('Character not found');
  const images = {};
  for (const f of m.files || []) { try { images[f] = dataUrl(path.join(dir, safe(id), safe(f))); } catch (e) { /* skip */ } }
  return { id, name: m.name, type: m.type, facesLeft: !!m.facesLeft, fps: Number(m.fps) || 0, actions: m.actions || null, images };
}

function remove(id) {
  const d = path.join(dir, safe(id));
  if (!d.startsWith(dir) || !fs.existsSync(path.join(d, 'manifest.json'))) return false;
  fs.rmSync(d, { recursive: true, force: true });
  return true;
}

module.exports = { init, list, save, load, remove, dir: () => dir };
