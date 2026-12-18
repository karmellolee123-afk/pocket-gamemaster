/* Homebrew library (classes, races, feats, spells, items you made or read from files) and the class reader:
   turns a Word (.docx), PDF or text file describing a class into a working class (hit die, BAB, saves, skills,
   the level table with extra columns like AC, Speed and Unarmed, and the class features by level). */
(function () {
'use strict';
const E = window.Engine, D = window.D35;
const esc = (s) => window.UI.esc(s);

/* ---------- library ---------- */
const HB = (window.Homebrew = { data: { classes: [], races: [], feats: [], spells: [], items: [] } });
HB.load = (saved) => { if (saved && typeof saved === 'object') for (const k of Object.keys(HB.data)) if (Array.isArray(saved[k])) HB.data[k] = saved[k]; };
HB.save = () => { try { window.PG.settings.set({ homebrew: HB.data }); } catch (e) { console.warn('homebrew save', e); } };
HB.list = (type) => HB.data[type] || [];
const nrm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
HB.find = (type, name) => { const n = nrm(name); if (!n) return null; return HB.list(type).find((x) => nrm(x.name) === n) || HB.list(type).find((x) => (x.aliases || []).some((a) => nrm(a) === n)) || HB.list(type).find((x) => n.length > 4 && (nrm(x.name).startsWith(n) || n.startsWith(nrm(x.name)))) || null; };
HB.add = (type, entry) => { const list = HB.data[type]; const i = list.findIndex((x) => nrm(x.name) === nrm(entry.name)); if (i >= 0) list[i] = entry; else list.push(entry); HB.save(); return entry; };
HB.remove = (type, name) => { HB.data[type] = HB.list(type).filter((x) => nrm(x.name) !== nrm(name)); HB.save(); };

/* ---------- reading files into blocks: headings, paragraphs, tables ---------- */
async function docxBlocks(bytes) {
  const files = window.fflate.unzipSync(bytes, { filter: (f) => f.name === 'word/document.xml' });
  const xml = window.fflate.strFromU8(files['word/document.xml']);
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const txt = (el) => [...el.getElementsByTagNameNS(W, 't')].map((t) => t.textContent).join('').replace(/\s+/g, ' ').trim();
  const body = doc.getElementsByTagNameNS(W, 'body')[0];
  const out = [];
  for (const el of body ? [...body.children] : []) {
    if (el.localName === 'p') {
      const t = txt(el); if (!t) continue;
      const st = el.getElementsByTagNameNS(W, 'pStyle')[0], style = st ? st.getAttributeNS(W, 'val') || st.getAttribute('w:val') || '' : '';
      const runs = [...el.getElementsByTagNameNS(W, 'r')].filter((r) => txt(r));
      const allBold = runs.length && runs.every((r) => r.getElementsByTagNameNS(W, 'b').length);
      const hm = /heading\s*(\d)|^title$/i.exec(style);
      if (hm) out.push({ type: 'h', level: hm[1] ? +hm[1] : 0, text: t });
      else if (allBold && t.length < 70 && !/\|/.test(t) && !/^(unlocked|passive|action|uses?|duration|cost|range)\b/i.test(t)) out.push({ type: 'h', level: 4, text: t });
      else out.push({ type: 'p', text: t, bullet: /list/i.test(style) });
    } else if (el.localName === 'tbl') {
      const rows = [...el.getElementsByTagNameNS(W, 'tr')].map((tr) => [...tr.children].filter((c) => c.localName === 'tc').map((tc) => txt(tc)));
      out.push({ type: 'table', rows });
    }
  }
  return out;
}
function textBlocks(text) {
  const out = []; const lines = String(text).split(/\r?\n/);
  let table = null;
  const rowRe = /^\s*(\d{1,2})(?:st|nd|rd|th)?\s+([+\-]\d+(?:\s*\/\s*[+\-]?\d+)*)\s+([+\-]\d+)\s+([+\-]\d+)\s+([+\-]\d+)\s*(.*)$/;
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, ''); if (!line.trim()) { continue; }
    if (/\blvl\b|\blevel\b/i.test(line) && /\bbab\b|base attack/i.test(line) && /\bfort/i.test(line)) { table = { type: 'table', rows: [line.trim().split(/\s{2,}|\t|\s(?=Fort|Ref|Will|AC|Speed|Unarmed|Special)/i).map((x) => x.trim()).filter(Boolean)] }; out.push(table); continue; }
    const m = rowRe.exec(line);
    if (table && m) { const extra = m[6].split(/\s{2,}|\t/); table.rows.push([m[1], m[2], m[3], m[4], m[5]].concat(extra)); continue; }
    table = null;
    if (/^#{1,6}\s/.test(line)) out.push({ type: 'h', level: line.match(/^#+/)[0].length, text: line.replace(/^#+\s*/, '') });
    else if (line.length < 60 && /\[(Ex|Su|Sp)[^\]]*\]\s*$|^\d+\.\s+[A-Z]/.test(line.trim())) out.push({ type: 'h', level: 3, text: line.trim() });
    else out.push({ type: 'p', text: line.trim(), bullet: /^\s*[-•*]\s/.test(line) });
  }
  // two-column "Hit Die    d10" lines become a rules table
  const rules = out.filter((b) => b.type === 'p' && /^(hit die|base attack bonus|good saves|skill points|class skills|weapon proficiency|armor proficiency|primary ability)\b/i.test(b.text));
  if (rules.length >= 2) out.push({ type: 'table', rows: rules.map((b) => { const m = /^([A-Za-z ]+?)(?:\s{2,}|:\s*|\t)(.+)$/.exec(b.text) || [0, b.text, '']; return [m[1].trim(), m[2].trim()]; }) });
  return out;
}

