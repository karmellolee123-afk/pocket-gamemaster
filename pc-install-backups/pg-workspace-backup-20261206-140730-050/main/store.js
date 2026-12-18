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
    const b = readOr(bak), good = validChar(b);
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

function saveCharacter(id, json) {
  id = safeId(id); if (!id) throw new Error('bad id');
  if (typeof json !== 'string' || json.length > 40 * 1024 * 1024) throw new Error('bad data');
  JSON.parse(json); // never write something that isn't valid JSON
  const file = path.join(charDir, id + '.json');
  // keep the previous version as the backup, but never let a damaged file replace a good backup
  if (fs.existsSync(file) && validChar(readOr(file))) { try { fs.copyFileSync(file, path.join(charDir, id + '.bak.json')); } catch (e) { /* ignore */ } }
  writeAtomic(file, json);
  return true;
}

function removeCharacter(id) {
  id = safeId(id); if (!id) return false;
  fs.mkdirSync(trashDir, { recursive: true });
  for (const name of [id + '.json', id + '.bak.json']) {
    const p = path.join(charDir, name);
    if (fs.existsSync(p)) fs.renameSync(p, path.join(trashDir, Date.now() + '-' + name));
  }
  return true;
}

const getSettings = () => settings;
function setSettings(patch) {
  settings = Object.assign({}, settings, patch || {});
  try { fs.mkdirSync(path.dirname(settingsFile), { recursive: true }); writeAtomic(settingsFile, JSON.stringify(settings, null, 1)); } catch (e) { /* ignore */ }
  return settings;
}

module.exports = { init, dataDir, listCharacters, saveCharacter, removeCharacter, getSettings, setSettings, takeRecoveries, readBackup, validChar };
