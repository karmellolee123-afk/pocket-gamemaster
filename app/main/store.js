/* Character files and app settings on disk.
   Characters live in Documents/Pocket Gamemaster/Characters as plain JSON so players can back them up or share them.
   Every save keeps the previous version as <id>.bak.json, and deleting moves the file into a Trash folder. */
const fs = require('fs');
const path = require('path');

let root = null, charDir = null, trashDir = null, settingsFile = null;
let settings = null;

function init(app) {
  root = path.join(app.getPath('documents'), 'Pocket Gamemaster');
  charDir = path.join(root, 'Characters');
  trashDir = path.join(charDir, 'Trash');
  fs.mkdirSync(charDir, { recursive: true });
  settingsFile = path.join(app.getPath('userData'), 'settings.json');
  try { settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8')); } catch (e) { settings = {}; }
}
const dataDir = () => root;
const safeId = (id) => String(id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);

function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

// a character file is only trusted if it parses and looks like a character (an object with an id)
function validChar(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  try { const c = JSON.parse(text); return c && typeof c === 'object' && !Array.isArray(c) && typeof c.id === 'string' && c.id ? c : null; } catch (e) { return null; }
}
const readOr = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } };
const SKIP = /\.(bak|damaged-\d+)\.json$/;
let recoveries = [];
function listCharacters() {
  const out = [];
  for (const f of fs.readdirSync(charDir)) {
    if (!f.endsWith('.json') || SKIP.test(f)) continue;
    const p = path.join(charDir, f), bak = p.replace(/\.json$/, '.bak.json');
    const text = readOr(p);
    if (validChar(text)) { out.push(text); continue; }
    // missing, unreadable or damaged: use the backup copy if it is good, and keep the damaged file aside so nothing is lost
    const id = f.slice(0,-5);
    let b = readOr(bak);
    if (!validChar(b)) {
      for (const day of history(id)) {
        b = readVersion(id,day);
        if (b) break;
      }
    }
    const good = validChar(b);
    if (good) {
      if (text != null) { try { fs.copyFileSync(p, p.replace(/\.json$/, '.damaged-' + Date.now() + '.json')); } catch (e) { /* ignore */ } }
      try { writeAtomic(p, b); } catch (e) { /* the backup still loads this time */ }
      recoveries.push({ file: f, name: String(good.name || f), how: 'backup' });
      out.push(b);
    } else if (text != null) {
      try { fs.renameSync(p, p.replace(/\.json$/, '.damaged-' + Date.now() + '.json')); } catch (e) { /* ignore */ }
      recoveries.push({ file: f, name: f.replace(/\.json$/, ''), how: 'lost' });
    }
  }
  return out;
}
function takeRecoveries() { const r = recoveries; recoveries = []; return r; }
function readBackup(id) { id = safeId(id); if (!id) return null; const b = readOr(path.join(charDir, id + '.bak.json')); return validChar(b) ? b : null; }

// Keep at most seven daily versions per character outside the live roster.
function historyDir(id) {
  return path.join(charDir, 'History', safeId(id));
}
function history(id) {
  if (!safeId(id) || !fs.existsSync(historyDir(id))) return [];
  return fs.readdirSync(historyDir(id)).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort().reverse().map(f => f.slice(0,10));
}
function readVersion(id, day) {
  if (!history(id).includes(day)) return null;
  const text = readOr(path.join(historyDir(id), day + '.json'));
  return safeId(validChar(text)?.id) === safeId(id) ? text : null;
}
function archive(id, previous) {
  const day = new Date().toISOString().slice(0,10);
  const file = path.join(historyDir(id), day + '.json');
  if (fs.existsSync(file)) return;
  fs.mkdirSync(historyDir(id), {recursive:true});
  writeAtomic(file, previous);
  for (const expired of history(id).slice(7)) fs.unlinkSync(path.join(historyDir(id),expired+'.json'));
}

function saveCharacter(id, json) {
  id = safeId(id); if (!id) throw new Error('bad id');
  if (typeof json !== 'string' || json.length > 40 * 1024 * 1024) throw new Error('bad data');
  if (safeId(validChar(json)?.id) !== id) throw new Error('Character ID does not match the destination');
  const file = path.join(charDir, id + '.json');
  // keep the previous version as the backup, but never let a damaged file replace a good backup
  const previous = readOr(file);
  if (previous === json) return true;
  if (safeId(validChar(previous)?.id) === id) {
    try { writeAtomic(path.join(charDir, id + '.bak.json'), previous); }
    catch (e) { console.warn('Backup unavailable', e.message); }
    try { archive(id, previous); }
    catch (e) { console.warn('Daily archive unavailable', e.message); }
  }
  writeAtomic(file, json);
  return true;
}

function removeCharacter(id) {
  id = safeId(id); if (!id) return false;
  fs.mkdirSync(trashDir, { recursive: true });
  if (fs.existsSync(historyDir(id))) fs.renameSync(historyDir(id),path.join(trashDir,Date.now()+'-'+id+'-history'));
  for (const name of [id + '.json', id + '.bak.json']) {
    const p = path.join(charDir, name);
    if (fs.existsSync(p)) fs.renameSync(p, path.join(trashDir, Date.now() + '-' + name));
  }
  return true;
}

const getSettings = () => settings;
function setSettings(patch) {
  const next = Object.assign({}, settings, patch || {});
  fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
  writeAtomic(settingsFile, JSON.stringify(next, null, 1));
  settings = next;
  return settings;
}

// Copy only validated character data. Never export settings or connection credentials.
function snapshotBeforeUpdate(version) {
  if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Invalid desktop version');
  const dest=path.join(root,'Before updates',version);
  fs.mkdirSync(dest,{recursive:true});
  let count=0;
  for(const file of fs.readdirSync(charDir,{withFileTypes:true})){
    if(!file.isFile()||!file.name.endsWith('.json')||SKIP.test(file.name))continue;
    const text=readOr(path.join(charDir,file.name));
    if(!validChar(text))continue;
    writeAtomic(path.join(dest,file.name),text);
    count++;
  }
  return count;
}
module.exports = { snapshotBeforeUpdate, history, readVersion, init, dataDir, listCharacters, saveCharacter, removeCharacter, getSettings, setSettings, takeRecoveries, readBackup, validChar };
