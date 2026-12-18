/* Homebrew library (classes, races, feats, spells, items you made or read from files) and the class reader:
   turns a Word (.docx), PDF or text file describing a class into a working class (hit die, BAB, saves, skills,
   the level table with extra columns like AC, Speed and Unarmed, and the class features by level). */
(function () {
'use strict';
const E = window.Engine, D = window.D35;
const esc = (s) => window.UI.esc(s);

/* ---------- library ---------- */
const HB = (window.Homebrew = { data: { classes: [], races: [], feats: [], spells: [], items: [], rules: [] } });
HB.load = (saved) => { if (saved && typeof saved === 'object') for (const k of Object.keys(HB.data)) if (Array.isArray(saved[k])) HB.data[k] = saved[k]; };
HB.save = () => { const fail=e=>{console.warn('homebrew save',e);window.UI?.toast?.({text:'Homebrew library not saved',sub:'Export a recovery file to protect your current work. '+String(e.message||e),kind:'bad',sticky:true});};try { return Promise.resolve(window.PG.settings.set({ homebrew: HB.data })).catch(fail); } catch (e) { fail(e); } };
HB.list = (type) => HB.data[type] || [];
const nrm = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
HB.find = (type, name) => { const n = nrm(name); if (!n) return null; return HB.list(type).find((x) => nrm(x.name) === n) || HB.list(type).find((x) => (x.aliases || []).some((a) => nrm(a) === n)) || HB.list(type).find((x) => n.length > 4 && (nrm(x.name).startsWith(n) || n.startsWith(nrm(x.name)))) || null; };
HB.add = (type, entry) => { const list = HB.data[type]; const i = list.findIndex((x) => nrm(x.name) === nrm(entry.name)); if (i >= 0) list[i] = entry; else list.push(entry); HB.save(); return entry; };
HB.remove = (type, name) => { HB.data[type] = HB.list(type).filter((x) => nrm(x.name) !== nrm(name)); HB.save(); };

/* ---------- reading files into blocks: headings, paragraphs, tables ---------- */
async function docxBlocks(bytes) {
  let files; try { files = window.fflate.unzipSync(bytes, { filter: (f) => f.name === 'word/document.xml' && f.originalSize <= 32*1024*1024 }); } catch (_) { throw Error('This is not a readable Word .docx file. Open it in Word and save a new .docx copy.'); }
  if(!files['word/document.xml']) throw Error('Word document is missing its readable main document or exceeds the 32 MB text limit.');
  const xml = window.fflate.strFromU8(files['word/document.xml']);
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  if(doc.getElementsByTagName('parsererror').length)throw Error('Word document XML is damaged.');
  const txt = (el) => [...el.getElementsByTagNameNS(W,'p')].map(p=>[...p.getElementsByTagNameNS(W,'t')].map(t=>t.textContent).join('')).join('\n').replace(/\s+/g,' ').trim();
  const inline = el => [...el.getElementsByTagNameNS(W,'t')].map(t=>t.textContent).join('').replace(/\s+/g,' ').trim();
  const body = doc.getElementsByTagNameNS(W, 'body')[0];
  const out = [];
  for (const el of body ? [...body.children] : []) {
    if (el.localName === 'p') {
      const t = inline(el); if (!t) continue;
      const st = el.getElementsByTagNameNS(W, 'pStyle')[0], style = st ? st.getAttributeNS(W, 'val') || st.getAttribute('w:val') || '' : '';
      const runs = [...el.getElementsByTagNameNS(W, 'r')].filter((r) => inline(r));
      const allBold = runs.length && runs.every((r) => r.getElementsByTagNameNS(W, 'b').length);
      const hm = /heading\s*(\d)|^title$/i.exec(style);
      if (hm) out.push({ type: 'h', level: hm[1] ? +hm[1] : 0, text: t, wordTitle: /^title$/i.test(style) });
      else if (allBold && t.length < 70 && !/\|/.test(t) && !/^(unlocked|passive|action|uses?|duration|cost|range)\b/i.test(t)) out.push({ type: 'h', level: 4, text: t, inferred:true });
      else out.push({ type: 'p', text: t, bullet: /list/i.test(style) });
    } else if (el.localName === 'tbl') {
      const rows = [...el.children].filter(tr=>tr.localName==='tr').map(tr=>[...tr.children].filter(c=>c.localName==='tc').map(tc=>txt(tc))); 
      out.push({ type: 'table', rows });
    }
  }
  return out;
}
function textBlocks(text) {
  const out = []; const lines = String(text).split(/\r?\n/);
  let table = null; let lastProgress = null;
  const rowRe = /^\s*(\d{1,2})(?:st|nd|rd|th)?\s+([+\-]\d+(?:\s*\/\s*[+\-]?\d+)*)\s+([+\-]\d+)\s+([+\-]\d+)\s+([+\-]\d+)\s*(.*)$/;
  for (const raw of lines) {
    const line = raw.replace(/[\u00a0\u202f]/g, ' ').replace(/[^\S\r\n]+$/, ''); if (!line.trim()) { if(raw.includes('\f')){table=null;lastProgress=null;out.push({type:'page',text:''});} continue; }
    if (/^[^|]+\|.*(?:HOMEBREW|REBALANCED)/i.test(line)) {table=null;lastProgress=null;continue;}
    const cells=line.trim().split(/\s{2,}|\t/).map(x=>x.trim()).filter(Boolean);
    if(cells.length>=2&&/^(rule|level|lvl|fs)$/i.test(cells[0])&& !/base attack|bab/i.test(line)){table={type:'table',rows:[cells]};out.push(table);lastProgress=null;continue;}
    if(table&&table.rows[0][0].toLowerCase()==='rule'){if(cells.length>=2&&!/^\d/.test(cells[0])){table.rows.push(cells);continue;}if(cells.length===1&&table.rows.length>1&&/^(?:[a-z]|level \d)/.test(cells[0])){table.rows.at(-1)[1]+=' '+cells[0];continue;}}
    if(table&&!/bab|base attack/i.test(table.rows[0].join(' '))&&cells.length>=2&&/^\d+(?:[–-]\d+)?$/.test(cells[0])){table.rows.push(cells);continue;}

    if (/\blvl\b|\blevel\b/i.test(line) && /\bbab\b|base attack/i.test(line) && /\bfort/i.test(line)) { table = { type: 'table', rows: [line.trim().split(/\s{2,}|\t|\s(?=Fort|Ref|Will|AC|Speed|Unarmed|Special)/i).map((x) => x.trim()).filter(Boolean)] }; out.push(table); lastProgress=table; continue; }
    const m = rowRe.exec(line);
    if (table && m) { const extra = m[6].split(/\s{2,}|\t/); table.rows.push([m[1], m[2], m[3], m[4], m[5]].concat(extra)); lastProgress=table; continue; }
    if(lastProgress&&table===lastProgress&&lastProgress.rows.length>1&&!m&&!/^(Campaign rule|Level |All ordinary|Class progression|\d)/i.test(line.trim())&&line.trim().length<100){const r=lastProgress.rows.at(-1);if(r[5]&&r.length===6){r[5]+=' '+line.trim();continue;}}
    table = null; lastProgress=null;
    if (/^#{1,6}\s/.test(line)) out.push({ type: 'h', level: line.match(/^#+/)[0].length, text: line.replace(/^#+\s*/, '') });
    else if (/^[\p{L}][^:]{1,65}\((?:Ex|Su|Sp)\),\s*level\s+\d+\./iu.test(line.trim())) { const mm=/^(.+?\((?:Ex|Su|Sp)\)),\s*(level\s+\d+\..*)$/i.exec(line.trim()); if(mm){out.push({type:'h',level:3,text:mm[1]});out.push({type:'p',text:mm[2]});} }
    else if (line.length < 85 && /(?:\[(Ex|Su|Sp)[^\]]*\]|\((Ex|Su|Sp)\))\s*$|^\d+\.\s+[A-Z][^.!?]{1,45}$/.test(line.trim())) out.push({ type: 'h', level: 3, text: line.trim() });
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
const SKILL_NAMES = () => D.SKILLS.map((s) => s.name);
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
      else if (/maximum level/.test(k)) { const n=Number(v); if(Number.isInteger(n)&&n>0)def.maxLevel=n; }
      else if (/skill points/.test(k)) { if(/^INT(?:elligence)? modifier/i.test(v.trim()))def.skillPts=0;else { const m = /(\d+)/.exec(v); if (m) def.skillPts = +m[1]; } }
      else if (/^(class )?skills$/.test(k.trim())) def.classSkills = v.replace(/\.$/, '').split(/,\s*(?![^()]*\))|;\s*|\band\b/).map((x) => x.trim()).filter((x) => x && x.length < 50);
      else if (/proficien|^weapons$|^armor$/.test(k)) def.profs += (def.profs ? ' ' : '') + v;
      else if (/save dc/.test(k)) { def.dcText = v; const a = /(str|dex|con|int|wis|cha)\w*\s+modifier/i.exec(v); if (a) def.dcAbil = a[1].toLowerCase(); }
      else if (/primary ability/.test(k)) { const a = /(strength|dexterity|constitution|intelligence|wisdom|charisma)/i.exec(v); if (a) def.primary = a[1].slice(0, 3).toLowerCase(); }
    }
  }
  // level tables
  const lvlTables = blocks.filter((b) => b.type === 'table' && b.rows.length > 1 && /^(?:lv\.?|lvl\.?|level)$/i.test(cleanCell((b.rows[0] || [])[0])) && b.rows[0].some((h) => /bab|base attack/i.test(h)));
  for (const t of lvlTables) {
    const head = t.rows[0].map((h) => cleanCell(h));
    const idx = (re) => head.findIndex((h) => re.test(h));
    const iL = idx(/^(?:lv\.?|lvl\.?|level)$/i), iB = idx(/bab|base attack/i), iF = idx(/^fort/i), iR = idx(/^ref/i), iW = idx(/^will/i), iS = idx(/special|class features?|features gained|abilities gained/i);
    for (const r of t.rows.slice(1)) {
      const lv = parseInt(r[iL], 10); if (!lv) continue;
      const row = { lvl: lv, bab: cleanCell(r[iB]), fort: cleanCell(r[iF]), ref: cleanCell(r[iR]), will: cleanCell(r[iW]), special: iS >= 0 ? cleanCell(r[iS]) : '', cols: {} };
      head.forEach((h, i) => { if (![iL, iB, iF, iR, iW, iS].includes(i) && h && r[i] != null && cleanCell(r[i]) !== '') row.cols[h] = cleanCell(r[i]); });
      const ex = def.table.findIndex((x) => x.lvl === lv); if (ex >= 0) {if(JSON.stringify(def.table[ex])!==JSON.stringify(row))throw Error('Conflicting class progression rows at level '+lv+'. Review the document.');} else def.table.push(row);
    }
  }
  def.table.sort((a, b) => a.lvl - b.lvl);
  const statedMax = /\blevels?\s+1\s*[–—-]\s*(\d+)\b/i.exec(allText);
  if(statedMax && Number(statedMax[1])===def.table.length) def.maxLevel=Number(statedMax[1]);
  const skillsLine=blocks.find(b=>b.type==='p'&&/^Class skills(?:\s*\([^)]*\))?\s*:/i.test(b.text));
  if(skillsLine&&!def.classSkills.length)def.classSkills=skillsLine.text.split(':').slice(1).join(':').replace(/\.$/,'').split(/,\s*(?![^()]*\))|;\s*/).map(v=>v.replace(/^and\s+/i,'').replace(/\s*\((?:Str|Dex|Con|Int|Wis|Cha)\)\s*$/i,'').trim()).filter(Boolean);
  // Distinct daily infusion slots; do not misidentify them as ordinary spellcasting.
  const infusionTable=blocks.find(b=>b.type==='table'&&/^level$/i.test(b.rows[0]?.[0])&&b.rows[0].slice(1).join('|')==='1st|2nd|3rd|4th|5th|6th'&&b.rows.length===21);
  if(infusionTable&&/Infusions\/day before Intelligence bonuses/i.test(allText)&&/Levels 21[–-]40 retain the level-20 daily base/i.test(allText)&&infusionTable.rows.slice(1).every((r,i)=>Number(r[0])===i+1&&r.length===7&&r.slice(1).every(v=>/^\d+$|^[—–-]$/.test(v))))def.infusionSlots={ability:'int',rows:infusionTable.rows.slice(1).map(r=>r.slice(1).map(v=>/^\d+$/.test(v)?Number(v):null)),cap:20};
  // Explicit daily-recovery pool, supported only when formula, exception and recovery are stated.
  const xp=/Maximum Enchantment XP\s*=\s*500\s*[×x*]\s*level\s*[×x*]\s*\(level\s*[−–-]\s*1\)\.\s*Recover exactly 60 points each day\.\s*On leveling, increase the capacity and refill to maximum/i.test(allText);
  if(xp&&/1,000\s*\(starting exception\)/i.test(allText)&&/separate from character-level XP/i.test(allText))def.dailyPools=[{name:'Enchantment XP',abbr:'EXP',factor:500,first:1000,perDay:60,refillOnLevel:true}];
  def.sourceTables=blocks.filter(b=>b.type==='table').map(b=>b.rows);

  if (def.table.length) {
    const top = def.table[def.table.length - 1], L = top.lvl, b = D.firstInt(top.bab);
    if (b != null) def.babProg = b >= L ? 'good' : b >= Math.floor(L * 0.75) ? 'average' : 'poor';
    for (const s of ['fort', 'ref', 'will']) { const v = D.firstInt((def.table.find(r=>r.lvl===1)||top)[s]); if (v != null) def[s + 'Prog'] = v >= 2 ? 'good' : 'poor'; }
  }
  // other tables (scaling tables for features) are kept as text with the class
  for (const t of blocks.filter((b) => b.type === 'table' && !lvlTables.includes(b) && !b.rows.every((r) => r.length <= 3))) notes.push(t.rows.map((r) => r.join(' | ')).join('\n'));
  if (/(full |add (the )?(full )?)?wisdom (modifier|bonus)? ?to (ac|armor class)|add (the )?(full )?wisdom modifier to ac/i.test(allText)) def.wisAC = true;
  // features: headings with their text; bullets like "Evasion (2nd): text" become their own features
  const firstLevel = (name) => { const n = name.toLowerCase().replace(/\s*(?:\[.*?\]|\((ex|su|sp)\))\s*/gi, '').replace(/^\d+\.\s*/, '').trim(); if (n.length < 3) return null; for (const r of def.table) if (String(r.special).toLowerCase().includes(n)) return r.lvl; return null; };
  let cur = null;
  const dedicated=blocks.findIndex(b=>b.type==='h'&&/every class (?:ability|feature)|class features.*detailed rules/i.test(b.text));
  const startAt = dedicated>=0?dedicated+1:Math.max(0, blocks.findIndex((b) => b.type === 'h' && /class features|^1\.\s/i.test(b.text)));
  const featureBlocks=dedicated>=0?blocks.slice(startAt,blocks.findIndex((b,i)=>i>dedicated&&b.type==='h'&&b.level<=blocks[dedicated].level)===-1?undefined:blocks.findIndex((b,i)=>i>dedicated&&b.type==='h'&&b.level<=blocks[dedicated].level)):blocks.slice(startAt);
  for (const b of featureBlocks) {
    if(b.type==='page'){cur=null;continue;}
    if (b.type === 'h' && b.level >= 1 && !(dedicated>=0&&b.inferred)) {
      const heading = b.text.replace(/^\d+\.\s*/, '').trim();
      const explicitHeading=/^(.+?)\s*\|\s*(?:level\s*)?(\d{1,2})(?:st|nd|rd|th)?(?:\b|$)/i.exec(heading);
      const name=explicitHeading?explicitHeading[1].trim():heading;
      if (/^(levels? \d|class progression|game rule|design rules|table|notes?)\b/i.test(name)) { cur = null; continue; }
      cur = { name:name.replace(/\s*\((Ex|Su|Sp)\)\s*$/i,''), lvl: explicitHeading?Number(explicitHeading[2]):firstLevel(name), text: '', tables: [], type:(/\((Ex|Su|Sp)\)\s*$/i.exec(name)||[])[1]||'' };  def.features.push(cur); continue;
    }
    if (b.type === 'table' && cur) { if(!lvlTables.includes(b)){cur.tables.push(b.rows);cur.text += '\n'+b.rows.map(r=>r.join(' | ')).join('\n');} continue; }
    if ((b.type === 'p' || (dedicated>=0&&b.inferred)) && cur) {
      const bm = /^(?:[-•*]\s*)?([A-Z][\w' -]{2,40}?)\s*\((\d{1,2})(?:st|nd|rd|th)?\)\s*:\s*(.+)$/.exec(b.text);
      if (bm) def.features.push({ name: bm[1].trim(), lvl: +bm[2], text: bm[3].trim() });
      cur.text += (cur.text ? '\n' : '') + (b.bullet ? '• ' : '') + b.text;
    }
  }
  def.features = def.features.filter((f) => f.text || f.lvl);
  // name: "X Save DC" in the rules, else the file name
  let name = '';
  const dcM = /([A-Z][\w' ]{2,30}?)\s+Save DC/.exec(allText); if (dcM) name = dcM[1].trim();
  if(!name&&blocks[0]&&blocks[0].type==='p'&&blocks[0].text.length<70&&/^[\p{L}][\p{L} ’'\-]+$/u.test(blocks[0].text))name=blocks[0].text.trim();
  if(!name)name=blocks.find(b=>b.wordTitle)?.text?.toLowerCase().replace(/\b\p{L}/gu,c=>c.toUpperCase())||'';
  if (!name) name = String(fileName || 'Homebrew class').replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ').replace(/\b(revised|final|v\d+|levels?|\d+\s*-\s*\d+|\d+)\b/gi, '').replace(/\s+/g, ' ').trim();
  // Preserve every source line and table; no speculative numeric extraction for complex documents.
  def.sourceText=allText; def.reviewRequired=true;
  for(const f of def.features){
    const h=/^Level\s+(\d+)\s*\|\s*(Swift|Standard|Move|Full.round|Immediate|Free|Passive(?: reaction)?)([^\n]*)/im.exec(f.text);
    const simple=/^Level\s+(\d+);\s*(Swift|Standard|Move|Full.round|Immediate|Free) action,\s*(\d+)\s+([A-Z]{1,5})/im.exec(f.text);
    const explicit=/^Level\s+(\d+)[.;]/im.exec(f.text);
    if(h||simple){const a=h||simple;f.lvl=+a[1];f.action=a[2].toLowerCase().replace(/[^a-z]/g,'');const c=h?/\|\s*(\d+)\s+([A-Z]{1,5})\b/.exec(h[3]):[null,simple[3],simple[4]];f.cost=c?{amount:+c[1],abbr:c[2]}:null;f.oncePerRound=!!(h&&/once per round/i.test(h[3]));}
    else if(explicit&&!f.lvl)f.lvl=+explicit[1];
    f.requiresForm=/\[B\]/.test(f.name)?'Bankai':null;
    if(simple&&/no upkeep or duration limit/i.test(f.text)&&/Ends on dismissal/i.test(f.text))f.toggle=true;
    f.rankTables=(f.tables||[]).filter(t=>/^(level|lvl)$/i.test(t[0]?.[0]||'')&&t.slice(1).some(r=>/^\d+$/.test(r[0])));
    f.reviewRequired=true;
  }
  def.units={};for(const b of blocks.filter(b=>b.type==='table')){const h=b.rows[0];if(h.length>=2&&/^level$/i.test(h[0])&&/^1[A-Z]$/.test(h[1])){const unit=h[1].slice(1),ranges=[];for(const r of b.rows.slice(1))for(let i=0;i+1<r.length;i+=2){const lv=/^(\d+)(?:[–-](\d+))?$/.exec(r[i]),d=/^(\d+)d(\d+)$/i.exec(r[i+1]);if(lv&&d)ranges.push({min:+lv[1],max:+(lv[2]||lv[1]),n:+d[1],s:+d[2]});}if(ranges.length)def.units[unit]=ranges;}}
  def.weaponProgressions=[];
  for(const f of def.features){for(const t of f.rankTables||[]){const h=t[0];if(h.length===6&&/sealed \/ shikai/i.test(h[1])&&/^bankai$/i.test(h[2])&&/^enhancement$/i.test(h[3])&&/crit/i.test(h[4])&&/crit/i.test(h[5])&&/two.hand(?:ed)?/i.test(f.text)&&/slashing/i.test(f.text)){
    const ranks=t.slice(1).filter(r=>r.length===6&&/^\d+$/.test(r[0])&&/^\d+d\d+$/i.test(r[1])&&/^\+?\d+$/.test(r[3])).map(r=>({level:+r[0],baseDice:r[1],formDice:/^\d+d\d+$/i.test(r[2])?r[2]:null,enhancement:parseInt(r[3]),baseCrit:r[4],formCrit:r[5]}));
    if(ranks.length)def.weaponProgressions.push({name:f.name,form:'Bankai',twoHanded:true,damageType:'slashing',ranks});
  }}}
  def.resources=readProgressionResources(blocks,allText,def);
  def.dcRules=[]; for(const m of allText.matchAll(/([\p{L}][\p{L} ]{1,30}?) DC:\s*(\d+)\s*\+\s*class level\s*\+\s*(STR|DEX|CON|INT|WIS|CHA) modifier/gu))def.dcRules.push({name:m[1].trim(),base:+m[2],ability:m[3].toLowerCase()});
  return { name, def, notes: notes.join('\n\n'), levels: def.table.length ? def.table[def.table.length - 1].lvl : 0 };
}
// Strict recognizer for a documented step-based pool with explicit event limits.
// Unknown wording is retained as reference rather than silently turned into automation.
function readProgressionResources(blocks,text,def){
  const flat=text.replace(/\s+/g,' '),m=/([A-Z][\w ]{2,45}) \(Ex\) begins at (\d+), caps at (\d+) and is not spent\. Gain (\d+) from the first damaging sword hit per round, (\d+) the first time a hostile creature damages you that round, and (\d+) when a defensive sword feature prevents or counters an attack\. Maximum gain (\d+) per round\. Resets after one minute without hostile exchange or unconsciousness until level (\d+)/i.exec(flat);
  const step=/Per completed (\d+) ([A-Z]{1,5})\./.exec(flat);
  const tab=blocks.find(b=>b.type==='table'&&/^level\|? ?str\|? ?sword dmg\|? ?attack\|? ?dodge ac\|? ?saves\|? ?dr/i.test(b.rows[0].join(' ')));
  if(!m||!step||!tab||!tab.rows.slice(1).every(r=>r.length===7))return [];
  const ranges=tab.rows.slice(1).map(r=>{const lv=r[0].split(/[–-]/).map(Number),n=x=>Number(String(x).replace(/^\+/,''))||0;return {min:lv[0],max:lv[1]||lv[0],str:n(r[1]),damage:r[2],attack:n(r[3]),ac:n(r[4]),saves:n(r[5]),dr:n(r[6])};});
  if(!ranges.length||ranges.some(r=>!Number.isInteger(r.min)||r.min<1))return [];
  const prof=/([^|\n]+?) in all forms/i.exec(def.profs||'');const weapon=prof?prof[1].trim():'';
  const wound=/below (\d+)% HP at (\d+), \+(\d+) FS on first sword hit; below (\d+)% at (\d+), \+(\d+); at or below (\d+)% at (\d+), \+(\d+)/i.exec(flat);
  const rp=/([A-Z][\w ]{2,35}) \(Su\) ([A-Z]{1,5}) = (\d+) × level \+ INT modifier \+ (\d+) \+ development; fully restored after 8 hours of rest/i.exec(flat);
  const rt=blocks.find(b=>b.type==='table'&&/^level extra maximum rp recovery$/i.test(b.rows[0].join(' ')));
  const recovery=rp&&rt?{name:rp[1],abbr:rp[2],mult:+rp[3],base:+rp[4],ranks:rt.rows.slice(1).map(r=>({level:+r[0],extra:parseInt(r[1])||0,gain:parseInt(r[2])||0,unlimited:/unlimited/i.test(r[1])}))}:null;
  const resourceName=(/^([\p{L}][\p{L} ]{2,45}) \(Ex\) begins at /mu.exec(text)||[])[1]||m[1].trim();
  return [{name:resourceName,abbr:step[2],start:+m[2],max:+m[3],step:+step[1],roundCap:+m[7],permanentAt:+m[8],idleRounds:10,weapon,ranges,events:[{event:'sword',name:'Confirm damaging sword hit',amount:+m[4],once:true},{event:'damage',name:'Confirm hostile damage received',amount:+m[5],once:true},{event:'defense',name:'Confirm defensive sword prevention/counter',amount:+m[6],once:false},{event:'exchange',name:'Record hostile exchange (no gain)',amount:0,once:false},{event:'reset',name:'Confirm inactivity/unconsciousness reset',amount:0,once:false}],wounded:wound?[{hp:+wound[1]/100,level:+wound[2],gain:+wound[3]},{hp:+wound[4]/100,level:+wound[5],gain:+wound[6]},{hp:+wound[7]/100,level:+wound[8],gain:+wound[9],inclusive:true}]:[],recovery}];
}
const ClassDoc = (window.ClassDoc = { _build: build, _docxBlocks: docxBlocks, _textBlocks: textBlocks });
ClassDoc.read = async (file,onProgress=()=>{}) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!bytes.length) throw Error('The file is empty.');
  let blocks;
  if (/\.json$/i.test(file.name)) {
    const r=JSON.parse(new TextDecoder().decode(bytes));
    if(!r||typeof r.name!=='string'||!r.def||!Array.isArray(r.def.table)||!Array.isArray(r.def.features)||!r.def.table.length||r.def.table.some(row=>!Number.isInteger(row.lvl)||row.lvl<1)||new Set(r.def.table.map(row=>row.lvl)).size!==r.def.table.length)throw Error('Not a valid Pocket Gamemaster class definition.');
    return r;
  }
  if (/\.docx$/i.test(file.name)) blocks = await docxBlocks(bytes);
  else if (/\.pdf$/i.test(file.name)) {
    const data = await window.Importer._test.readPdf(bytes.buffer.slice(0), onProgress);
    try{blocks = textBlocks(data.pages.map((p) => p.layout || p.text).join('\n\f\n'));}finally{if(data.pdf?.destroy)await data.pdf.destroy();}
  } else if(/\.(txt|md)$/i.test(file.name)) blocks = textBlocks(new TextDecoder().decode(bytes)); else throw Error('Choose a DOCX, PDF, TXT, Markdown or class JSON file. For older .doc files, save as .docx in Word.');
  const chars=blocks.reduce((n,b)=>n+(b.type==='table'?b.rows.flat().join(' ').length:(b.text||'').length),0);
  if(chars<50)throw Error('No readable class text found. Image-only PDFs need OCR or an editable text/Word source.');
  const r=build(blocks,file.name);
  if(r.def.table.length&&r.def.table.some((row,i)=>row.lvl!==i+1||!/^[-+]?\d+(?:\s*\/\s*[-+]?\d+)*$/.test(row.bab)||![row.fort,row.ref,row.will].every(v=>/^[-+]?\d+$/.test(v))))throw Error('Class progression is incomplete or contains invalid numbers. Check the level, BAB and save columns.');
  if(!r.def.table.length)throw Error('No class progression table recognized. Use a class document with Level, BAB, Fort, Ref and Will columns or the prepared class JSON.');
  return r;
};
ClassDoc.pick = (opts = {}) => {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.docx,.pdf,.txt,.md,.json';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    window.UI.toast({ text: 'Reading ' + f.name + '…', kind: 'fade' });
    try { ClassDoc.confirm(await ClassDoc.read(f), opts); } catch (e) { console.error(e); window.UI.toast({ text: 'Couldn’t read that file', sub: String(e.message || e), kind: 'bad' }); }
  };
  inp.click();
};
ClassDoc.confirm = (res, opts = {}) => {
  const UI = window.UI, App = window.App, d = App.ch && App.ch.d35;
  const target = d ? (opts.replace != null ? d.classes[opts.replace] : d.classes.find(c=>nrm(c.name)===nrm(res.name))) : null;
  const oldLibrary=HB.list('classes').find(e=>nrm(e.name)===nrm(target&&!target.placeholder?target.name:res.name));
  const linked=!!(target&&oldLibrary&&window.LibraryRevisions.instances(App.allChars(),'classes',oldLibrary).some(x=>x.o===target));
  const name0 = target && !target.placeholder ? target.name : res.name;
  const def = res.def;
  const cols = [...new Set(def.table.flatMap((r) => Object.keys(r.cols || {})))];
  const body = '<label class="fld"><span>Class name</span><input class="in" id="cdN" value="' + esc(name0) + '"></label>' +
    '<div class="info-grid" style="grid-template-columns:repeat(4,1fr)"><div><small>Hit die</small><b> d' + def.hd + '</b></div><div><small>BAB</small><b> ' + def.babProg + '</b></div><div><small>Saves</small><b> ' + ['fort', 'ref', 'will'].map((s) => s.charAt(0).toUpperCase() + s.slice(1) + ' ' + def[s + 'Prog']).join(', ') + '</b></div><div><small>Skill points</small><b> ' + def.skillPts + ' + Int</b></div></div>' +
    '<p class="hint">Level table: ' + (def.table.length ? def.table.length + ' levels (1–' + res.levels + ')' : 'none found') + (cols.length ? ' · extra columns: ' + esc(cols.join(', ')) : '') + ' · ' + def.features.length + ' class features · ' + def.classSkills.length + ' class skills' + (def.wisAC ? ' · adds Wisdom to AC' : '') + '</p>' +
    '<p class="hint">Review before applying. Complex ability text and tables are preserved; unsupported effects remain manual. '+ (def.resources&&def.resources.length?'<b>Detected a structured progression resource: '+esc(def.resources.map(r=>r.name).join(', '))+'</b>. Qualifying combat events require player confirmation.':'Other resources require manual review.')+'</p>' +
    (target ? (linked?'<p class="hint">Approved document changes update linked characters; conflicting player edits require a choice.</p>':'<label class="check"><input type="checkbox" id="cdReplace"> Replace existing class progression and resource definitions (your ability edits remain)</label>')+'<p class="hint">This updates “' + esc(target.name) + '” (level ' + target.level + ') on ' + esc(App.ch.name) + '.</p>' : (d ? '<label class="fld"><span>Add it to ' + esc(App.ch.name) + ' at level</span><input class="in" id="cdL" type="number" min="0" value="1"><small class="hint">Enter your actual class level. 0 = just save it to your homebrew library</small></label>' : '')) +
    '<details open><summary>Imported features and actions</summary><p class="hint">Action controls spend the listed resource and action. Damage, targeting, reactions and conditions are manual unless configured in the ability editor.</p>'+def.features.map(f=>'<div class="s35-card"><b>'+esc(f.name)+'</b> · '+esc(f.lvl?'Level '+f.lvl:'Check unlock level')+' · '+esc(f.action||'Reference')+(f.cost?' · '+esc(f.cost.amount+' '+f.cost.abbr):'')+'<details><summary>Source text</summary><pre style="white-space:pre-wrap">'+esc(f.text)+'</pre></details></div>').join('')+'</details>'+
    (def.infusionSlots?'<p class="hint">Detected 20 infusion progression rows, capped at level 20, with Intelligence bonus slots.</p>':'')+(def.dailyPools?.length?'<p class="hint">Detected Enchantment XP: level-based capacity, refill on leveling and +60 on New Day (Dawn). Spending for crafting still requires manual confirmation.</p>':'')+'<details><summary>Original source tables ('+(def.sourceTables||[]).length+')</summary>'+(def.sourceTables||[]).map(t=>'<pre style="white-space:pre-wrap">'+esc(t.map(r=>r.join(' | ')).join('\n'))+'</pre>').join('')+'</details>'+'<details><summary>Class table mappings</summary>'+window.TableRules.render(def.table,def.columnRules||[],App.ch,esc)+'</details><p class="hint">The approved definition is also saved to your homebrew library.</p>';
  const m = UI.modal({ title: 'Read a class', icon: 'crown', body, footer: '<span class="grow"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="cdGo">Use this class</button>' });
  m.querySelector('#cdGo').onclick = () => {
    const name = m.querySelector('#cdN').value.trim() || res.name;
    const replace=!!m.querySelector('#cdReplace')?.checked;
    try{const mappings=window.TableRules.collect(m,def.table,App.ch);if(mappings.length){def.columnRules=mappings;def.explicitColumnMappings=true;}}catch(err){UI.toast({text:'Review table mappings',sub:err.message,kind:'warn'});return;}
    if(target&&replace&&target.def?.table?.length&&!def.table.length){UI.toast({text:'No progression table found; existing class not replaced',kind:'bad'});return;}
    const lvlIn = m.querySelector('#cdL'); const addLv = lvlIn ? Math.min(def.maxLevel||Infinity,Math.max(0, Math.floor(Number(lvlIn.value)||0))) : 0;
    const entry = { name, key: 'hb-' + E.slug(name), def, note: res.notes ? 'Extra tables from the class document:\n' + res.notes : '', aliases: [res.name].filter((x) => x && x !== name) };
    if(oldLibrary && (linked||!target) && nrm(name)===nrm(oldLibrary.name)){try{window.SourceStudio.commit([['classes',entry]],!target&&addLv&&d?()=>App.edit(ch=>{const c={id:E.uid('cl'),key:entry.key,name,level:addLv,homebrew:true,src:'library',def:E.clone(def),note:entry.note,side:ch.d35.flags.gestalt?'A':undefined};ch.d35.classes.push(c);window.LibraryRevisions.link('classes',c,entry);}):undefined);}catch(err){UI.toast({text:'Class update not saved',sub:err.message,kind:'warn'});}return;}
    HB.add('classes', entry);
    UI.closeModal();
    if (!d) { UI.toast({ text: name + ' saved to your homebrew library', kind: 'gold' }); return; }
    App.edit((ch) => {
      const dd = ch.d35;
      if (target) { const local=target.def||{};const merged=replace||target.placeholder?E.clone(def):Object.assign({},E.clone(def),E.clone(local),{features:[...(local.features||[]),...(def.features||[]).filter(f=>!(local.features||[]).some(x=>nrm(x.name)===nrm(f.name)))],sourceText:def.sourceText});Object.assign(target,{name,key:target.key||entry.key,homebrew:true,placeholder:false,src:'custom',def:merged,note:target.note||entry.note}); if(window.LibraryRevisions)target.libraryLink={id:window.LibraryRevisions.key('classes',entry.name),base:window.LibraryRevisions.fields('classes',entry)}; }
      else if (addLv) {const c={ id: E.uid('cl'), key: entry.key, name, level: addLv, homebrew: true, src: 'library', def: E.clone(def), note: entry.note, side: dd.flags.gestalt ? 'A' : undefined };dd.classes.push(c);if(window.LibraryRevisions)window.LibraryRevisions.link('classes',c,entry);}
      // same-named classes on this character pick up the new table too
      for (const c of dd.classes) if (c !== target && c.homebrew && c.placeholder && nrm(c.name) === nrm(name)) Object.assign(c, { def: E.clone(def), placeholder: false });
      // keep the sheet's totals; only what the new class doesn't explain stays as "From your sheet"
      if (window.Import35 && window.Import35.rebalance) window.Import35.rebalance(ch);
    });
    UI.toast({ text: name + (target ? ' is in place' : addLv ? ' added' : ' saved'), kind: 'gold', icon: 'crown', sub: def.features.length + ' features, ' + def.table.length + ' levels' });
  };
};
})();
