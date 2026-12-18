/* Corrections that also reach characters saved before them (their features carry copies of the old rules).
   Each one was checked against the 3.5 SRD after ChatGPT's audit of 0.3.7 flagged it. */
(function () {
  'use strict';
  const D = window.D35; if (!D || !D.sync) return;
  const fix = (ch) => {
    for (const f of ch.features || []) {
      const id = (f.origin && (f.origin.id || f.origin.srd)) || '', name = String(f.name || '');
      for (const m of f.mods || []) {
        // Divine Power, Tenser's Transformation: BAB from the unmodified BAB (the old formula fed on itself)
        if (m.t === 'bab' && m.v === 'max(0, @level - @bab)') m.v = 'max(0, @level - @bab.base)';
        // Haste: one extra attack per full attack, not stacking
        if (m.t === 'extra:*' && /\bhaste\b/i.test(name) && (!m.bt || m.bt === 'untyped')) m.bt = 'haste';
      }
      // Power Attack: unarmed strikes are light but still get the damage
      if ((/power-attack/.test(String(id)) || /^power attack$/i.test(name)) && (f.mods || []).some((m) => m.t === 'dmg:#light') && !(f.mods || []).some((m) => m.t === 'dmg:#unarmed'))
        f.mods.push({ t: 'dmg:#unarmed', v: '@n', bt: 'untyped', op: 'add', note: 'unarmed strikes still get it' });
    }
  };
  const sync = D.sync;
  // Size changes (3.5 Monster Manual, Table 4-2): growing or shrinking from your race's size changes Str, Dex, Con and natural armor.
  // Only for the Size override on the Progression page; spells such as Enlarge Person carry their own changes.
  const STEP = { // going UP from this size to the next one
    Fine: { str: 0, dex: -2, con: 0, na: 0 }, Diminutive: { str: 2, dex: -2, con: 0, na: 0 }, Tiny: { str: 4, dex: -2, con: 0, na: 0 },
    Small: { str: 4, dex: -2, con: 2, na: 0 }, Medium: { str: 8, dex: -2, con: 4, na: 2 }, Large: { str: 8, dex: -2, con: 4, na: 3 },
    Huge: { str: 8, dex: 0, con: 4, na: 4 }, Gargantuan: { str: 8, dex: 0, con: 4, na: 5 } };
  const sizeChange = (ch) => {
    const d = ch.d35; if (!d) return;
    const names = D.SIZES.map((x) => x.name);
    const from = D.size((d.race && d.race.size) || 'Medium').name, to = d.size ? D.size(d.size).name : from;
    let i = names.indexOf(from), j = names.indexOf(to);
    const tot = { str: 0, dex: 0, con: 0, na: 0 };
    if (i >= 0 && j >= 0 && i !== j && d.sizeAbil !== false) {
      if (j > i) for (let k = i; k < j; k++) { const st = STEP[names[k]]; for (const x in tot) tot[x] += st[x]; }
      else for (let k = i - 1; k >= j; k--) { const st = STEP[names[k]]; for (const x in tot) tot[x] -= st[x]; }
    }
    const idx = ch.features.findIndex((f) => f.id === 'sys_size_change');
    const mods = [];
    if (tot.str) mods.push({ t: 'str', v: String(tot.str), bt: 'size', op: 'add' });
    if (tot.dex) mods.push({ t: 'dex', v: String(tot.dex), bt: 'size', op: 'add' });
    if (tot.con) mods.push({ t: 'con', v: String(tot.con), bt: 'size', op: 'add' });
    if (tot.na) mods.push({ t: 'ac', v: String(tot.na), bt: 'natural', op: 'add', note: 'natural armor from size' });
    if (!mods.length) { if (idx >= 0) ch.features.splice(idx, 1); return; }
    const sz = D.size(to), sgn = (n) => (n > 0 ? '+' : '') + n;
    const desc = from + ' → ' + to + ' (3.5 size change): ' + [tot.str && 'Str ' + sgn(tot.str), tot.dex && 'Dex ' + sgn(tot.dex), tot.con && 'Con ' + sgn(tot.con), tot.na && 'natural armor ' + sgn(tot.na)].filter(Boolean).join(', ') + '. Space ' + sz.space + ', reach ' + sz.reach + ' ft (tall). Size modifiers to AC, attack, grapple and Hide apply separately.';
    const f = idx >= 0 ? ch.features[idx] : null;
    const want = { id: 'sys_size_change', name: 'Size change (' + to + ')', icon: 'upgrade', mode: 'passive', kind: 'feat', cat: 'Size', tags: ['size'], desc, mods, origin: { type: 'size', id: 'size-change' } };
    if (f) Object.assign(f, want); else ch.features.push(window.Engine.blankFeature(want));
  };
  // the player's edits to built attacks (extra damage dice, names, notes, costs) survive every rebuild
  const atkEdits = (ch, only) => {
    const ed = ch.atkEdits; if (!ed) return;
    for (const a of ch.attacks || []) {
      if(only&&!only(a))continue;const ov = ed[a.id]; if (!ov || a._edited === JSON.stringify(ov) + JSON.stringify(a.dice.length)) continue;
      if (ov.dice) a.dice = JSON.parse(JSON.stringify(ov.dice));
      else if (ov.extraDice && ov.extraDice.length) { const extra = JSON.parse(JSON.stringify(ov.extraDice)); const has = a.dice.slice(-extra.length); if (JSON.stringify(has) !== JSON.stringify(extra)) a.dice = a.dice.concat(extra); }
      Object.assign(a, JSON.parse(JSON.stringify(ov.fields || {})));
    }
    for (const a of ch.attacks || []) { const t = (a.dice || []).filter((x) => x && x.temp); const base = String(a.note || '').replace(/\s*⏳ Temporary:[^\n]*$/, ''); a.note = t.length ? (base ? base + ' ' : '') + '⏳ Temporary: ' + t.map((x) => '+' + x.d + ' (' + lasts(Number(x.left) || 0) + ' left)').join(', ') : base; }
  };
  // temporary damage dice count down with rounds and passing time, then drop off
  const lasts = (r) => (r >= 600 && r % 600 === 0 ? r / 600 + ' h' : r >= 10 && r % 10 === 0 ? r / 10 + ' min' : r + ' rd');
  const tick = (ch, rounds, events) => {
    if (!ch || !(rounds > 0)) return;
    const gone = [];
    const step = (list, owner) => { if (!Array.isArray(list)) return list; return list.filter((x) => { if (!x || !x.temp) return true; x.left = (Number(x.left) || 0) - rounds; if (x.left > 0) return true; gone.push(x.d + ' on ' + owner); return false; }); };
    for (const a of ch.attacks || []) if (!/^atk_/.test(a.id || '')) a.dice = step(a.dice, a.name);
    for (const [id, ov] of Object.entries(ch.atkEdits || {})) { const a = (ch.attacks || []).find((x) => x.id === id), nm = (ov.fields && ov.fields.name) || (a && a.name) || 'an attack'; if (ov.extraDice) ov.extraDice = step(ov.extraDice, nm); if (ov.dice) ov.dice = step(ov.dice, nm);
      if (a) a.dice = a.dice.filter((x) => !x || !x.temp || (ov.extraDice || ov.dice || []).includes(x) || (ov.extraDice || ov.dice || []).some((y) => y.d === x.d && y.temp && y.left > 0)); }
    if (gone.length && events) events.push({ type: 'toast', text: 'Temporary dice ended', sub: gone.join(', '), kind: 'fade' });
  };
  window.TempDice = { tick, lasts };
  // Fighting Spirit: say exactly what changed whenever you cross a 10-FS threshold
  const EN = window.Engine;
  if (EN && EN.adjustPool && !EN._fsNotify) {
    EN._fsNotify = true;
    const ap = EN.adjustPool;
    EN.adjustPool = function (ch, pid, delta, events) {
      const p = ch && (ch.pools || []).find((x) => x.id === pid), tab = p && p.progression && p.progression.fightingSpiritTables;
      const before = p ? Number(p.cur) || 0 : 0;
      const r = ap.apply(this, arguments);
      try {
        if (tab && events && Math.floor(before / 10) !== Math.floor((Number(p.cur) || 0) / 10)) {
          const lv = p.progression.level, band = tab.find((b) => lv >= b.min && lv <= b.max) || tab[tab.length - 1];
          const row = (fs) => band.rows.filter((x) => x.fs <= fs).at(-1) || band.rows[0];
          const a = row(before), b = row(Number(p.cur) || 0), sg = (n) => (n > 0 ? '+' : '') + n, ch2 = [];
          if (a.str !== b.str) ch2.push('STR ' + sg(a.str || 0) + ' → ' + sg(b.str || 0));
          if (a.damage !== b.damage) ch2.push('sword damage ' + (a.damage === '0' ? '—' : a.damage) + ' → ' + (b.damage === '0' ? '—' : b.damage));
          if (a.attack !== b.attack) ch2.push('attack ' + sg(a.attack || 0) + ' → ' + sg(b.attack || 0));
          if (a.ac !== b.ac) ch2.push('dodge AC ' + sg(a.ac || 0) + ' → ' + sg(b.ac || 0));
          if (a.saves !== b.saves) ch2.push('saves ' + sg(a.saves || 0) + ' → ' + sg(b.saves || 0));
          if (a.dr !== b.dr) ch2.push('FS DR ' + (a.dr || 0) + '/— → ' + (b.dr || 0) + '/—');
          if (ch2.length) events.push({ type: 'toast', text: 'Fighting Spirit ' + b.fs + (Number(p.cur) > before ? ' — stronger!' : ''), sub: ch2.join(' · '), kind: 'gold' });
        }
      } catch (e) { /* never block a pool change */ }
      return r;
    };
  }
  const E = window.Engine;
  if (E && E.nextRound) { const nr = E.nextRound; E.nextRound = function (ch, events) { const r = nr.apply(this, arguments); try { tick(ch, 1, events); } catch (e) { console.warn('temp dice', e); } return r; }; }
  if (E && E.passTime) { const pt = E.passTime; E.passTime = function (ch, rounds, events) { const r = pt.apply(this, arguments); try { tick(ch, Number(rounds) || 0, events); } catch (e) { console.warn('temp dice', e); } return r; }; }
  const jackAttacks=ch=>{const item=ch.d35&&D.equipped(ch.d35).find(i=>i.srdId==='campaign-jack-fullblade'&&i.weapon);if(!item)return;const a=ch.attacks.find(x=>x.id==='atk_'+item.id);if(!a)return;
    // Canonical ability modifiers, including old imported Weapon Finesse features. Do not erase other custom edits.
    if(ch.features.some(f=>!f.off&&(f.origin?.id==='weapon-finesse'||E.tagSlug(f.name)==='weapon-finesse')))a.stat='finesse';
    if(!/@dex\.mod/.test(a.flat||''))a.flat='floor(@dex.mod*1.5)'+(item.dmgMisc?' + '+item.dmgMisc:'');
    for(const [id,name,type,reach] of [['horizontal','Horizontal Slash','slashing','1/3 current movement speed'],['vertical','Vertical Slash','slashing','2/3 current movement speed; 3 ft. line'],['thrust','Thrusting Stab','piercing','Full current movement speed']]){const fid='sys_jack_'+id;if(!ch.features.some(f=>f.id===fid))continue;const t=E.clone(a);Object.assign(t,{id:'atk_jack_'+id,fid,name,count:'1',iter:'0',noExtra:true,sys:true,reach,note:'Normal Fullblade damage + 2d6 + DEX modifier; extra technique damage does not multiply. Choose targets and resolve movement manually.',tags:[...(a.tags||[]),'technique','fullblade'],jackTechnique:true});t.dice=(t.dice||[]).map((d,i)=>i===0?{...d,type}:d);t.dice.push({d:'2d6',type,nocrit:true});ch.attacks.push(t);}
  };
  D.sync = function (ch) { try { if (ch) fix(ch); } catch (e) { /* never block a sync */ } const r = sync.apply(this, arguments); try { if (ch) sizeChange(ch); } catch (e) { console.warn('size change', e); } try { if (ch) { atkEdits(ch); jackAttacks(ch); atkEdits(ch,a=>a.jackTechnique); for(const a of ch.attacks.filter(x=>x.jackTechnique)){a.fid='sys_jack_'+a.id.slice('atk_jack_'.length);a.count='1';a.noExtra=true;} } } catch (e) { console.warn('attack edits', e); } return r; };
})();