/* ---------- blocks → a class ---------- */
const prog = (s) => /full|good|high|\b1\/1\b|= ?level/i.test(s) ? 'good' : /3\/4|three.quarter|medium|average/i.test(s) ? 'average' : /1\/2|half|poor|low/i.test(s) ? 'poor' : null;
const cleanCell = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const SKILL_NAMES = () => D.SKILLS.map((s) => s[0]);
function build(blocks, fileName) {
  const def = { hd: 8, skillPts: 2, babProg: 'average', fortProg: 'poor', refProg: 'poor', willProg: 'poor', classSkills: [], table: [], features: [], profs: '' };
  const notes = [];
  const allText = blocks.map((b) => b.type === 'table' ? b.rows.map((r) => r.join(' | ')).join('\n') : b.text).join('\n');
  // rules table
  for (const b of blocks.filter((x) => x.type === 'table' && x.rows.length && x.rows.every((r) => r.length <= 3))) {
    for (const [k0, v0] of b.rows) {
      const k = String(k0 || '').toLowerCase(), v = String(v0 || '');
      if (/hit die/.test(k)) { const m = /d(\d+)/i.exec(v); if (m) def.hd = +m[1]; }
      else if (/base attack/.test(k)) { const p = prog(v); if (p) def.babProg = p; }
      else if (/good saves?/.test(k)) { for (const s of ['fort', 'ref', 'will']) def[s + 'Prog'] = new RegExp(s === 'fort' ? 'fort' : s === 'ref' ? 'ref' : 'will', 'i').test(v) || /all/i.test(v) ? 'good' : def[s + 'Prog']; }
      else if (/^(fort|ref|will)/.test(k)) { const p = prog(v); if (p) def[k.slice(0, 4).replace('itu', '').replace(/^fo.*/, 'fort').replace(/^re.*/, 'ref').replace(/^wi.*/, 'will') + 'Prog'] = p === 'average' ? 'poor' : p; }
      else if (/skill points/.test(k)) { const m = /(\d+)/.exec(v); if (m) def.skillPts = +m[1]; }
      else if (/class skills/.test(k)) def.classSkills = v.replace(/\.$/, '').split(/,\s*(?![^()]*\))|;\s*|\band\b/).map((x) => x.trim()).filter((x) => x && x.length < 50);
      else if (/proficien/.test(k)) def.profs += (def.profs ? ' ' : '') + v;
      else if (/save dc/.test(k)) { def.dcText = v; const a = /(str|dex|con|int|wis|cha)\w*\s+modifier/i.exec(v); if (a) def.dcAbil = a[1].toLowerCase(); }
      else if (/primary ability/.test(k)) { const a = /(strength|dexterity|constitution|intelligence|wisdom|charisma)/i.exec(v); if (a) def.primary = a[1].slice(0, 3).toLowerCase(); }
    }
  }
  // level tables
  const lvlTables = blocks.filter((b) => b.type === 'table' && b.rows.length > 1 && /lvl|level/i.test((b.rows[0] || [])[0] || '') && b.rows[0].some((h) => /bab|base attack/i.test(h)));
  for (const t of lvlTables) {
    const head = t.rows[0].map((h) => cleanCell(h));
    const idx = (re) => head.findIndex((h) => re.test(h));
    const iL = idx(/^(lvl|level)/i), iB = idx(/bab|base attack/i), iF = idx(/^fort/i), iR = idx(/^ref/i), iW = idx(/^will/i), iS = idx(/special/i);
    for (const r of t.rows.slice(1)) {
      const lv = parseInt(r[iL], 10); if (!lv) continue;
      const row = { lvl: lv, bab: cleanCell(r[iB]), fort: cleanCell(r[iF]), ref: cleanCell(r[iR]), will: cleanCell(r[iW]), special: iS >= 0 ? cleanCell(r[iS]) : '', cols: {} };
      head.forEach((h, i) => { if (![iL, iB, iF, iR, iW, iS].includes(i) && h && r[i] != null && cleanCell(r[i]) !== '') row.cols[h] = cleanCell(r[i]); });
      const ex = def.table.findIndex((x) => x.lvl === lv); if (ex >= 0) def.table[ex] = row; else def.table.push(row);
    }
  }
  def.table.sort((a, b) => a.lvl - b.lvl);
  if (def.table.length) {
    const top = def.table[def.table.length - 1], L = top.lvl, b = D.firstInt(top.bab);
    if (b != null) def.babProg = b >= L ? 'good' : b >= Math.floor(L * 0.75) ? 'average' : 'poor';
    for (const s of ['fort', 'ref', 'will']) { const v = D.firstInt(top[s]); if (v != null) def[s + 'Prog'] = v >= 2 + Math.floor(L / 2) - 1 ? 'good' : 'poor'; }
  }
  // other tables (scaling tables for features) are kept as text with the class
  for (const t of blocks.filter((b) => b.type === 'table' && !lvlTables.includes(b) && !b.rows.every((r) => r.length <= 3))) notes.push(t.rows.map((r) => r.join(' | ')).join('\n'));
  if (/(full |add (the )?(full )?)?wisdom (modifier|bonus)? ?to (ac|armor class)|add (the )?(full )?wisdom modifier to ac/i.test(allText)) def.wisAC = true;
  // features: headings with their text; bullets like "Evasion (2nd): text" become their own features
  const firstLevel = (name) => { const n = name.toLowerCase().replace(/\s*\[.*?\]\s*/g, '').replace(/^\d+\.\s*/, '').trim(); if (n.length < 3) return null; for (const r of def.table) if (String(r.special).toLowerCase().includes(n)) return r.lvl; return null; };
  let cur = null;
  const startAt = Math.max(0, blocks.findIndex((b) => b.type === 'h' && /class features|^1\.\s/i.test(b.text)));
  for (const b of blocks.slice(startAt)) {
    if (b.type === 'h' && b.level >= 1) {
      const name = b.text.replace(/^\d+\.\s*/, '').trim();
      if (/^(levels? \d|class progression|game rule|design rules|table|notes?)\b/i.test(name)) { cur = null; continue; }
      cur = { name, lvl: firstLevel(name), text: '' }; def.features.push(cur); continue;
    }
    if (b.type === 'p' && cur) {
      const bm = /^(?:[-•*]\s*)?([A-Z][\w' -]{2,40}?)\s*\((\d{1,2})(?:st|nd|rd|th)?\)\s*:\s*(.+)$/.exec(b.text);
      if (bm) def.features.push({ name: bm[1].trim(), lvl: +bm[2], text: bm[3].trim() });
      cur.text += (cur.text ? '\n' : '') + (b.bullet ? '• ' : '') + b.text;
    }
  }
  def.features = def.features.filter((f) => f.text || f.lvl);
  // name: "X Save DC" in the rules, else the file name
  let name = '';
  const dcM = /([A-Z][\w' ]{2,30}?)\s+Save DC/.exec(allText); if (dcM) name = dcM[1].trim();
  if (!name) name = String(fileName || 'Homebrew class').replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ').replace(/\b(revised|final|v\d+|levels?|\d+\s*-\s*\d+|\d+)\b/gi, '').replace(/\s+/g, ' ').trim();
  return { name, def, notes: notes.join('\n\n'), levels: def.table.length ? def.table[def.table.length - 1].lvl : 0 };
}
const ClassDoc = (window.ClassDoc = { _build: build, _docxBlocks: docxBlocks, _textBlocks: textBlocks });
ClassDoc.read = async (file) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let blocks;
  if (/\.docx$/i.test(file.name)) blocks = await docxBlocks(bytes);
  else if (/\.pdf$/i.test(file.name)) { const data = await window.Importer._test.readPdf(bytes.buffer.slice(0), () => {}); blocks = textBlocks(data.pages.map((p) => p.text).join('\n')); }
  else blocks = textBlocks(new TextDecoder().decode(bytes));
  return build(blocks, file.name);
};
ClassDoc.pick = (opts = {}) => {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.docx,.pdf,.txt,.md';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    window.UI.toast({ text: 'Reading ' + f.name + '…', kind: 'fade' });
    try { ClassDoc.confirm(await ClassDoc.read(f), opts); } catch (e) { console.error(e); window.UI.toast({ text: 'Couldn’t read that file', sub: String(e.message || e), kind: 'bad' }); }
  };
  inp.click();
};
ClassDoc.confirm = (res, opts = {}) => {
  const UI = window.UI, App = window.App, d = App.ch && App.ch.d35;
  const target = d && opts.replace != null ? d.classes[opts.replace] : null;
  const name0 = target && !target.placeholder ? target.name : res.name;
  const def = res.def;
  const cols = [...new Set(def.table.flatMap((r) => Object.keys(r.cols || {})))];
  const body = '<label class="fld"><span>Class name</span><input class="in" id="cdN" value="' + esc(name0) + '"></label>' +
    '<div class="info-grid" style="grid-template-columns:repeat(4,1fr)"><div><small>Hit die</small><b> d' + def.hd + '</b></div><div><small>BAB</small><b> ' + def.babProg + '</b></div><div><small>Saves</small><b> ' + ['fort', 'ref', 'will'].map((s) => s.charAt(0).toUpperCase() + s.slice(1) + ' ' + def[s + 'Prog']).join(', ') + '</b></div><div><small>Skill points</small><b> ' + def.skillPts + ' + Int</b></div></div>' +
    '<p class="hint">Level table: ' + (def.table.length ? def.table.length + ' levels (1–' + res.levels + ')' : 'none found') + (cols.length ? ' · extra columns: ' + esc(cols.join(', ')) : '') + ' · ' + def.features.length + ' class features · ' + def.classSkills.length + ' class skills' + (def.wisAC ? ' · adds Wisdom to AC' : '') + '</p>' +
    (target ? '<p class="hint">This replaces “' + esc(target.name) + '” (level ' + target.level + ') on ' + esc(App.ch.name) + '.</p>' : (d ? '<label class="fld"><span>Add it to ' + esc(App.ch.name) + ' at level</span><input class="in" id="cdL" type="number" min="0" value="0"><small class="hint">0 = just save it to your homebrew library</small></label>' : '')) +
    '<p class="hint">It’s saved to your homebrew library too, so any sheet that names this class uses it automatically.</p>';
  const m = UI.modal({ title: 'Read a class', icon: 'crown', body, footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="cdGo">Use this class</button>' });
  m.querySelector('#cdGo').onclick = () => {
    const name = m.querySelector('#cdN').value.trim() || res.name;
    const lvlIn = m.querySelector('#cdL'); const addLv = lvlIn ? Math.max(0, Number(lvlIn.value) || 0) : 0;
    const entry = { name, key: 'hb-' + E.slug(name), def, note: res.notes ? 'Extra tables from the class document:\n' + res.notes : '', aliases: [res.name].filter((x) => x && x !== name) };
    HB.add('classes', entry);
    UI.closeModal();
    if (!d) { UI.toast({ text: name + ' saved to your homebrew library', kind: 'gold' }); return; }
    App.edit((ch) => {
      const dd = ch.d35;
      if (target) Object.assign(target, { name, key: entry.key, homebrew: true, placeholder: false, src: 'library', def: E.clone(def), note: target.note || entry.note });
      else if (addLv) dd.classes.push({ id: E.uid('cl'), key: entry.key, name, level: addLv, homebrew: true, src: 'library', def: E.clone(def), note: entry.note, side: dd.flags.gestalt ? 'A' : undefined });
      // same-named classes on this character pick up the new table too
      for (const c of dd.classes) if (c !== target && c.homebrew && nrm(c.name) === nrm(name)) Object.assign(c, { def: E.clone(def), placeholder: false });
      // keep the sheet's totals; only what the new class doesn't explain stays as "From your sheet"
      if (window.Import35 && window.Import35.rebalance) window.Import35.rebalance(ch);
    });
    UI.toast({ text: name + (target ? ' is in place' : addLv ? ' added' : ' saved'), kind: 'gold', icon: 'crown', sub: def.features.length + ' features, ' + def.table.length + ' levels' });
  };
};
})();
