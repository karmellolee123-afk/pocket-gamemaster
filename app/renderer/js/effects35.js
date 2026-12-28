/* What things DO in 3.5: feats, class features, race traits, items, buff spells, conditions and tactics,
   written as engine modifiers. Used when a sheet is imported (auto-add), when something is picked from the SRD,
   and by D35.sync for everything that comes from race, classes, gear, boons and injuries. */
(function () {
'use strict';
const E = window.Engine, D = window.D35;
const FX = (window.FX35 = {});
const num = E.num;
const m = (t, v, bt, o) => Object.assign({ t, v: String(v), bt: bt || 'untyped', op: 'add' }, o || {});
const sit = (t, v, bt, note) => m(t, v, bt, { sit: true, note: note || '' });
const atk = (v, bt, o) => [m('#attack', v, bt, o), m('hit:*', v, bt, o)];
const sk = (name) => 'sk_' + E.slug(name);
const two = (a, b, v = 2, bt = 'untyped') => [m(sk(a), v, bt), m(sk(b), v, bt)];
const wtag = (choice) => 'w-' + E.slug(String(choice || '').replace(/\s*\(.*\)/, '')).replace(/_/g, '-');
FX.wtag = wtag;
const choiceSkill = (c) => { const s = String(c || '').trim(); if (!s) return null; const par = /^(.+?)\s*\((.+)\)$/.exec(s); return par ? sk(par[1] + ' ' + par[2]) : sk(s); };
const school = (c) => { const s = String(c || '').toLowerCase(); return D.SCHOOLS.find((x) => s.includes(x)) || null; };

/* ---------- feats (SRD id → what it does) ---------- */
const F = {};
F['acrobatic'] = () => ({ mods: two('Jump', 'Tumble') });
F['agile'] = () => ({ mods: two('Balance', 'Escape Artist') });
F['alertness'] = () => ({ mods: two('Listen', 'Spot') });
F['animal-affinity'] = () => ({ mods: two('Handle Animal', 'Ride') });
F['athletic'] = () => ({ mods: two('Climb', 'Swim') });
F['deceitful'] = () => ({ mods: two('Disguise', 'Forgery') });
F['deft-hands'] = () => ({ mods: two('Sleight of Hand', 'Use Rope') });
F['diligent'] = () => ({ mods: two('Appraise', 'Decipher Script') });
F['investigator'] = () => ({ mods: two('Gather Information', 'Search') });
F['magical-aptitude'] = () => ({ mods: two('Spellcraft', 'Use Magic Device') });
F['negotiator'] = () => ({ mods: two('Diplomacy', 'Sense Motive') });
F['nimble-fingers'] = () => ({ mods: two('Disable Device', 'Open Lock') });
F['persuasive'] = () => ({ mods: two('Bluff', 'Intimidate') });
F['self-sufficient'] = () => ({ mods: two('Heal', 'Survival') });
F['stealthy'] = () => ({ mods: two('Hide', 'Move Silently') });
F['great-fortitude'] = () => ({ mods: [m('fort', 2)] });
F['iron-will'] = () => ({ mods: [m('will', 2)] });
F['lightning-reflexes'] = () => ({ mods: [m('ref', 2)] });
F['improved-initiative'] = () => ({ mods: [m('init', 4, 'untyped', { stk: false })], overlap: 'init-feat' });
F['improved-toughness'] = () => ({mods:[m('max:hp','@hd','untyped',{note:'PGM Improved Toughness'})]});
F['psionic-body'] = () => ({mods:[m('max:hp',2,'untyped',{note:'PGM Psionic Body'})]});
F['improved-flight'] = () => ({flags:{improvedFlight:true}});
F['sup-feat-clever-wrestling'] = F['clever-wrestling'] = () => ({flags:{cleverWrestling:true}});
F['toughness'] = () => ({ mods: [m('max:hp', 3)], multi: true });
F['dodge'] = () => ({ mods: [m('ac', 1, 'dodge', { note: 'against the opponent you pick' })] });
F['mobility'] = () => ({ mods: [sit('ac', 4, 'dodge', 'against attacks of opportunity from moving')] });
F['combat-expertise'] = () => ({ mode: 'toggle', icon: 'shield-reflect', action: 'free', param: { label: 'Points of attack to trade', min: '1', max: 'min(5, max(1, @bab))', step: '1', def: '1' }, mods: [...atk('-@n'), m('ac', '@n', 'dodge')], dur: { v: '1', u: 'rounds' } });
F['power-attack'] = () => ({ mode: 'toggle', icon: 'hammer-drop', action: 'free', param: { label: 'Attack penalty', min: '1', max: 'max(1, @bab)', step: '1', def: '1' },
  mods: [m('hit:#melee', '-@n'), m('melee', '-@n'), m('dmg:#melee', '@n', 'untyped', { note: 'one-handed' }), m('dmg:#two-handed', '@n', 'untyped', { note: 'two-handed: double' }), m('dmg:#light', '-@n', 'untyped', { note: 'not on light weapons' }), m('dmg:#unarmed', '@n', 'untyped', { note: 'unarmed strikes still get it' })], desc2: 'Two-handed attacks get double the bonus; light weapons (except unarmed and natural attacks) get none.' });
F['point-blank-shot'] = () => ({ mode: 'toggle', icon: 'bullseye', action: 'free', mods: [m('hit:#ranged', 1), m('dmg:#ranged', 1), m('ranged', 1)], desc2: 'Within 30 ft.' });
F['rapid-shot'] = () => ({ mode: 'toggle', icon: 'arrow-flights', action: 'free', mods: [m('hit:#ranged', -2), m('ranged', -2), m('extra:#ranged', 1)], desc2: 'Full attack only.' });
F['weapon-focus'] = (c) => ({ mods: [m('hit:#' + wtag(c), 1)], multi: true, needsChoice: 'weapon' });
F['greater-weapon-focus'] = (c) => ({ mods: [m('hit:#' + wtag(c), 1)], multi: true, needsChoice: 'weapon' });
F['weapon-specialization'] = (c) => ({ mods: [m('dmg:#' + wtag(c), 2)], multi: true, needsChoice: 'weapon' });
F['greater-weapon-specialization'] = (c) => ({ mods: [m('dmg:#' + wtag(c), 2)], multi: true, needsChoice: 'weapon' });
F['epic-weapon-focus'] = (c) => ({ mods: [m('hit:#' + wtag(c), 2)], multi: true, needsChoice: 'weapon' });
F['epic-weapon-specialization'] = (c) => ({ mods: [m('dmg:#' + wtag(c), 4)], multi: true, needsChoice: 'weapon' });
F['improved-critical'] = (c) => ({ flags: { impCrit: wtag(c) }, multi: true, needsChoice: 'weapon' });
F['weapon-finesse'] = () => ({ flags: { finesse: true } });
F['improved-unarmed-strike'] = () => ({ flags: { ius: true } });
F['improved-grapple'] = () => ({ mods: [m('grapple', 4)] });
F['improved-bull-rush'] = () => ({ mods: [sit('#str-check', 4, 'untyped', 'bull rush')] });
F['improved-overrun'] = () => ({ mods: [sit('#str-check', 4, 'untyped', 'overrun')] });
F['improved-sunder'] = () => ({ mods: [sit('hit:*', 4, 'untyped', 'to sunder')] });
F['improved-trip'] = () => ({ mods: [sit('#str-check', 4, 'untyped', 'to trip')] });
F['improved-disarm'] = () => ({ mods: [sit('hit:*', 4, 'untyped', 'to disarm')] });
F['skill-focus'] = (c) => ({ mods: choiceSkill(c) ? [m(choiceSkill(c), 3)] : [], multi: true, needsChoice: 'skill' });
F['epic-skill-focus'] = (c) => ({ mods: choiceSkill(c) ? [m(choiceSkill(c), 10)] : [], multi: true, needsChoice: 'skill' });
F['spell-focus'] = (c) => ({ mods: school(c) ? [m('dc_' + school(c), 1)] : [], multi: true, needsChoice: 'school' });
F['greater-spell-focus'] = (c) => ({ mods: school(c) ? [m('dc_' + school(c), 1)] : [], multi: true, needsChoice: 'school' });
F['spell-penetration'] = () => ({ mods: [m('clsr', 2)] });
F['greater-spell-penetration'] = () => ({ mods: [m('clsr', 2)] });
F['combat-casting'] = () => ({ mods: [sit(sk('Concentration'), 4, 'untyped', 'casting defensively or while grappling')] });
F['endurance'] = () => ({ mods: [sit(sk('Swim'), 4, 'untyped', 'to resist nonlethal damage'), sit('fort', 4, 'untyped', 'vs. starvation, thirst, heat, cold, forced march, holding breath')] });
F['extra-turning'] = () => ({ mods: [m('turn_extra', 4)], multi: true });
F['combat-reflexes'] = () => ({ mods: [m('act:aoo', 'max(0, @dex.mod)')] });
F['improved-combat-reflexes'] = () => ({ mods: [m('act:aoo', 99)] });
F['two-weapon-fighting'] = () => ({ flags: { twf: 1 } });
F['improved-two-weapon-fighting'] = () => ({ flags: { itwf: 1 } });
F['greater-two-weapon-fighting'] = () => ({ flags: { gtwf: 1 } });
F['two-weapon-defense'] = () => ({ flags: { twd: 1 } });
F['multiattack'] = () => ({ flags: { multiattack: 1 } });
F['run'] = () => ({ flags: { run5: 1 } });
F['diehard'] = () => ({ flags: { diehard: 1 } });
F['armor-proficiency-light'] = () => ({ flags: { profLight: 1 } });
F['armor-proficiency-medium'] = () => ({ flags: { profMedium: 1 } });
F['armor-proficiency-heavy'] = () => ({ flags: { profHeavy: 1 } });
F['shield-proficiency'] = () => ({ flags: { profShield: 1 } });
F['tower-shield-proficiency'] = () => ({ flags: { profTower: 1 } });
F['natural-spell'] = () => ({});
F['stunning-fist'] = () => ({ mode: 'action', icon: 'fist', uses: { max: 'max(1, @monklevel + floor((@level - @monklevel)/4))', per: 'dawn' }, desc2: 'Uses per day: 1 per 4 character levels, but monks get 1 per monk level (plus 1 per 4 levels of other classes). Fort DC = 10 + ½ your character level + Wis modifier, or stunned 1 round.', save: { kind: 'fort', dc: '10 + floor(@level/2) + @wis.mod' } });
// epic feats
F['epic-toughness'] = () => ({ mods: [m('max:hp', 20)], multi: true });
F['epic-prowess'] = () => ({ mods: [...atk(1)], multi: true });
F['epic-fortitude'] = () => ({ mods: [m('fort', 4)] });
F['epic-reflexes'] = () => ({ mods: [m('ref', 4)] });
F['epic-will'] = () => ({ mods: [m('will', 4)] });
F['superior-initiative'] = () => ({ mods: [m('init', 8, 'untyped', { note: 'overlaps Improved Initiative' })], overlap: 'init-feat' });
F['epic-speed'] = () => ({ mods: [m('speed', 30, 'untyped', { cond: '!@medarmor && !@heavy', note: 'medium armor or lighter, not a heavy load' })] });
F['armor-skin'] = () => ({ mods: [m('ac', 1, 'untyped', { note: 'natural armor (stacks)' }), m('ac', 0, 'natural')], multi: true });
F['improved-spell-resistance'] = () => ({ mods: [m('sr', 2)], multi: true });
F['fast-healing'] = () => ({ adds: { fastHealing: 3 }, multi: true });
F['damage-reduction'] = () => ({ adds: { dr: [{ amt: 3, by: '—' }] }, multi: true });
F['energy-resistance'] = (c) => ({ adds: { er: [{ type: (c || 'fire').toLowerCase(), amt: 10 }] }, multi: true, needsChoice: 'energy' });
for (const a of D.ABIL) F['great-' + D.ABIL_NAME[a].toLowerCase()] = () => ({ abilInc: a, multi: true });
F['blinding-speed'] = () => ({ mode: 'toggle', icon: 'run', action: 'free', dur: { v: '5', u: 'rounds' }, uses: { max: '5', per: 'dawn' }, mods: hasteMods() });
F['epic-dodge'] = () => ({});
F['overwhelming-critical'] = () => ({});
F['improved-spell-capacity'] = () => ({ multi: true });
F['perfect-health'] = () => ({ adds: { immune: ['disease', 'poison (DC 25 or less)'] } });
function hasteMods() { return [...atk(1), m('ac', 1, 'dodge'), m('ref', 1, 'dodge'), m('speed', 'min(30, @land.base)', 'enhancement', { note: 'max +30 or twice your speed' }), m('extra:*', 1, 'haste', { note: 'full attack' })]; }

// User-supplied mythic feat modifiers; all other effects require manual resolution.
F["mythic-homebrew-13"] = () => ({ mods: [m("clsr", 4)] });
F["mythic-homebrew-25"] = () => ({ mods: [m("max:hp", 30)] });
F["mythic-homebrew-31"] = () => ({ mods: [m("fort", 6)] });
F["mythic-homebrew-37"] = () => ({ mods: [m("init", 4)] });
F["mythic-homebrew-116"] = () => ({ mods: [m("init", 4)] });
F["mythic-homebrew-829"] = () => ({ mods: [m("ref", 6)] });
F["mythic-homebrew-844"] = () => ({ mods: [m("clsr", 6)] });
F["mythic-homebrew-874"] = () => ({ mods: [m("clsr", 8)] });
FX.FEATS = F;
// metamagic: level adjustment for each feat
FX.METAMAGIC = { 'empower-spell': 2, 'enlarge-spell': 1, 'extend-spell': 1, 'heighten-spell': 0, 'maximize-spell': 3, 'quicken-spell': 4, 'silent-spell': 1, 'still-spell': 1, 'widen-spell': 3,
  'intensify-spell': 7, 'enhance-spell': 4, 'automatic-quicken-spell': 0, 'automatic-silent-spell': 0, 'automatic-still-spell': 0 };

/* ---------- buff spells you cast on yourself (SRD id → effect) ---------- */
const BUFF = {};
const abilBuff = (a) => ({ mods: [m(a, 4, 'enhancement')], dur: { v: '@level', u: 'minutes' } });
Object.assign(BUFF, { 'bulls-strength': abilBuff('str'), 'cats-grace': abilBuff('dex'), 'bears-endurance': abilBuff('con'), 'foxs-cunning': abilBuff('int'), 'owls-wisdom': abilBuff('wis'), 'eagles-splendor': abilBuff('cha') });
for (const [k, a] of [['bulls-strength-mass', 'str'], ['cats-grace-mass', 'dex'], ['bears-endurance-mass', 'con'], ['foxs-cunning-mass', 'int'], ['owls-wisdom-mass', 'wis'], ['eagles-splendor-mass', 'cha']]) BUFF[k] = abilBuff(a);
Object.assign(BUFF, {
  'bless': { mods: [...atk(1, 'morale'), sit('#save', 1, 'morale', 'vs. fear')], dur: { v: '@level', u: 'minutes' } },
  'prayer': { mods: [...atk(1, 'luck'), m('dmg:*', 1, 'luck'), m('#save', 1, 'luck'), m('#skill', 1, 'luck')], dur: { v: '@level', u: 'rounds' } },
  'haste': { mods: hasteMods(), dur: { v: '@level', u: 'rounds' } },
  'slow': { mods: [...atk(-1), m('ac', -1), m('ref', -1), m('speed', '0.5', 'untyped', { op: 'mul' })], dur: { v: '@level', u: 'rounds' }, cond: true },
  'mage-armor': { mods: [m('ac', 4, 'armor')], dur: { v: '@level', u: 'hours' } },
  'shield': { mods: [m('ac', 4, 'shield')], dur: { v: '@level', u: 'minutes' } },
  'shield-of-faith': { mods: [m('ac', 'min(5, 2 + floor(@level/6))', 'deflection')], dur: { v: '@level', u: 'minutes' } },
  'barkskin': { mods: [m('ac', 'clamp(2 + floor((@level-3)/3), 2, 5)', 'natural')], dur: { v: '10*@level', u: 'minutes' } },
  'heroism': { mods: [...atk(2, 'morale'), m('#save', 2, 'morale'), m('#skill', 2, 'morale')], dur: { v: '10*@level', u: 'minutes' } },
  'heroism-greater': { mods: [...atk(4, 'morale'), m('#save', 4, 'morale'), m('#skill', 4, 'morale')], dur: { v: '@level', u: 'minutes' }, tempHp: '@level' },
  'good-hope': { mods: [...atk(2, 'morale'), m('dmg:*', 2, 'morale'), m('#save', 2, 'morale'), m('#skill', 2, 'morale')], dur: { v: '@level', u: 'minutes' } },
  'aid': { mods: [...atk(1, 'morale'), sit('#save', 1, 'morale', 'vs. fear')], dur: { v: '@level', u: 'minutes' }, tempHp: '1d8 + min(10, @level)' },
  'resistance': { mods: [m('#save', 1, 'resistance')], dur: { v: '1', u: 'minutes' } },
  'guidance': { mods: [m('#skill', 1, 'competence', { note: 'one attack, save or check' })], dur: { v: '1', u: 'minutes' } },
  'divine-favor': { mods: [...atk('max(1, min(3, floor(@level/3)))', 'luck'), m('dmg:*', 'max(1, min(3, floor(@level/3)))', 'luck')], dur: { v: '1', u: 'minutes' } },
  'divine-power': { mods: [m('str', 6, 'enhancement'), m('bab', 'max(0, @level - @bab.base)', 'untyped', { note: 'BAB equals your character level' })], dur: { v: '@level', u: 'rounds' }, tempHp: '@level' },
  'enlarge-person': { mods: [m('str', 2, 'size'), m('dex', -2, 'size'), ...atk(-1, 'size'), m('ac', -1, 'size')], dur: { v: '@level', u: 'minutes' }, size: 1 },
  'reduce-person': { mods: [m('str', -2, 'size'), m('dex', 2, 'size'), ...atk(1, 'size'), m('ac', 1, 'size')], dur: { v: '@level', u: 'minutes' }, size: -1 },
  'rage': { mods: [m('str', 2, 'morale'), m('con', 2, 'morale'), m('will', 1, 'morale'), m('ac', -2)], dur: { v: '@level', u: 'rounds' } },
  'protection-from-evil': { mods: [sit('ac', 2, 'deflection', 'vs. evil'), sit('#save', 2, 'resistance', 'vs. evil')], dur: { v: '@level', u: 'minutes' } },
  'protection-from-good': { mods: [sit('ac', 2, 'deflection', 'vs. good'), sit('#save', 2, 'resistance', 'vs. good')], dur: { v: '@level', u: 'minutes' } },
  'protection-from-chaos': { mods: [sit('ac', 2, 'deflection', 'vs. chaos'), sit('#save', 2, 'resistance', 'vs. chaos')], dur: { v: '@level', u: 'minutes' } },
  'protection-from-law': { mods: [sit('ac', 2, 'deflection', 'vs. law'), sit('#save', 2, 'resistance', 'vs. law')], dur: { v: '@level', u: 'minutes' } },
  'magic-vestment': { mods: [m('ac', 'max(1, min(5, floor(@level/4)))', 'enhancement', { note: 'to armor or shield' })], dur: { v: '@level', u: 'hours' } },
  'magic-weapon': { mods: [m('hit:#weapon', 1, 'enhancement'), m('dmg:#weapon', 1, 'enhancement')], dur: { v: '@level', u: 'minutes' } },
  'magic-weapon-greater': { mods: [m('hit:#weapon', 'max(1, min(5, floor(@level/4)))', 'enhancement'), m('dmg:#weapon', 'max(1, min(5, floor(@level/4)))', 'enhancement')], dur: { v: '@level', u: 'hours' } },
  'stoneskin': { mods: [], adds: { dr: [{ amt: 10, by: 'adamantine' }] }, dur: { v: '10*@level', u: 'minutes' } },
  'fly': { mods: [m('fly', 60, 'enhancement')], dur: { v: '@level', u: 'minutes' }, flyMan: 'good' },
  'spider-climb': { mods: [m('climb', 20, 'enhancement')], dur: { v: '10*@level', u: 'minutes' } },
  'expeditious-retreat': { mods: [m('speed', 30, 'enhancement')], dur: { v: '@level', u: 'minutes' } },
  'longstrider': { mods: [m('speed', 10, 'enhancement')], dur: { v: '@level', u: 'hours' } },
  'cats-grace-greater': abilBuff('dex'),
  'tensers-transformation': { mods: [m('str', 4, 'enhancement'), m('dex', 4, 'enhancement'), m('con', 4, 'enhancement'), m('ac', 4, 'natural'), m('fort', 5, 'competence'), m('bab', 'max(0, @level - @bab.base)')], dur: { v: '@level', u: 'rounds' } },
  'righteous-might': { mods: [m('str', 4, 'size'), m('con', 4, 'size'), m('ac', 2, 'enhancement', { note: 'natural armor' }), ...atk(-1, 'size'), m('ac', -1, 'size')], dur: { v: '@level', u: 'rounds' }, size: 1 },
  'foresight': { mods: [m('ac', 2, 'insight'), m('ref', 2, 'insight')], dur: { v: '10*@level', u: 'minutes' } },
  'mind-blank': { mods: [], adds: { immune: ['mind-affecting', 'divination'] }, dur: { v: '24', u: 'hours' } },
  'death-ward': { mods: [], adds: { immune: ['death spells', 'energy drain', 'negative energy'] }, dur: { v: '@level', u: 'minutes' } },
  'freedom-of-movement': { mods: [], dur: { v: '10*@level', u: 'minutes' } },
  'blur': { mods: [], dur: { v: '@level', u: 'minutes' }, note: '20% miss chance against you' },
  'displacement': { mods: [], dur: { v: '@level', u: 'rounds' }, note: '50% miss chance against you' },
  'invisibility': { mods: [m('hit:*', 2, 'untyped', { note: 'vs. foes who can’t see you' })], dur: { v: '@level', u: 'minutes' } },
  'resist-energy': { mods: [], adds: { er: [{ type: 'one energy', amt: 10 }] }, dur: { v: '10*@level', u: 'minutes' } },
});
FX.BUFFS = BUFF;

/* ---------- conditions (SRD) ---------- */
// Losing your Dex bonus to AC: each condition only raises a flag, and the AC maths (d35.js) takes the bonus away once,
// whatever number of conditions are on. Uncanny dodge only protects against being flat-footed (SRD), not blinded,
// stunned, pinned or cowering. `other` are the condition's other AC changes; Touch and Flat-Footed AC pick them up.
const loseDex = (uncannyKeeps, other = []) => [m(uncannyKeeps ? 'nodexff' : 'nodex', 1, 'untyped', { note: 'Dex bonus to AC lost' }), ...other];
const C = (id, name, icon, desc, mods, o) => Object.assign({ id, name, icon, desc, mods: mods || [] }, o || {});
FX.CONDITIONS = [
  C('blinded', 'Blinded', 'blindfold', '−2 AC, lose Dex bonus to AC, −4 on most Str- and Dex-based skills and opposed Spot checks; everything has total concealment (50% miss chance). Moves at half speed.', [...loseDex(false, [m('ac', -2)]), m('#skill-str', -4), m('#skill-dex', -4)]),
  C('confused', 'Confused', 'surprised', 'Acts randomly (d%: 01–10 attack the caster, 11–20 act normally, 21–50 babble, 51–70 flee, 71–100 attack the nearest creature).'),
  C('cowering', 'Cowering', 'terror', 'Frozen in fear and can take no actions. −2 AC and loses Dex bonus to AC.', loseDex(false, [m('ac', -2)])),
  C('dazed', 'Dazed', 'sleepy', 'Can take no actions, but has no penalty to AC.', [], { dur: { v: '1', u: 'rounds' } }),
  C('dazzled', 'Dazzled', 'sunbeams', '−1 on attack rolls, Search checks and Spot checks.', [...atk(-1), m(sk('Search'), -1), m(sk('Spot'), -1)]),
  C('deafened', 'Deafened', 'hearing-disabled', '−4 on initiative, automatically fails Listen checks, 20% chance of spell failure with verbal components.', [m('init', -4)]),
  C('disabled', 'Disabled', 'falling', 'At 0 HP: a single move or standard action each round; a standard action deals 1 damage afterwards.'),
  C('dying', 'Dying', 'death-skull', 'From −1 to −9 HP: unconscious, loses 1 HP a round; 10% chance each round to become stable. Dead at −10.'),
  C('stable', 'Stable', 'heart-plus', 'Unconscious but no longer losing HP.'),
  C('entangled', 'Entangled', 'thorny-vine', '−2 on attack rolls, −4 Dex, moves at half speed, can’t run or charge; casting needs Concentration (DC 15 + spell level).', [...atk(-2), m('dex', -4), m('speed', '0.5', 'untyped', { op: 'mul' })]),
  C('exhausted', 'Exhausted', 'falling', '−6 Str and Dex, half speed. An hour of rest makes you Fatigued.', [m('str', -6), m('dex', -6), m('speed', '0.5', 'untyped', { op: 'mul' })]),
  C('fatigued', 'Fatigued', 'snail', '−2 Str and Dex; can’t run or charge. Becoming fatigued again makes you Exhausted.', [m('str', -2), m('dex', -2)], { ladder: 'exhausted' }),
  C('fascinated', 'Fascinated', 'sunbeams', 'Stands or sits quietly, taking no actions. −4 on skill checks made as reactions (like Spot and Listen).', [sit('#skill', -4, 'untyped', 'reactions')]),
  C('flat-footed', 'Flat-footed', 'surprised', 'Loses Dex bonus to AC and can’t make attacks of opportunity.', loseDex(true)),
  C('frightened', 'Frightened', 'terror', 'Flees from the source. −2 on attacks, saves, skill checks and ability checks. More fear makes you Panicked.', [...atk(-2), m('#save', -2), m('#skill', -2)], { ladder: 'panicked' }),
  C('grappling', 'Grappling', 'crossed-chains', 'No threatened squares; lose Dex bonus to AC against anyone you aren’t grappling. Only light weapons, unarmed strikes and natural attacks; no two-handed weapons.'),
  C('pinned', 'Pinned', 'crossed-chains', 'Held immobile (but not helpless) for 1 round; lose Dex bonus to AC and opponents other than the pinner get +4 to hit you.', loseDex(false, [m('ac', -4, 'untyped', { sit: true, note: 'vs. anyone but the pinner' })])),
  C('helpless', 'Helpless', 'chained-heart', 'Dex counts as 0 (−5 AC). Melee attacks against you get +4; you can be hit by a coup de grace.', [m('dex', '0', 'untyped', { op: 'set' })]),
  C('invisible', 'Invisible', 'invisible', '+2 on attacks against foes who can’t see you; they lose their Dex bonus to AC against you.', [m('hit:*', 2)]),
  C('nauseated', 'Nauseated', 'vomiting', 'Can only take a single move action each turn; can’t attack, cast spells or concentrate.'),
  C('panicked', 'Panicked', 'terror', 'Drops what it holds and flees at top speed. −2 on saves, skill checks and ability checks. Cowers if cornered.', [m('#save', -2), m('#skill', -2)]),
  C('paralyzed', 'Paralyzed', 'frozen-body', 'Helpless: Str and Dex count as 0. Can take purely mental actions.', [m('str', '0', 'untyped', { op: 'set' }), m('dex', '0', 'untyped', { op: 'set' })]),
  C('petrified', 'Petrified', 'stone-block', 'Turned to stone: unconscious.'),
  C('prone', 'Prone', 'falling', '−4 on melee attacks; can’t use most ranged weapons (except crossbows). +4 AC against ranged attacks, −4 AC against melee.', [m('hit:#melee', -4), m('melee', -4), sit('ac', 4, 'untyped', 'vs. ranged'), sit('ac', -4, 'untyped', 'vs. melee')]),
  C('shaken', 'Shaken', 'terror', '−2 on attacks, saves, skill checks and ability checks. More fear makes you Frightened.', [...atk(-2), m('#save', -2), m('#skill', -2)], { ladder: 'frightened' }),
  C('sickened', 'Sickened', 'vomiting', '−2 on attacks, weapon damage, saves, skill checks and ability checks.', [...atk(-2), m('dmg:*', -2), m('#save', -2), m('#skill', -2)]),
  C('staggered', 'Staggered', 'dodging', 'A single move or standard action each round (no full-round actions).'),
  C('stunned', 'Stunned', 'knockout', 'Drops what it holds, can’t act, −2 AC and loses Dex bonus to AC.', loseDex(false, [m('ac', -2)]), { dur: { v: '1', u: 'rounds' } }),
  C('turned', 'Turned', 'holy-symbol', 'Flees from the turner for 10 rounds (undead).'),
  C('unconscious', 'Unconscious', 'sleepy', 'Knocked out and helpless.', [m('dex', '0', 'untyped', { op: 'set' })]),
  C('incorporeal', 'Incorporeal', 'ghost', 'Only harmed by magic weapons, spells and similar; 50% chance to ignore damage from corporeal sources.'),
  C('energy-drained', 'Energy drained', 'death-skull', 'Has negative levels (set the number on the Sheet: −1 attacks, saves, skills, checks and −5 HP each).'),
];
/* ---------- tactics (one click applies the right +/−) ---------- */
FX.TACTICS = [
  { id: 'defensive', name: 'Fight defensively', icon: 'checked-shield', desc: '−4 on attacks, +2 dodge AC this round (+3 with 5 ranks in Tumble).', mods: [...atk(-4), m('ac', 'if(@tumble5, 3, 2)', 'dodge')], dur: { v: '1', u: 'rounds' } },
  { id: 'totaldef', name: 'Total defense', icon: 'shield', action: 'standard', desc: '+4 dodge AC until your next turn (+6 with 5 ranks in Tumble); no attacks.', mods: [m('ac', 'if(@tumble5, 6, 4)', 'dodge')], dur: { v: '1', u: 'rounds' } },
  { id: 'charge', name: 'Charge', icon: 'sprint', action: 'fullround', desc: '+2 on the charge attack, −2 AC until your next turn.', mods: [...atk(2), m('ac', -2)], dur: { v: '1', u: 'rounds' } },
  { id: 'flanking', name: 'Flanking', icon: 'crossed-swords', desc: '+2 on melee attacks against a flanked foe.', mods: [m('hit:#melee', 2), m('melee', 2)] },
  { id: 'highground', name: 'Higher ground', icon: 'mountain-cave', desc: '+1 on melee attacks from higher ground.', mods: [m('hit:#melee', 1), m('melee', 1)] },
  { id: 'squeezing', name: 'Squeezing', icon: 'compressed', desc: '−4 on attacks and −4 AC while squeezing through a tight space.', mods: [...atk(-4), m('ac', -4)] },
  { id: 'cover', name: 'Cover', icon: 'stone-wall', desc: '+4 AC and +2 Reflex against attacks through cover.', mods: [m('ac', 4), m('ref', 2)] },
  { id: 'twoweapon', name: 'Two-weapon fighting', icon: 'crossed-swords', desc: 'Attack with both hands: the right penalties are applied and your off-hand attacks are added.', mods: [] },
  { id: 'doubleweapon', name: 'Use both ends (double weapon)', icon: 'bo', desc: 'Fight with both ends of a double weapon as if with two weapons (the off end counts as light).', mods: [] },
];

/* ---------- races ---------- */
const RACE = {
  human: () => [rf('Bonus feat', 'One extra feat at 1st level.'), rf('Skilled', '4 extra skill points at 1st level and 1 extra at each level after.')],
  dwarf: () => [rf('Darkvision 60 ft.', 'See in the dark up to 60 ft. (black and white only).', [], { adds: { senses: ['darkvision 60 ft.'] } }), rf('Stonecunning', '+2 racial bonus on Search checks to notice unusual stonework; can notice it just by passing within 10 ft.', [sit(sk('Search'), 2, 'racial', 'unusual stonework')]),
    rf('Stability', '+4 on ability checks to resist being bull rushed or tripped on the ground.', [sit('#str-check', 4, 'untyped', 'resist bull rush or trip')]), rf('Hardy', '+2 racial bonus on saves against poison, spells and spell-like effects.', [sit('#save', 2, 'racial', 'vs. poison'), sit('#save', 2, 'racial', 'vs. spells and spell-like effects')]),
    rf('Hatred', '+1 on attacks against orcs and goblinoids.', [sit('hit:*', 1, 'racial', 'vs. orcs and goblinoids')]), rf('Defensive training', '+4 dodge bonus to AC against giants.', [sit('ac', 4, 'dodge', 'vs. giants')]),
    rf('Craftsman', '+2 racial bonus on Appraise and Craft checks for stone or metal items.', [sit(sk('Appraise'), 2, 'racial', 'stone or metal'), sit(sk('Craft'), 2, 'racial', 'stone or metal')]), rf('Steady', 'Moves at 20 ft. even in medium or heavy armor or with a medium or heavy load.')],
  elf: () => [rf('Sleep immunity', 'Immune to magic sleep; +2 racial saves against enchantments.', [sit('#save', 2, 'racial', 'vs. enchantment')], { adds: { immune: ['magic sleep'] } }), rf('Low-light vision', 'See twice as far as a human in dim light.', [], { adds: { senses: ['low-light vision'] } }),
    rf('Keen senses', '+2 racial bonus on Listen, Search and Spot.', [m(sk('Listen'), 2, 'racial'), m(sk('Search'), 2, 'racial'), m(sk('Spot'), 2, 'racial')]), rf('Weapon proficiency', 'Proficient with longsword, rapier, longbow and shortbow (including composite).')],
  gnome: () => [rf('Low-light vision', 'See twice as far as a human in dim light.', [], { adds: { senses: ['low-light vision'] } }), rf('Illusion resistance', '+2 racial saves against illusions; +1 DC for your illusion spells.', [sit('#save', 2, 'racial', 'vs. illusions'), m('dc_illusion', 1)]),
    rf('Hatred', '+1 on attacks against kobolds and goblinoids.', [sit('hit:*', 1, 'racial', 'vs. kobolds and goblinoids')]), rf('Defensive training', '+4 dodge bonus to AC against giants.', [sit('ac', 4, 'dodge', 'vs. giants')]),
    rf('Keen ears and nose', '+2 racial bonus on Listen checks and Craft (alchemy).', [m(sk('Listen'), 2, 'racial'), m(sk('Craft alchemy'), 2, 'racial')]), rf('Gnome magic', 'Speak with animals (burrowing mammals) 1/day; Cha 10+: dancing lights, ghost sound, prestidigitation 1/day each.')],
  'half-elf': () => [rf('Sleep immunity', 'Immune to magic sleep; +2 racial saves against enchantments.', [sit('#save', 2, 'racial', 'vs. enchantment')], { adds: { immune: ['magic sleep'] } }), rf('Low-light vision', 'See twice as far as a human in dim light.', [], { adds: { senses: ['low-light vision'] } }),
    rf('Keen senses', '+1 racial bonus on Listen, Search and Spot.', [m(sk('Listen'), 1, 'racial'), m(sk('Search'), 1, 'racial'), m(sk('Spot'), 1, 'racial')]), rf('Social', '+2 racial bonus on Diplomacy and Gather Information.', [m(sk('Diplomacy'), 2, 'racial'), m(sk('Gather Information'), 2, 'racial')]), rf('Elven blood', 'Counts as an elf for effects related to race.')],
  'half-orc': () => [rf('Darkvision 60 ft.', 'See in the dark up to 60 ft.', [], { adds: { senses: ['darkvision 60 ft.'] } }), rf('Orc blood', 'Counts as an orc for effects related to race.')],
  halfling: () => [rf('Nimble', '+2 racial bonus on Climb, Jump and Move Silently.', [m(sk('Climb'), 2, 'racial'), m(sk('Jump'), 2, 'racial'), m(sk('Move Silently'), 2, 'racial')]), rf('Lucky', '+1 racial bonus on all saving throws.', [m('#save', 1, 'racial')]),
    rf('Fearless', '+2 morale bonus on saves against fear.', [sit('#save', 2, 'morale', 'vs. fear')]), rf('Thrower', '+1 racial bonus on attacks with thrown weapons and slings.', [sit('hit:#ranged', 1, 'racial', 'thrown weapons and slings')]), rf('Keen ears', '+2 racial bonus on Listen checks.', [m(sk('Listen'), 2, 'racial')])],
};
function rf(name, desc, mods, o) { return Object.assign({ name, desc, mods: mods || [] }, o || {}); }

/* ---------- class features (SRD base classes) ---------- */
const lvlStat = (x) => '@c' + x.i + '_lvl';
const tableVal = (x, re) => { const r = x.row || {}; for (let lv = x.L; lv >= 1; lv--) { const row = D.rowAt(x.def, lv); if (row && row.special) { const mm = re.exec(row.special); if (mm) return mm; } } return null; };
const CLASS = {};
CLASS.barbarian = (x) => {
  const L = x.L, out = [];
  const rageN = (tableVal(x, /rage (\d+)\/day/i) || [0, 1 + Math.floor(L / 4)])[1];
  const greater = L >= 11, mighty = L >= 20;
  const b = mighty ? 8 : greater ? 6 : 4, w = mighty ? 4 : greater ? 3 : 2;
  out.push({ key: 'rage', name: mighty ? 'Mighty rage' : greater ? 'Greater rage' : 'Rage', icon: 'gorilla', mode: 'toggle', action: 'free', kind: 'stance', color: '#c0392b', uses: { max: String(rageN), per: 'dawn' }, dur: { v: '3 + @con.mod', u: 'rounds' },
    mods: [m('str', b, 'morale'), m('con', b, 'morale'), m('will', w, 'morale'), m('ac', -2)], fatigueAfter: L < 17, desc: '+' + b + ' Str and Con, +' + w + ' on Will saves, −2 AC. Lasts 3 + Con modifier rounds (with the raised Con).' + (L < 17 ? ' Fatigued afterwards.' : ' No fatigue (tireless rage).') });
  out.push({ key: 'fast', name: 'Fast movement', mode: 'passive', mods: [m('speed', 10, 'untyped', { cond: '!@heavy', note: 'not in heavy armor or with a heavy load' })], desc: '+10 ft. land speed in no, light or medium armor and not carrying a heavy load.' });
  if (L >= 3) { const ts = Math.floor(L / 3); out.push({ key: 'trapsense', name: 'Trap sense +' + ts, mode: 'passive', mods: [sit('ref', ts, 'untyped', 'vs. traps'), sit('ac', ts, 'dodge', 'vs. traps')] }); }
  if (L >= 7) { const dr = L >= 19 ? 5 : L >= 16 ? 4 : L >= 13 ? 3 : L >= 10 ? 2 : 1; out.push({ key: 'dr', name: 'Damage reduction ' + dr + '/—', mode: 'passive', adds: { dr: [{ amt: dr, by: '—' }] } }); }
  if (L >= 14) out.push({ key: 'iwill', name: 'Indomitable will', mode: 'passive', mods: [sit('will', 4, 'untyped', 'vs. enchantments while raging')] });
  return out;
};
CLASS.monk = (x, d) => {
  const L = x.L, out = [], cols = (x.row && x.row.cols) || {};
  const acCol = Object.keys(cols).find((k) => /^ac/i.test(k)), spCol = Object.keys(cols).find((k) => /speed/i.test(k));
  out.push({ key: 'ac', name: 'AC bonus', mode: 'passive', mods: [m('ac', 'max(0, @wis.mod)', 'untyped', { cond: '@unarmored', note: 'unarmored and unencumbered' }), acCol ? m('ac', '@c' + x.i + '_' + E.slug(acCol), 'untyped', { cond: '@unarmored' }) : null].filter(Boolean),
    desc: 'Adds Wis bonus to AC (and touch AC, even when flat-footed) plus a bonus that grows with level, when unarmored and unencumbered.' });
  out.push({ key: 'flurry', name: L >= 11 ? 'Greater flurry of blows' : 'Flurry of blows', icon: 'fist', mode: 'toggle', action: 'fullround', kind: 'stance', mods: [m('hit:#flurry', L >= 9 ? 0 : L >= 5 ? -1 : -2), m('extra:#flurry', L >= 11 ? 2 : 1)], dur: { v: '1', u: 'rounds' },
    desc: 'Full attack with unarmed strikes or monk weapons: ' + (L >= 11 ? 'two extra attacks' : 'one extra attack') + ' at your highest bonus, all attacks at ' + (L >= 9 ? '+0' : L >= 5 ? '−1' : '−2') + '.' });
  if (spCol && D.firstInt(cols[spCol])) out.push({ key: 'fast', name: 'Fast movement', mode: 'passive', mods: [m('speed', '@c' + x.i + '_' + E.slug(spCol), 'enhancement', { cond: '@unarmored' })], desc: 'Bonus land speed when unarmored and unencumbered.' });
  if (L >= 2) out.push({ key: 'evasion', name: L >= 9 ? 'Improved evasion' : 'Evasion', mode: 'passive', desc: L >= 9 ? 'No damage on a successful Reflex save for half; half damage on a failure.' : 'No damage on a successful Reflex save for half.' });
  if (L >= 3) out.push({ key: 'stillmind', name: 'Still mind', mode: 'passive', mods: [sit('#save', 2, 'untyped', 'vs. enchantment')] });
  if (L >= 5) out.push({ key: 'purity', name: 'Purity of body', mode: 'passive', adds: { immune: ['nonmagical disease'] } });
  if (L >= 7) out.push({ key: 'wholeness', name: 'Wholeness of body', icon: 'heart-plus', mode: 'action', action: 'standard', uses: { max: '1', per: 'dawn' }, desc: 'Heal up to ' + 2 * L + ' HP of your own wounds each day, spread over several uses.' });
  if (L >= 11) out.push({ key: 'diamondbody', name: 'Diamond body', mode: 'passive', adds: { immune: ['poison'] } });
  if (L >= 13) out.push({ key: 'diamondsoul', name: 'Diamond soul', mode: 'passive', mods: [m('sr', 10 + L, 'untyped', { op: 'max' })], desc: 'Spell resistance equal to monk level + 10.' });
  if (L >= 20) out.push({ key: 'perfectself', name: 'Perfect self', mode: 'passive', adds: { dr: [{ amt: 10, by: 'magic' }] }, desc: 'Becomes an outsider; damage reduction 10/magic.' });
  return out;
};
CLASS.paladin = (x) => {
  const L = x.L, out = [];
  const smite = (tableVal(x, /smite evil (\d+)\/day/i) || [0, 1 + Math.floor(L / 5)])[1];
  out.push({ key: 'smite', name: 'Smite evil', icon: 'sword-brandish', mode: 'toggle', action: 'free', uses: { max: String(smite), per: 'dawn' }, dur: { v: '1', u: 'rounds' }, mods: [m('hit:*', 'max(0, @cha.mod)'), m('dmg:*', String(L))], desc: 'One melee attack: +Cha bonus to hit and +' + L + ' damage against an evil foe.' });
  if (L >= 2) out.push({ key: 'grace', name: 'Divine grace', mode: 'passive', mods: [m('#save', 'max(0, @cha.mod)')], desc: 'Adds Charisma bonus to all saving throws.' });
  if (L >= 2) out.push({ key: 'layonhands', name: 'Lay on hands', icon: 'healing', mode: 'action', action: 'standard', desc: 'Heal up to ' + L + ' × Cha bonus HP per day.' });
  if (L >= 3) out.push({ key: 'courage', name: 'Aura of courage', mode: 'passive', adds: { immune: ['fear'] }, desc: 'Immune to fear; allies within 10 ft. get +4 morale on saves vs. fear.' });
  if (L >= 3) out.push({ key: 'health', name: 'Divine health', mode: 'passive', adds: { immune: ['disease'] } });
  if (L >= 4) out.push(turnFeature(x, L - 3, 'Turn undead (as a cleric of level ' + (L - 3) + ')'));
  return out;
};
CLASS.cleric = (x) => [turnFeature(x, x.L, 'Turn or rebuke undead')];
CLASS.druid = (x) => {
  const L = x.L, out = [rf('Nature sense', '+2 on Knowledge (nature) and Survival checks.', [m(sk('Knowledge nature'), 2), m(sk('Survival'), 2)])];
  out[0].key = 'naturesense'; out[0].mode = 'passive';
  const ws = tableVal(x, /wild shape \((\d+)\/day/i) || tableVal(x, /wild shape (\d+)\/day/i);
  if (L >= 5) out.push({ key: 'wildshape', name: 'Wild shape', icon: 'wolf-head', mode: 'toggle', action: 'standard', kind: 'form', uses: { max: ws ? ws[1] : '1', per: 'dawn' }, dur: { v: String(L), u: 'hours' }, desc: 'Turn into an animal (pick a form on the Sheet → Forms). Physical scores, natural armor, attacks and speeds come from the creature.' });
  if (L >= 9) out.push({ key: 'venom', name: 'Venom immunity', mode: 'passive', adds: { immune: ['poison'] } });
  if (L >= 4) out.push({ key: 'lure', name: 'Resist nature’s lure', mode: 'passive', mods: [sit('#save', 4, 'untyped', 'vs. spell-like abilities of fey')] });
  return out;
};
CLASS.rogue = (x) => {
  const L = x.L, out = [], dice = Math.ceil(L / 2);
  out.push({ key: 'sneak', name: 'Sneak attack +' + dice + 'd6', icon: 'backstab', mode: 'toggle', action: 'free', mods: [m('dice:*', dice + 'd6', 'untyped', { dice: dice + 'd6', dtype: 'sneak attack' })], dur: { v: '1', u: 'rounds' }, desc: 'When the target is flanked or denied its Dex bonus: +' + dice + 'd6 damage (precision; not vs. creatures immune to crits).' });
  if (L >= 2) out.push({ key: 'evasion', name: 'Evasion', mode: 'passive' });
  if (L >= 3) { const ts = Math.floor(L / 3); out.push({ key: 'trapsense', name: 'Trap sense +' + ts, mode: 'passive', mods: [sit('ref', ts, 'untyped', 'vs. traps'), sit('ac', ts, 'dodge', 'vs. traps')] }); }
  return out;
};
CLASS.ranger = (x) => {
  const L = x.L, n = 1 + Math.floor(L / 5);
  return [{ key: 'favored', name: 'Favored enemies (' + n + ')', mode: 'passive', mods: [sit(sk('Bluff'), 2, 'untyped', 'vs. a favored enemy'), sit(sk('Listen'), 2, 'untyped', 'vs. a favored enemy'), sit(sk('Sense Motive'), 2, 'untyped', 'vs. a favored enemy'), sit(sk('Spot'), 2, 'untyped', 'vs. a favored enemy'), sit(sk('Survival'), 2, 'untyped', 'vs. a favored enemy'), sit('dmg:*', 2, 'untyped', 'vs. a favored enemy')],
    desc: 'Bonuses against your favored enemies: +2 (or more for your first picks) on Bluff, Listen, Sense Motive, Spot, Survival and weapon damage. Set each enemy and bonus in the feature.' }];
};
CLASS.bard = (x) => {
  const L = x.L, ic = L >= 20 ? 4 : L >= 14 ? 3 : L >= 8 ? 2 : 1;
  return [{ key: 'music', name: 'Bardic music', icon: 'lyre', mode: 'action', action: 'standard', uses: { max: String(L), per: 'dawn' }, desc: 'Uses per day equal to bard level. Pick a song: countersong, fascinate, inspire courage, inspire competence, suggestion, inspire greatness, song of freedom, inspire heroics, mass suggestion (by level).' },
    { key: 'courage', name: 'Inspire courage +' + ic, icon: 'lyre', mode: 'toggle', action: 'standard', mods: [...atk(ic, 'morale'), m('dmg:#weapon', ic, 'morale'), sit('#save', ic, 'morale', 'vs. charm and fear')], dur: { v: '5', u: 'rounds' }, desc: '+' + ic + ' morale on attack and weapon damage rolls and on saves vs. charm and fear while you sing and for 5 rounds after.' },
    { key: 'knowledge', name: 'Bardic knowledge', mode: 'passive', desc: 'Check: d20 + bard level + Int modifier (+2 with 5 ranks in Knowledge (history)).' }];
};
CLASS.fighter = () => [];
CLASS.wizard = () => [];
CLASS.sorcerer = () => [];
function turnFeature(x, lv, name) {
  return { key: 'turn', name, icon: 'holy-symbol', mode: 'action', action: 'standard', uses: { max: '3 + @cha.mod + @turn_extra', per: 'dawn' }, roll: { check: '1d20 + @cha.mod', damage: '2d6 + ' + lv + ' + @cha.mod' },
    desc: 'Turning check: 1d20 + Cha modifier (+2 with 5 ranks in Knowledge (religion)) sets the highest HD you can turn. Turning damage: 2d6 + ' + lv + ' + Cha modifier total HD.' };
}
FX.CLASS = CLASS;

/* ---------- items: what a worn or carried item does ---------- */
const ITEM = [
  [/cloak of resistance/i, (b) => [m('#save', b, 'resistance')]],
  [/ring of protection/i, (b) => [m('ac', b, 'deflection')]],
  [/amulet of natural armor/i, (b) => [m('ac', b, 'enhancement', { note: 'to natural armor' })]],
  [/bracers of armor/i, (b) => [m('ac', b, 'armor')]],
  [/^gauntlets of ogre power$/i, () => [m('str',2,'enhancement')]],
  [/belt of giant strength|gauntlets of ogre power/i, (b) => [m('str', b || 2, 'enhancement')]],
  [/gloves of dexterity/i, (b) => [m('dex', b, 'enhancement')]],
  [/amulet of health/i, (b) => [m('con', b, 'enhancement')]],
  [/headband of intellect/i, (b) => [m('int', b, 'enhancement')]],
  [/periapt of wisdom/i, (b) => [m('wis', b, 'enhancement')]],
  [/cloak of charisma/i, (b) => [m('cha', b, 'enhancement')]],
  [/stone of good luck|luckstone/i, () => [m('#save', 1, 'luck'), m('#skill', 1, 'luck')]],
  [/boots of elvenkind/i, () => [m(sk('Move Silently'), 5, 'competence')]],
  [/cloak of elvenkind/i, () => [m(sk('Hide'), 5, 'competence')]],
  [/eyes of the eagle/i, () => [m(sk('Spot'), 5, 'competence')]],
  [/gloves of swimming and climbing/i, () => [m(sk('Swim'), 5, 'competence'), m(sk('Climb'), 5, 'competence')]],
  [/boots of striding and springing/i, () => [m('speed', 10, 'enhancement'), m(sk('Jump'), 5, 'competence')]],
  [/circlet of persuasion/i, () => [m('#skill-cha', 3, 'competence')]],
  [/goggles of minute seeing/i, () => [m(sk('Search'), 5, 'competence', { note: 'within 1 ft.' })]],
  [/goggles of night/i, () => []],
  [/vest of escape/i, () => [m(sk('Escape Artist'), 6, 'competence'), m(sk('Open Lock'), 4, 'competence')]],
  [/robe of the archmagi/i, () => [m('ac', 5, 'armor'), m('#save', 4, 'resistance'), m('sr', 18, 'untyped', { op: 'max' })]],
  [/mantle of spell resistance/i, () => [m('sr', 21, 'untyped', { op: 'max' })]],
  [/ioun stone.*(pale blue)/i, () => [m('str', 2, 'enhancement')]],
  [/ioun stone.*deep red/i, () => [m('dex',2,'enhancement')]],
  [/ioun stone.*pink(?!.*green)/i, () => [m('con',2,'enhancement')]],
  [/^crystal mask of mindarmor$/i, () => [m('will',4,'insight')]],
  [/^crystal mask of insightful detection$/i, () => [m(sk('Search'),9,'insight'),m(sk('Spot'),9,'insight')]],
  [/^crystal mask of discernment$/i, () => [m(sk('Sense Motive'),10,'insight')]],
  ...Object.entries({
    'Crystal Mask of Detection':'Search','Crystal Mask of Dread':'Intimidate',
    'Crystal Mask of Psionic Craft':'Psicraft','Third Eye Aware':'Spot',
    'Third Eye Concentrate':'Concentration','Third Eye Gather':'Gather Information'
  }).map(([name,skill])=>[new RegExp('^'+name+'$','i'),()=>[m(sk(skill),10,'competence')]]),
  ...Object.entries({Climbing:'Climb',Swimming:'Swim',Jumping:'Jump'}).flatMap(([name,skill])=>[
    [new RegExp('^Ring of '+name+'$','i'),()=>[m(sk(skill),5,'competence')]],
    [new RegExp('^Ring of '+name+' Improved$','i'),()=>[m(sk(skill),10,'competence')]]
  ]),
  [/ioun stone.*(pink and green)/i, () => [m('cha', 2, 'enhancement')]],
  [/ioun stone.*(scarlet and blue)/i, () => [m('int', 2, 'enhancement')]],
  [/ioun stone.*(incandescent blue)/i, () => [m('wis', 2, 'enhancement')]],
  [/ioun stone.*(dusty rose)/i, () => [m('ac', 1, 'insight')]],
];
FX.itemMods = (name, bonus) => { const b = bonus != null ? bonus : (D.firstInt((/[+]\d+/.exec(name) || [''])[0]) || 1); for (const [re, fn] of ITEM) if (re.test(name)) return fn(b); return null; };

/* ---------- reading "+2 resistance bonus on saves" style text into modifiers ---------- */
const STAT_WORDS = [[/\b(str|strength)\b/i, 'str'], [/\b(dex|dexterity)\b/i, 'dex'], [/\b(con|constitution)\b/i, 'con'], [/\b(int|intelligence)\b/i, 'int'], [/\b(wis|wisdom)\b/i, 'wis'], [/\b(cha|charisma)\b/i, 'cha'],
  [/\b(all saves|saving throws|all saving throws|saves)\b/i, '#save'], [/\b(fort(itude)?)\b/i, 'fort'], [/\b(ref(lex)?)\b/i, 'ref'], [/\bwill\b/i, 'will'], [/\b(ac|armor class)\b/i, 'ac'], [/\b(initiative|init)\b/i, 'init'],
  [/\b(attack rolls?|attacks?|to hit)\b/i, '#attack'], [/\b(damage)\b/i, 'dmg:*'], [/\b(speed|land speed)\b/i, 'speed'], [/\b(sr|spell resistance)\b/i, 'sr'], [/\b(hp|hit points)\b/i, 'max:hp'], [/\b(grapple)\b/i, 'grapple']];
const BT = ['enhancement', 'dodge', 'deflection', 'insight', 'sacred', 'profane', 'luck', 'morale', 'competence', 'natural armor', 'natural', 'size', 'resistance', 'circumstance', 'alchemical', 'armor', 'shield', 'racial', 'divine', 'inherent', 'mythic', 'epic'];
FX.parseMods = (text) => {
  const out = [];
  const t = String(text || '');
  const re = /([+-−]\s?\d+)\s*(?:-ft\.?|ft\.?)?\s*([a-z ]{0,24}?)\s*(?:bonus\s*)?(?:to|on|bonus to|bonus on)?\s*(all six ability scores|all abilit(?:y|ies)(?: scores)?|[A-Za-z][A-Za-z /]{1,30})/g;
  let mm;
  while ((mm = re.exec(t))) {
    const v = parseInt(mm[1].replace(/\s|−/g, (c) => (c === '−' ? '-' : '')), 10);
    if (!v) continue;
    const words = (mm[2] + ' ' + mm[3]).toLowerCase();
    let bt = BT.find((b) => words.includes(b)) || 'untyped';
    if (bt === 'natural armor') bt = 'natural';
    if (/all six|all abilit/.test(words)) { for (const a of D.ABIL) out.push(m(a, v, bt)); continue; }
    const targets = [];
    for (const [rx, id] of STAT_WORDS) if (rx.test(mm[3]) && !targets.includes(id)) targets.push(id);
    const skill = D.SKILLS.find((s) => new RegExp('\\b' + s.name + '\\b', 'i').test(mm[3]));
    if (skill && !targets.length) targets.push('sk_' + skill.id);
    if (!targets.length) continue;
    for (const id of targets.slice(0, 3)) {
      if (id === '#attack') out.push(...atk(v, bt)); else out.push(m(id, v, bt));
    }
  }
  return out;
};

/* ---------- build a feature from an SRD entry (feat, spell, item) ---------- */
const ICON_FEAT = { 'power-attack': 'hammer-drop', 'cleave': 'axe-swing', 'dodge': 'dodging', 'mobility': 'run', 'toughness': 'heart-plus', 'iron-will': 'brain', 'great-fortitude': 'muscle-up', 'lightning-reflexes': 'lightning-bolt', 'improved-initiative': 'sprint', 'weapon-focus': 'crosshair', 'weapon-finesse': 'rapier' };
FX.featFeature = (entry, choice, opts = {}) => {
  const fn = F[entry.id];
  const fx = fn ? fn(choice || '') : {};
  const text = [entry.prereq ? 'Prerequisites: ' + entry.prereq : '', entry.benefit ? entry.benefit : '', entry.text || '', entry.normal ? 'Normal: ' + entry.normal : '', entry.special ? 'Special: ' + entry.special : ''].filter(Boolean).join('\n\n');
  const f = E.blankFeature({
    id: E.uid('f'), name: entry.name + (choice ? ' (' + choice + ')' : ''), icon: fx.icon || ICON_FEAT[entry.id] || 'upgrade', kind: 'feat', cat: 'Feats',
    mode: fx.mode || 'passive', action: fx.action || '', mods: (fx.mods || []).map((x) => Object.assign({}, x)), param: fx.param || null, uses: fx.uses || { max: '', per: '' }, dur: fx.dur || { v: '', u: 'rounds' },
    desc: (entry.automation ? 'Automation: '+entry.automation+'\n\n' : '')+(fx.desc2 ? fx.desc2 + '\n\n' : '') + text, tags: (entry.types || []).map((t) => E.tagSlug(t)).concat(['feat']),
  });
  f.origin = { type: 'feat', id: entry.id, srd: entry.src !== 'mythic-homebrew', source: entry.src || 'core', choice: choice || '', flags: fx.flags || null, adds: fx.adds || null, abilInc: fx.abilInc || null, metamagic: FX.METAMAGIC[entry.id] != null ? FX.METAMAGIC[entry.id] : null };
  if (opts.sheetText) f.desc = opts.sheetText + '\n\n— SRD —\n' + f.desc;
  return f;
};
FX.spellFeature = (entry, ctx = {}) => {
  const b = BUFF[entry.id];
  const castAct = /swift/i.test(entry.time || '') ? 'swift' : /immediate/i.test(entry.time || '') ? 'immediate' : /full[- ]round|1 round/i.test(entry.time || '') ? 'fullround' : /standard/i.test(entry.time || '') ? 'standard' : '';
  const lines = [entry.schoolLine, entry.level ? 'Level: ' + entry.level : '', entry.comp ? 'Components: ' + entry.comp : '', entry.time ? 'Casting time: ' + entry.time : '', entry.range ? 'Range: ' + entry.range : '', entry.target ? 'Target: ' + entry.target : '', entry.effect ? 'Effect: ' + entry.effect : '', entry.area ? 'Area: ' + entry.area : '', entry.dur ? 'Duration: ' + entry.dur : '', entry.save ? 'Saving throw: ' + entry.save : '', entry.sr ? 'Spell resistance: ' + entry.sr : ''].filter(Boolean).join('\n');
  const f = E.blankFeature({ id: E.uid('f'), name: entry.name, icon: b ? 'magic-swirl' : (/fire|flame|burn/i.test(entry.name) ? 'fire' : /cure|heal/i.test(entry.name) ? 'healing' : 'spell-book'), kind: 'spell', cat: 'Spells',
    mode: b ? 'toggle' : 'action', action: castAct, mods: b ? b.mods.map((x) => Object.assign({}, x)) : [], dur: b ? {...b.dur} : { v: '', u: 'rounds' }, desc: lines + '\n\n' + (entry.text || ''), tags: ['spell', E.tagSlug(entry.school || '')].filter(Boolean) });
  if (ctx.pool) f.costs = [{ pool: ctx.pool, amt: '1' }];
  // "per level" means the caster level of the class that casts it (not total character level), or the spell-like ability's own
  const clx = ctx.cl ? String(ctx.cl) : ctx.cls ? '@' + ctx.cls + '_cl' : '';
  if (clx) { const sub = (v) => String(v).replace(/@level\b/g, clx); if (f.dur && f.dur.v) f.dur.v = sub(f.dur.v); f.mods = f.mods.map((x) => Object.assign({}, x, { v: sub(x.v) })); }
  f.origin = { type: 'spell', id: entry.id, srd: true, level: ctx.level != null ? ctx.level : null, cls: ctx.cls || null, school: (entry.school || '').toLowerCase() };
  return f;
};
FX.homebrewFeature = (name, text, kind) => {
  const f = E.blankFeature({ id: E.uid('f'), name, icon: kind === 'spell' ? 'spell-book' : kind === 'item' ? 'swap-bag' : 'upgrade', kind: kind || 'feat', cat: kind === 'spell' ? 'Spells' : kind === 'item' ? 'Items' : 'Feats', mode: 'passive', desc: text || '', mods: FX.parseMods(text || '') });
  f.origin = { type: kind || 'feat', id: '', srd: false, hb: true };
  return f;
};

/* ---------- flags that change how numbers are built (read before stats) ---------- */
FX.preflags = (ch, d, cc) => {
  const fl = d.flags || (d.flags = {});
  const has = (id) => ch.features.some((f) => f.origin && f.origin.id === id && (f.mode !== 'passive' || !f.off));
  const keys = cc.list.map((x) => (x.c.key || '').toLowerCase());
  const lvOf = (k) => cc.list.filter((x) => (x.c.key || '') === k).reduce((s, x) => s + x.L, 0);
  fl.uncannyDodge = cc.list.some(x=>x.def.valtarranExpanded===1&&x.L>=8) || !!fl.sheetUncanny || (lvOf('barbarian') >= 2 || lvOf('rogue') >= 4) || has('uncanny-dodge') || ch.features.some((f) => /uncanny dodge/i.test(f.name) && !(f.origin && f.origin.sys));
  fl.evasion = lvOf('monk') >= 2 || lvOf('rogue') >= 2 || lvOf('ranger') >= 9 || ch.features.some((f) => /\bevasion\b/i.test(f.name));
  fl.noArmorSlow = !!(d.race && d.race.noArmorSlow);
  const inc = Object.fromEntries(D.ABIL.map((a) => [a, 0]));
  for (const f of ch.features) if (f.origin && f.origin.abilInc && (f.mode !== 'passive' || !f.off)) inc[f.origin.abilInc] += 1;
  d.autoInc = inc;
  return fl;
};

/* ---------- system features: race, classes, gear, boons, injuries, conditions, tactics ---------- */
const overrideKey=f=>f.id+'|'+(f.origin?.type||'')+'|'+(f.origin?.id||'');
FX.saveFeatureOverride=(ch,old,draft)=>{
  if(!ch.d35||!old.origin?.sys)return;
  const all=ch.d35.featureOverrides||(ch.d35.featureOverrides={}),key=overrideKey(old),o=all[key]||(all[key]={});
  for(const k of ['name','desc','icon','color','cat','kind','mode','action','actions','alsoUses','mods','trig','triggers','uses','costs','dur','cd','requires','ends','activeIf','param','summon','tags','group','saveEnds','ladder','portrait','roll','off','resourceEvent'])if(JSON.stringify(old[k])!==JSON.stringify(draft[k]))o[k]=E.clone(draft[k]===undefined?null:draft[k]);
};
FX.syncFeatures = (ch, d, cc) => {
  const want = [];
  const add = (key, o, origin) => {
    const f = E.blankFeature(Object.assign({ icon: 'upgrade', kind: 'feat', cat: 'Features', mode: 'passive' }, o));
    f.id = 'sys_' + key;
    f.origin = Object.assign({ sys: true }, origin || {});
    want.push(f);
  };
  // race
  const race = d.race;
  if (race) {
    const rid = race.id || E.slug(race.name);
    // lines that the sheet already counts elsewhere (ability scores, size, racial HD, natural armor, LA) stay descriptive only
    const counted = /^([+\-–]\d+ (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)|No ability adjustments|Subrace of|Natural armor|Racial Hit Dice|Level adjustment|(Fine|Diminutive|Tiny|Small|Medium|Large|Huge|Gargantuan|Colossal) )/i;
    const fromText = (t) => rf(t.split(/[:.]/)[0].slice(0, 60), t, race.approvedAutomation ? (race.traitMods||[]) : counted.test(t) ? [] : FX.parseMods(t));
    const L=cc.level+num(race.hd);
    const campaignRace = rid==='campaign-red-oni' ? [
      rf('Darkvision','Darkvision 60 ft.',[],{adds:{senses:['darkvision 60 ft.']}}),
      rf('Oni resilience','DR 2/—; fire resistance 15.',[],{adds:{dr:[{amt:2,by:'—'}],er:[{amt:15,type:'fire'}]}}),
      rf('Powerful Build','Use Powerful Build situationally; +4 on Strength, bull rush, overrun, sunder and grapple checks.',[m('grapple',4,'racial'),sit('str',4,'racial','Strength checks only; not ability score')]),
      rf('Oni fortitude','+4 racial saves against poison, disease, stunning, fatigue and exhaustion.',[sit('#save',4,'racial','vs poison, disease, stunning, fatigue and exhaustion')]),
      rf('Languages','Common and Oni.')
    ] : rid==='campaign-viltrumite' ? [
      rf('Viltrumite physiology','Extraordinary flight 40 ft. (poor); DR 1/—; no fast healing or regeneration.',[m('fly',40,'racial',{op:'max'})],{adds:{dr:[{amt:1,by:'—'}]}}),
      rf('Viltrumite endurance','+4 racial Fortitude vs poison, disease, fatigue, exhaustion, extreme heat/cold, suffocation and environmental/atmospheric pressure.',[sit('fort',4,'racial','listed hazards only')]),
      rf('Superhuman strength','Carrying Strength +4; +4 racial grapple, bull rush, overrun and break-object checks.',[m('grapple',4,'racial')]),
      rf('Difficult to Kill','Automatically stabilize below 0 before death threshold −10 − ceil(max(0, CON modifier)/2). Unconscious below 0 unless otherwise allowed. No instant-death protection. Breath holding max(10, 10 × CON modifier) minutes. No physical aging penalties; normal mental aging bonuses. Standard natural healing.')
    ] : rid==='campaign-clovenborn' ? [
      rf('Clovenborn senses','Low-light vision; darkvision 120 ft; swim 20 ft.',[m('swim',20,'racial',{op:'max'})],{adds:{senses:['low-light vision','darkvision 120 ft.']}}),
      rf('Clovenborn resilience','+2 saves, +4 dodge AC, additional +2 saves vs illusions.',[m('#save',2,'racial'),m('ac',4,'dodge'),sit('#save',2,'racial','additional vs illusions')]),
      rf('Artisan heritage','Consolidated racial bonuses; guild bonus separate.',D.skillDefs(d).filter(x=>x.id==='craft'||x.id==='tinkering'||x.id==='alchemy'||x.id==='shipbuilding'||['tinkering','alchemy','shipbuilding'].includes(x.key)).map(x=>m('sk_'+x.key,/tinkering|alchemy|shipbuilding/i.test(x.key)?6:4,'racial')).concat(Object.entries({'Disable Device':4,'Open Lock':4,'Hide':6,'Move Silently':4,'Listen':4,'Spot':4,'Survival':4,'Climb':4,'Sense Motive':6,'Swim':2,'Knowledge nature':2,'Handle Animal':2,'Bluff':2,'Diplomacy':2,'Gather Information':2,'Use Rope':2}).map(([k,v])=>m(sk(k),v,'racial')),[m('sk_swim',8,'untyped')]).concat(D.skillDefs(d).filter(x=>x.id===({craft:'craft',technical:'profession',sage:'knowledge'}[d.clovenbornGuild]||'none')||(d.clovenbornGuild==='craft'&&['tinkering','alchemy','shipbuilding'].includes(x.key))).map(x=>m('sk_'+x.key,2,'untyped')))),
      rf('Malagore’s heritage','Hooked hammer martial; stonecunning; dragonblood. Fine Mechanist allows untrained Disable Device and Open Lock, not trapfinding. Swim permits take 10 under pressure and straight-line running.'),
      ...(L>=10?[rf('Awakened defenses','Confusion and fire immunity; cold vulnerability +50%; breathless.',[],{adds:{immune:['confused','fire','drowning','suffocation'],vuln:['cold']}})]:[]),
      ...(L>=15?[rf('Spell resistance','SR 11 + character level; continuous Nondetection at character-level caster level.',[m('sr',11+L,'racial',{op:'max'})])]:[])
    ] : null;
    const list = campaignRace || (!race.homebrew && RACE[rid] ? RACE[rid]()
      : !race.homebrew && race.parent && RACE[race.parent] ? RACE[race.parent]().filter((r) => !(race.drop || []).includes(r.name)).concat((race.traits || []).filter((t) => !/^(Subrace of|No ability adjustments|[+\-–]\d+ (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\b[^.]*\.$)/i.test(t)).map(fromText))
      : (race.traits || []).map(fromText));
    list.forEach((r, i) => add((campaignRace?'race_'+rid+'_':'race_') + i, { name: r.name, desc: r.desc, mods: r.mods, icon: 'person', kind: 'feat', cat: 'Race: ' + (race.name || 'Race'), mode: 'passive', tags: ['race'] }, { type: 'race', id: rid, srd: !race.homebrew, hb: !!race.homebrew, adds: r.adds || null }));
    const racialFeat=(id,name)=>{if(ch.features.some(f=>!f.origin?.sys&&!f.off&&(f.origin?.id===id||f.name===name)))return;const fx=F[id]();add('racial_'+id,{name,desc:'Racial bonus feat.',mode:'passive',mods:fx.mods||[],cat:'Race: '+race.name,tags:['race']},{type:'race',id:rid,flags:fx.flags||{}});};
    if(rid==='campaign-viltrumite')racialFeat('endurance','Endurance');
    if(rid==='campaign-clovenborn'){
      racialFeat('alertness','Alertness');
      add('cloven_luck',{name:'Luck of Chaos',desc:'Reroll immediately after a roll, before learning success; must use second result. Reroll manually.',mode:'action',uses:{max:'1',per:'dawn'},cat:'Race: Clovenborn'},{type:'race',id:rid});
      const rank=[[1,5,1],[5,10,2],[10,25,3],[15,50,4],[20,100,5],[25,150,6],[30,250,7],[35,500,8],[40,1000,10]].filter(r=>r[0]<=Math.max(1,L)).at(-1);
      const repair=L>=30?'advanced magical equipment':L>=20?'machinery and constructs when qualified':L>=10?'magical equipment when qualified':'mundane equipment';
      const spells=[['Detect Magic',1,1],['Read Magic',1,1],['Light',1,1],['Mage Hand',1,1,'Workshop only: '+rank[1]+' lb shared across '+rank[2]+' objects. No combat or extra crafting actions. Ordinary Mage Hand outside crafting.'],['Prestidigitation',1,1],['Artificer’s Mending',1,999,'Facility substitute for '+repair+'. One use per eligible project; normal checks, prerequisites, materials, cost and time.'],['Endure Elements',1,999],['Identify',5,20,'No expensive material component; normal limits.'],['Unseen Servant',5,20],['Locate Object',5,20],['Arcane Sight',10,25],['Make Whole',10,999,'Does not restore lost magical powers by itself.'],['Analyze Dweomer',15,40],['Greater Arcane Sight',30,999]];
      for(const [name,unlock,atwill,desc] of spells)if(L>=unlock)add('cloven_'+E.slug(name),{name,desc:'Racial spell-like ability. Caster level '+L+'. '+(L>=atwill?'At will.':'3/day, independent of infusions and Enchantment XP.')+' '+(desc||'Use standard spell rules.'),kind:'spell',mode:'action',uses:{max:L>=atwill?'':'3',per:L>=atwill?'':'dawn'},cat:'Clovenborn racial magic',tags:['race','spell-like']},{type:'race',id:rid});
    }
    if(rid==='campaign-red-oni')add('race_oni_blow',{name:'Overwhelming Blow',desc:'Once per encounter after a successful melee hit. Fortitude DC 10 + half level + Strength modifier. Push 15 ft or knock prone; both if the save fails by 5 or more. Resolve movement manually.',mode:'action',uses:{max:'1',per:'encounter'},save:{kind:'fort',dc:'10 + floor(@level/2) + @str.mod'},cat:'Race: Red Oni',tags:['race']},{type:'race',id:rid,hb:true});
  }
  // classes
  for (const x of cc.list) {
    const key = (x.c.key || E.slug(x.c.name || 'class')).toLowerCase();
    const gen = !x.c.homebrew && CLASS[key] ? CLASS[key](x, d) : [];
    for(const r of x.def.resources||[]){const id='hb_'+E.slug(x.c.id||x.c.key||x.c.name)+'_'+E.slug(r.abbr||r.name),p=ch.pools.find(v=>v.id===id);if(!p||!p.progression.rank)continue;
      const rank=p.progression.rank,steps='floor(@'+id+'/'+r.step+')',bt='hb_'+E.slug(r.name);if(!ch.bonusTypes.some(t=>t.id===bt))ch.bonusTypes.push({id:bt,name:r.name,stack:'highest'});
      const mods=[];const put=(t,n,b=bt)=>{if(n)mods.push(m(t,n+'*'+steps,b));};put('str',rank.str);put('#save',rank.saves);put('ac',rank.ac,'dodge');put('hit:*',rank.attack);
      if(r.weapon){const tag=wtag(r.weapon);const dd=/^\+?(\d+)d(\d+)$/i.exec(rank.damage);if(dd)mods.push(m('dice:#'+tag,'0',bt,{dice:'('+dd[1]+'*'+steps+')d'+dd[2],dtype:'',nocrit:true}));else put('dmg:#'+tag,parseInt(rank.damage)||0);}
      gen.push({key:'progress_'+E.slug(r.name),name:r.name,mode:'passive',mods,desc:r.fightingSpiritTables?'Fighting Spirit: total bonuses follow your Valtarran class level and the last completed 10 FS threshold. Click the FS pool for the complete lookup. Never spent; qualifying events only.':'Step bonuses from class document. Qualifying sword/hostile damage/defensive events are confirmed manually. '+(r.weapon?'Sword tag: '+r.weapon: 'Sword damage must be configured manually.'),adds:{dr:[{amt:Math.floor(Number(p.cur)/r.step)*rank.dr,by:'—'}]}});
      if(!p.progression.permanent)for(const e of r.events)gen.push({key:'progress_'+E.slug(r.name)+'_'+e.event,name:r.abbr+': '+e.name,kind:'ability',mode:'action',action:'',resourceEvent:Object.assign({pool:id},e),desc:'Only click after this event meets the source class rule. No action cost; no attack roll. Excludes training and harmless targets.'});
    }
    // Expanded Valtarran (sole source: supplied 21-page PDF). No other class changes.
    if(x.def.valtarranExpanded===1){
      const L=Math.min(40,x.L), pick=(rows)=>rows.filter(r=>r[0]<=L).at(-1), text=(name)=>x.def.features.find(f=>f.name===name)?.text||'', id='hb_'+E.slug(x.c.id||x.c.key||x.c.name)+'_fs',rp=id+'_rp';
      const sh=pick([[1,0,0,0],[10,2,2,10],[15,2,2,15],[20,4,4,20],[30,4,6,25],[40,4,8,40]]);
      const bank=pick([[25,6,30,10],[30,6,35,15],[35,6,40,20],[38,8,40,20],[40,8,40,25]]);
      const phys=pick([[1,0,0,0],[10,2,2,2],[20,4,6,4],[25,6,10,4],[30,6,14,6],[35,8,16,6],[40,10,20,8]]);
      if(L>=10){gen.push({key:'fshikai',name:'Shikai',mode:'passive',desc:text('Shikai'),mods:[m('str',sh[1],'enhancement'),m('ac',Math.max(0,sh[2]-num(d.race?.nat)),'natural'),m('speed',sh[3],'enhancement')]});gen.push({key:'foni_physiology',name:'Oni Physiology',mode:'passive',desc:text('Oni Physiology'),mods:[m('dex',phys[1],'racial'),m('con',phys[2],'racial'),m('hp_max',phys[3]*L,'racial')]});}
      if(bank)gen.push({key:'fbankai',name:'Bankai',mode:'toggle',kind:'form',action:'swift',costs:L===40?[]:[{pool:rp,amt:'10'}],desc:text('Bankai'),mods:[m('str',bank[1],'enhancement'),m('speed',bank[2],'enhancement')]});
      if(L>=4){const g=pick([[4,'2'],[10,'3'],[15,'3+floor(@str.mod/2)'],[20,'4+floor(@str.mod/2)'],[30,'5+floor(@str.mod/2)'],[35,'5+@str.mod'],[40,'6+@str.mod']]);gen.push({key:'fguard_wielded',name:'Red Queen’s Guard — wielding Kōgyoku',mode:'toggle',action:'',desc:'Toggle only while wielding Kōgyoku. '+text('Red Queen’s Guard'),mods:[m('ac',g[1],'shield')]});}
      if(L>=18){const t=pick([[18,2,4],[28,3,8],[38,4,12],[40,4,16]]);gen.push({key:'ftempered_spirit',name:'Tempered Spirit',mode:'passive',desc:'Resistance to saves; Concentration bonus. See martial training in the source.',mods:[m('#save',t[1],'resistance'),m('sk_concentration',t[2])]});}
      if(L>=8)gen.push({key:'fpressure_sense',name:'Pressure Sense',mode:'passive',desc:text('Pressure Sense'),adds:{senses:L>=40?['Blindsight 60 ft']:L>=30?['Blindsight 30 ft']:L>=20?['Blindsense 30 ft']:[]}});
      if(L===40)gen.push({key:'fawakening',name:'Final Awakening',mode:'passive',desc:text('Final Awakening'),adds:{immune:['fear','fatigue','exhaustion']}});
    }
    const covered = new Set(gen.map((g) => E.slug(g.name.replace(/[+\d/].*$/, '').trim())));
    for (const g of gen) {
      add('c' + x.i + '_' + g.key, Object.assign({ cat: (x.c.name || 'Class'), tags: ['class', E.tagSlug(x.c.name)] }, g, { key: undefined }), { type: 'class', id: key + ':' + g.key, srd: !x.c.homebrew, hb: !!x.c.homebrew, adds: g.adds || null });
      if (g.fatigueAfter) want[want.length - 1].trig = [{ on: 'end', fx: 'activate', feat: 'sys_cond_fatigued', amt: '', text: '' }];
    }
    // the rest of the class's features up to its level, from the table's Special column and the feature texts
    const names = [];
    const rows = (x.def.table || []).filter((r) => num(r.lvl) <= x.L);
    for (const r of rows) for (const part of String(r.special || '').split(/[,;]\s*/)) { const nm = part.trim(); if (nm && nm !== '—' && !/^(\+|bonus feat$)/i.test(nm)) names.push({ nm, lv: num(r.lvl) }); }
    for(const f of x.def.features||[])if(f.lvl&&f.lvl<=x.L&&!names.some(n=>E.slug(n.nm)===E.slug(f.name)))names.push({nm:f.name,lv:f.lvl});
    const canonical = name=>String(name||'').replace(/\s*\[B\]\s*$/i,'').replace(/\s*[+(]?\d.*$/, '').replace(/\s+(i|ii|iii|iv|v|vi|vii)$/i, '').trim().toLowerCase();
    const seen = new Map();
    for (const n of names) { const base=canonical(n.nm);const short=base.split(/\s+[—–]\s+/)[0];if(short!==base&&names.some(z=>canonical(z.nm)===short))continue;seen.set(base,n); }
    const featureFor=base=>(x.def.features||[]).find(f=>canonical(f.name)===base)||(x.def.features||[]).find(f=>canonical(f.name).split(/\s+[—–]\s+/)[0]===base);
    // A typed feature with an explicit unlock level wins over a bare progression-table label.
    for(const f of x.def.features||[]){if(!f.lvl||f.lvl>x.L)continue;const base=canonical(f.name).split(/\s+[—–]\s+/)[0];if(!seen.has(base))seen.set(base,{nm:f.name,lv:f.lvl});}
    let k=0;
    for(const [base,n] of seen){
      if (covered.has(E.slug(base)) || (!x.def.valtarranExpanded && [...covered].some(c=>E.slug(base).startsWith(c)||c.startsWith(E.slug(base)))))continue;
      const ft=featureFor(base),review=!!x.def.reviewRequired;
      const o={name:n.nm.charAt(0).toUpperCase()+n.nm.slice(1),desc:ft?ft.text:'',mods:x.c.homebrew&&ft&&!review?FX.parseMods(ft.text).filter(mm=>!/^#attack|hit:|dmg:/.test(mm.t)):[],cat:x.c.name||'Class',tags:['class',E.tagSlug(x.c.name)],mode:'passive',icon:'upgrade'};
      if(review&&ft){
        const ranks=[];let cost=ft.cost?{...ft.cost}:null;
        for(const t of ft.rankTables||[]){const row=t.slice(1).filter(r=>/^\d+$/.test(r[0])&&+r[0]<=x.L).sort((a,b)=>+a[0]-+b[0]).at(-1);if(!row)continue;
          ranks.push(...t[0].slice(1).map((h,j)=>{const value=row[j+1]||'—';const match=/^\+?(\d+|½)T$/.exec(value);const u=(x.def.units?.T||[]).find(z=>x.L>=z.min&&x.L<=z.max);const resolved=match&&u?Math.floor((match[1]==='½'?0.5:+match[1])*u.n)+'d'+u.s:null;return h+': '+value+(resolved?' ('+resolved+')':'');}));
          if(!x.def.valtarranExpanded&&(ft.toggle||/permanent, no activation/i.test(ft.text))){
            const addRank=(column,target,bt,convert)=>{const i=t[0].findIndex(h=>h.toLowerCase()===column.toLowerCase());if(i<1)return;const v=row[i]||'';if(!/^\+?\d+(?: ft)?$/.test(v))return;const n=parseInt(v);if(n>0)o.mods.push(m(target,convert?convert(n):n,bt));};
            addRank('STR enhancement','str','enhancement');addRank('Speed enhancement','speed','enhancement');
            if(/natural armor replaces weaker racial natural armor/i.test(ft.text))addRank('Natural armor','ac','natural',n=>Math.max(0,n-num(d.race?.nat)));
          }
          if(!x.def.valtarranExpanded&&/Cumulative permanent class-granted racial bonuses/i.test(ft.text)&&t[0].includes('HP per class HD')){for(const [h,target] of [['DEX','dex'],['CON','con'],['HP per class HD','hp_max']]){const j=t[0].indexOf(h),v=j>0?row[j]:'';if(/^\+?\d+$/.test(v))o.mods.push(m(target,parseInt(v)*(target==='hp_max'?x.L:1),'racial'));}}
          const costIdx=t[0].findIndex(h=>/^(RP|MP|PP|ki|cost)$/i.test(h));if(costIdx>0&&/^\d+$/.test(row[costIdx]))cost={amount:+row[costIdx],abbr:t[0][costIdx]};
        }
        if(ranks.length)o.desc='Current class level '+x.L+' — '+ranks.join(' · ')+'\n\n'+o.desc;
        const validActions=['swift','standard','move','fullround','immediate','free'];
        if(validActions.includes(ft.action)){
          const resource=(x.def.resources||[]).find(r=>r.recovery?.abbr===cost?.abbr);
          const rid=resource?'hb_'+E.slug(x.c.id||x.c.key||x.c.name)+'_'+E.slug(resource.abbr||resource.name)+'_rp':null;
          const pool=rid&&ch.pools.find(p=>p.id===rid);
          if(!cost||cost.amount===0||pool){const nextTurn=/^Level\s+\d+[^\n]*\|\s*Until start of next turn/i.test(ft.text);o.mode=ft.toggle||nextTurn?'toggle':'action';o.action=ft.action;o.kind=ft.toggle?'form':'ability';if(nextTurn)o.dur={v:'1',u:'rounds'};if(cost&&pool&&!(resource.recovery.ranks.filter(z=>z.level<=x.L).at(-1)||{}).unlimited)o.costs=[{pool:rid,amt:String(cost.amount)}];if(ft.oncePerRound)o.cd={v:'1',u:'rounds'};
            if(ft.requiresForm){const form=canonical(ft.requiresForm);o.requires=['sys_c'+x.i+'_f'+E.slug(form)];}
          }else o.desc='Cost pool not recognized; configure before use.\n\n'+o.desc;
        }
        o.desc+='\n\nImported reference: action and recognized resource cost are tracked; resolve attacks, saves, damage, positioning and special effects manually unless configured.';
      }else if(review)o.desc+='\n\nNo matching feature description was recognized; review the original document.';
      add('c'+x.i+'_f'+(review?E.slug(base):k++),o,{type:'class',id:key+':'+E.slug(base),srd:!x.c.homebrew,hb:!!x.c.homebrew,level:n.lv});
    }
    // homebrew class columns that mean something: AC bonus and speed bonus when unarmored
    if (x.c.homebrew && x.def.wisAC) add('c' + x.i + '_wisac', { name: 'Wisdom to AC', desc: 'Adds Wisdom modifier to AC while unarmored and unencumbered (from the class).', mods: [m('ac', '@wis.mod', 'untyped', { cond: '@unarmored' })], cat: x.c.name || 'Class', tags: ['class'] }, { type: 'class', id: 'wisac', hb: true });
    if (x.c.homebrew && x.row && x.row.cols) {
      const mapped=new Set((x.def.columnRules||[]).map(r=>r.column));
      for(const [i,r] of (window.TableRules?.mods(x.row,x.def.columnRules)||[]).entries())add('c'+x.i+'_mapped_'+i,{name:x.c.name+' — '+r.column,desc:'Approved class table mapping at level '+x.L,mods:[r.mod],cat:x.c.name,tags:['class'],mode:'passive'},{type:'class',id:'col:'+r.column,hb:true});
      for (const [cn, cv] of Object.entries(x.row.cols)) {
        if(mapped.has(cn)||x.def.explicitColumnMappings)continue;
        const ck = '@c' + x.i + '_' + E.slug(String(cn).replace(/\d+$/, '')).replace(/^_+|_+$/g, '');
        if (/^ac\b|ac bonus/i.test(cn) && D.firstInt(cv)) add('c' + x.i + '_acbonus', { name: (x.c.name || 'Class') + ' AC bonus', desc: 'From the class table (' + cn + ' column), while unarmored and unencumbered.', mods: [m('ac', ck, 'untyped', { cond: '@unarmored' })], cat: x.c.name || 'Class', tags: ['class'] }, { type: 'class', id: 'col:ac', hb: true });
        if (/speed|movement/i.test(cn) && D.firstInt(cv)) add('c' + x.i + '_speedbonus', { name: (x.c.name || 'Class') + ' speed bonus', desc: 'From the class table (' + cn + ' column), while unarmored and unencumbered.', mods: [m('speed', ck, 'enhancement', { cond: '@unarmored' })], cat: x.c.name || 'Class', tags: ['class'] }, { type: 'class', id: 'col:speed', hb: true });
      }
    }
  }
  const heirloom=D.equipped(d).find(it=>it.weapon&&it.srdId==='campaign-jack-fullblade');
  if(heirloom){for(const [id,name,desc] of [['horizontal','Horizontal Slash','Slashing; arching slash, reach one-third current movement speed.'],['vertical','Vertical Slash','Slashing; line 3 ft wide, reach two-thirds current movement speed.'],['thrust','Thrusting Stab','Piercing; line equal to full current movement speed. End at the far end of the attack line.']])add('jack_'+id,{name,desc:'Once per round. 2d6 + weapon damage + Dexterity modifier. '+desc+' Select affected creatures and move the token manually. No action cost or save assumed.',kind:'ability',cat:'Fullblade Techniques',mode:'action',uses:{max:'1',per:'round'},icon:'broadsword',tags:['fullblade','technique']},{type:'campaign-technique',id:'jack_'+id,item:heirloom.id,hb:true});}
  const whistle=D.equipped(d).find(it=>it.weapon&&it.srdId==='campaign-blackthorn-whistle-dagger');
  if(whistle)add('blackthorn_signal',{name:'Blackthorn Signal Codes',desc:'Whistling Throw: use the thrown dagger attack to roll a throw. Choose a trained signal (attack, pursue, hold, retreat, circle, defend, flank, found target). Signals are communication only; resolve companion actions separately.',kind:'ability',mode:'action',cat:'Blackthorn Equipment',icon:'daggers',tags:['signal']},{type:'campaign-technique',id:'blackthorn-signal',item:whistle.id,hb:true});
  // gear: armor, shields and magic items that are worn
  for (const it of D.equipped(d)) {
    const mods = [];
    if(it.armor)for(const [id,p] of Object.entries(Workshop35.properties)){
      if(p.skill&&it.enchantments?.includes(id))mods.push(m(sk(p.skill),5,'competence'));
    }
    if (it.armor && it.armor.kind && it.armor.kind !== 'shield') mods.push(m('ac', num(it.armor.bonus) + num(it.enh), 'armor'));
    if (it.armor && it.armor.kind === 'shield') mods.push(m('ac', num(it.armor.bonus) + num(it.enh), 'shield'));
    const im = it.approvedAutomation ? (it.mods||[]) : it.mods && it.mods.length ? it.mods : (FX.itemMods(it.name, it.bonus) || []);
    mods.push(...im.map((x) => Object.assign({}, x)));
    if (!mods.length && !it.armor) continue;
    add('item_' + it.id, { name: it.name, desc: it.desc || '', mods, icon: it.icon || (it.armor ? 'breastplate' : 'swap-bag'), kind: 'item', cat: 'Gear', tags: ['item'] }, { type: 'item', id: it.srdId || '', srd: !!it.srdId, hb: !!it.homebrew, item: it.id });
  }
  // creature templates (their numbers follow your Hit Dice)
  for (const t of d.templates || []) { const fx = window.Templates35 ? window.Templates35.effects(t, d, cc.level + num((d.race || {}).hd)) : null; if (!fx) continue; add('tpl_' + t.id, { name: t.name, desc: [t.summary || '', fx.notes || ''].filter(Boolean).join('. '), mods: (fx.mods || []).map((x) => Object.assign({}, x)), icon: 'person', kind: 'feat', cat: 'Templates', tags: ['template'] }, { type: 'template', id: t.id, srd: true, adds: Object.assign({}, fx.adds || {}, fx.adds && fx.adds.fastHealing ? { fastHealing: fx.adds.fastHealing } : {}) });
    if (fx.breath) add('tpl_' + t.id + '_breath', { name: 'Breath weapon (' + fx.breath.type + ')', desc: fx.breath.dice + ' ' + fx.breath.type + ', Reflex half (DC 10 + ½ HD + Con modifier). Once per day.', mode: 'action', action: 'standard', icon: 'dragon-breath', uses: { max: String(fx.breath.uses || 1), per: 'dawn' }, roll: { damage: fx.breath.dice }, cat: 'Templates', tags: ['template'] }, { type: 'template', id: t.id + ':breath', srd: true });
    if (fx.smite) add('tpl_' + t.id + '_smite', { name: 'Smite ' + fx.smite, desc: 'Once per day, one melee attack deals extra damage equal to your HD (' + cc.level + ') against a ' + fx.smite + ' foe.', mode: 'toggle', action: 'free', icon: 'sword-brandish', uses: { max: '1', per: 'dawn' }, mods: [m('dmg:*', String(cc.level))], dur: { v: '1', u: 'rounds' }, cat: 'Templates', tags: ['template'] }, { type: 'template', id: t.id + ':smite', srd: true }); }
  // bonuses written on the imported sheet (typed, so they don't double up with items of the same type)
  if (d.sheetMods && d.sheetMods.length) add('sheet_mods', { name: 'From your sheet', desc: 'Bonuses written on your character sheet when it was imported. Typed bonuses don’t stack with items of the same type, so nothing is counted twice.', mods: d.sheetMods.map((x) => Object.assign({}, x)), icon: 'scroll-unfurled', kind: 'feat', cat: 'Your sheet', tags: ['sheet'] }, { type: 'sheet', hb: true });
  // things you can use from your bags (potions, wands, charged items) can go on the hotbar
  for (const it of d.gear.items || []) if ((it.use || it.charges) && !it.dropped && !it.stored) add('use_' + it.id, { name: it.name, desc: (it.use && it.use.heal ? 'Heals ' + it.use.heal + '. ' : '') + (it.use && it.use.text ? it.use.text + ' ' : '') + (it.charges ? it.charges.cur + ' of ' + it.charges.max + ' charges left.' : (Number(it.qty) || 1) + ' left.'), icon: (window.Body35 ? window.Body35.iconOf(it) : 'potion-ball'), kind: 'item', cat: 'Items', mode: 'action', action: it.use && it.use.action ? it.use.action : 'standard', tags: ['item'] }, { type: 'item-use', itemUse: it.id, srd: !!it.srdId });
  // story boons (switch off when an oath is broken)
  for (const b of d.boons || []) add('boon_' + b.id, { name: b.name, desc: (b.text || '') + (b.oaths && b.oaths.length ? '\n\nOaths: ' + b.oaths.join('; ') : ''), mods: (b.mods && b.mods.length ? b.mods : FX.parseMods(b.text || '')).map((x) => Object.assign({}, x)), off: !!b.broken, icon: 'laurel-crown', kind: 'feat', cat: 'Boons and blessings', tags: ['boon'] }, { type: 'boon', id: b.id, hb: true, adds: b.adds || null });
  // body injuries
  for (const inj of (d.body && d.body.injuries) || []) if (!inj.healed) add('inj_' + inj.id, { name: inj.label || inj.type, desc: inj.note || '', mods: (inj.mods || []).map((x) => Object.assign({}, x)), icon: 'bandage-roll', kind: 'condition', cat: 'Injuries', mode: 'passive', tags: ['injury'] }, { type: 'injury', id: inj.id });
  // conditions and tactics (toggles you can switch on)
  for (const c of FX.CONDITIONS) add('cond_' + c.id, { name: c.name, desc: c.desc, mods: c.mods, icon: c.icon, kind: 'condition', mode: 'toggle', color: '#b5483b', ladder: c.ladder ? 'sys_cond_' + c.ladder : '', dur: c.dur || { v: '', u: 'rounds' }, tags: ['condition'] }, { type: 'condition', id: c.id, srd: true });
  if(window.CampaignRules35?.enabled(ch)||window.CampaignRules35?.dead(ch)){
    const fatigue=want.find(f=>f.id==='sys_cond_fatigued'), exhausted=want.find(f=>f.id==='sys_cond_exhausted');
    if(exhausted){exhausted.ladder='sys_cond_severe_exhaustion';exhausted.desc='Stage 2: −6 Str/Dex, half speed, no running or charging. 1 hour rest to Fatigued.';}
    if(fatigue)fatigue.desc='Stage 1: −2 Str/Dex, no running or charging. 8 hours rest to normal.';
    add('cond_severe_exhaustion',{name:'Severely Exhausted',desc:'Stage 3: −10 Str/Dex, quarter speed, −4 all saves, staggered; cannot run or charge. 12 hours rest to Exhausted.',kind:'condition',mode:'toggle',icon:'falling',mods:[m('str',-10),m('dex',-10),m('speed',0.25,'untyped',{op:'mul'}),m('#save',-4),m('act:fullround',0,'untyped',{op:'set'})],ladder:'sys_cond_fatal_exhaustion',tags:['fatigue']},{type:'condition',id:'severe_exhaustion'});
    add('cond_fatal_exhaustion',{name:'Fatal Exhaustion',desc:'Stage 4: dead. Ordinary healing and rest do not revive. DM must confirm resurrection.',kind:'condition',mode:'toggle',icon:'death-skull',tags:['fatigue','death']},{type:'condition',id:'fatal_exhaustion'});
  }
  for (const t of FX.TACTICS) add('tac_' + t.id, { name: t.name, desc: t.desc, mods: t.mods, icon: t.icon, kind: 'buff', cat: 'Tactics', mode: 'toggle', action: t.action || '', dur: t.dur || { v: '', u: 'rounds' }, tags: ['tactic'] }, { type: 'tactic', id: t.id, srd: true });
  // other modules (spellcasting extras…) add their own system features here
  for (const fn of FX.extraFeatures || []) { try { fn(ch, d, cc, add, want); } catch (e) { console.error('extra features', e); } }
  // merge: keep the player's state on features that already exist
  const old = new Map(ch.features.filter((f) => f.origin && f.origin.sys).map((f) => [f.id, f]));
  for (const f of want) {
    const o = old.get(f.id);
    if (o) { for (const k of ['on', 'left', 'usesLeft', 'n', 'cdLeft', 'startedAt', 'startRound', 'pin', 'usedAs', 'warned', 'src', 'trigAt']) if (o[k] !== undefined) f[k] = o[k]; if (f.mode === 'passive' && o.off && !(f.origin.type === 'boon')) f.off = o.off; }
    let override=d.featureOverrides?.[overrideKey(f)];if(!override&&f.origin?.type==='class'&&f.origin?.hb){const k=overrideKey(f);override=d.featureOverrides?.[k.replace('|class|','_b|class|')+'_b'];}if(override)Object.assign(f,E.clone(override));
  }
  const keepUser = ch.features.filter((f) => !(f.origin && f.origin.sys));
  ch.features = want.concat(keepUser);
  window.CampaignRules35?.sync(ch);
  // things features add: DR, resistances, immunities, senses (kept on the sheet for reference)
  const adds = { dr: [], er: [], immune: [], senses: [], vuln: [], fastHealing: 0 };
  for (const f of ch.features) {
    const a = f.origin && f.origin.adds; if (!a) continue;
    if (f.mode === 'passive' ? f.off : !f.on) continue;
    for (const k of ['dr', 'er', 'immune', 'senses', 'vuln']) if (a[k]) adds[k].push(...a[k].map((x) => (typeof x === 'object' ? Object.assign({ from: f.name }, x) : { text: x, from: f.name })));
    if (a.fastHealing) adds.fastHealing += a.fastHealing;
  }
  const vx=cc.list.find(x=>x.def.valtarranExpanded===1);
  if(vx){const p=ch.pools.find(p=>p.id==='hb_'+E.slug(vx.c.id||vx.c.key||vx.c.name)+'_fs');const hp=E.healthPool(ch); if(p&&vx.L>=15&&p.cur>=50){const con=E.compute(ch).stats.con?.mod??Math.floor((E.compute(ch).stats.con.value-10)/2); const fh=Math.max(0,vx.L>=35?2*con:vx.L>=25?con:Math.floor(con/2));adds.fastHealing+=fh;}}
  d.auto = adds;
};

/* ---------- attacks from weapons, unarmed strikes and natural attacks ---------- */
const DIE_STEPS = ['1', '1d2', '1d3', '1d4', '1d6', '1d8', '2d6', '3d6', '4d6', '6d6', '8d6', '12d6'];
const DIE10 = ['1d6', '1d8', '1d10', '2d8', '3d8', '4d8', '6d8', '8d8', '12d8'];
FX.sizeDice = (dmgM, sizeName) => {
  const steps = D.SIZES.indexOf(D.size(sizeName)) - 4; // relative to Medium
  if (!steps || !dmgM || /—|-/.test(dmgM) && !/\d/.test(dmgM)) return dmgM;
  return String(dmgM).split('/').map((dd) => {
    dd = dd.trim();
    let list = DIE_STEPS, i = list.indexOf(dd);
    if (i < 0) { list = DIE10; i = list.indexOf(dd); }
    if (i < 0) return dd;
    return list[Math.max(0, Math.min(list.length - 1, i + steps))];
  }).join('/');
};
const parseCrit = (s) => { const t = String(s || '×2').replace(/x/gi, '×'); const mr = /(\d+)\s*[–-]\s*20/.exec(t); const mm = /×\s*(\d+)/.exec(t); return { lo: mr ? +mr[1] : 20, mult: mm ? +mm[1] : 2 }; };
FX.parseCrit = parseCrit;
const critText = (lo, mult) => (lo < 20 ? lo + '–20' : '20') + '/×' + mult;
FX.syncAttacks = (ch, d, cc) => {
  const out = [];
  const fl = {};
  for (const f of ch.features) { const o = f.origin; if (o && o.flags && (f.mode !== 'passive' || !f.off)) Object.assign(fl, Object.fromEntries(Object.entries(o.flags).map(([k, v]) => [k, fl[k] && typeof v === 'string' ? fl[k] + ',' + v : v]))); }
  if(ch.features.some(f=>!f.off&&(f.origin?.id==='weapon-finesse'||E.tagSlug(f.name)==='weapon-finesse')))fl.finesse=true;
  const impCrit = String(fl.impCrit || '').split(',').filter(Boolean);
  const sz = D.sizeName(d);
  const weapons = D.equipped(d).filter((it) => it.weapon);
  const vx=cc.list.find(x=>x.def.valtarranExpanded===1); const vk=it=>[wtag(it.name),wtag(it.weapon?.base||'')].includes(wtag('Kōgyoku'));
  if(vx&&!d.gear.items.some(it=>it.weapon&&vk(it)))weapons.push({id:'valtarran_kogyoku',name:'Kōgyoku',weapon:{base:'Kōgyoku',dmg:'2d6',type:'slashing',twoHanded:true,crit:'19–20/×2'},equipped:true,proficient:true,note:'Class weapon. If not currently wielded, do not roll. Create an inventory Kōgyoku item to track equipment normally.'});
  const mainW = weapons.find((w) => w.hand !== 'off') || null, offW = weapons.find((w) => w !== mainW && w.hand === 'off') || null;
  const mk = (it, role) => {
    let w = it.weapon;let profEnh=0,profReach='';
    for(const x of cc.list){if(x.def.applyWeaponProgression===false)continue;for(const pr of x.def.weaponProgressions||[]){if(![wtag(it.name),wtag(w.base||'')].includes(wtag(pr.name)))continue;const r=pr.ranks.filter(a=>a.level<=x.L).sort((a,b)=>a.level-b.level).at(-1);if(!r)continue;const form=ch.features.find(f=>f.id==='sys_c'+x.i+'_f'+E.slug(pr.form));const active=!!(form&&form.on&&r.formDice);w=Object.assign({},w,{dmg:active?r.formDice:r.baseDice,crit:active?r.formCrit:r.baseCrit,twoHanded:pr.twoHanded,type:pr.damageType});profEnh=Math.max(profEnh,r.enhancement);}}
    const tags = ['weapon', w.ranged ? 'ranged' : 'melee', w.light ? 'light' : '', w.twoHanded ? 'two-handed' : '', role === 'off' ? 'off-hand' : '', w.unarmed ? 'unarmed' : '', w.monk ? 'monk' : '', (w.unarmed || w.monk) ? 'flurry' : ''].filter(Boolean);
    for (const t of [wtag(it.name), wtag(w.base || ''), wtag(String(it.name).split(/\s+/)[0])]) if (t !== 'w-' && !tags.includes(t)) tags.push(t);
    const finesse = !w.ranged && (fl.finesse && (it.srdId==='campaign-jack-fullblade'||w.light || w.unarmed || /rapier|whip|spiked chain/i.test(w.base || it.name)));
    const stat = w.ranged ? 'ranged' : finesse ? 'finesse' : 'melee';
    const enh = Math.max(num(it.enh),profEnh);
    const mw = it.masterwork && !enh ? 1 : 0;
    const strDmg = w.ranged ? (w.thrown || /sling/i.test(w.base || '') ? '@str.mod' : w.mighty ? 'min(@str.mod, ' + num(w.mighty) + ')' : '0') : (role === 'off' || role === 'off2') ? 'if(@str.mod > 0, floor(@str.mod/2), @str.mod)' : w.twoHanded ? 'if(@str.mod > 0, floor(@str.mod*1.5), @str.mod)' : '@str.mod';
    const crit = parseCrit(w.crit);
    let lo = crit.lo;
    if (!it.critFixed && (it.keen || it.enchantments?.includes('keen') || impCrit.some((t) => tags.includes(t))) && lo) lo = 21 - (21 - lo) * 2;
    const dice = String(FX.sizeDice(w.dmg || '1d4', sz)).split('/')[role === 'off2' ? 1 : 0] || '1d4';
    const extraDice = (it.extraDice || []).concat(Workshop35.dice(it)).map((x) => ({ d: x.d, type: x.type || '', nocrit:true }));
    const iterCap = 4;
    return E.blankAttack({ id: 'atk_' + it.id + (role === 'off' ? '_off' : role === 'off2' ? '_off2' : ''), name: it.name + (role === 'off' ? ' (off hand)' : role === 'off2' ? ' (other end)' : ''), icon: it.icon || (w.ranged ? 'bow-arrow' : w.unarmed ? 'punch' : 'broadsword'), tags, stat,
      enh: enh || 0, hit: String(mw) + (Number(it.hitMisc) ? ' + ' + Number(it.hitMisc) : '') + (it.proficient === false ? ' - 4' : ''), iter: String(it.iter || 5), count: it.attacks && role === 'main' ? String(it.attacks) : role === 'main' ? 'min(' + iterCap + ', max(1, 1 + floor((@bab - 1) / 5)))' : '1', dice: [{ d: dice, type: w.type || '' }].concat(extraDice), flat: (it.srdId==='campaign-jack-fullblade'?'floor(@dex.mod*1.5)':strDmg) + (it.dmgMisc ? ' + ' + it.dmgMisc : ''),
      crit: critText(lo, crit.mult), reach: w.ranged ? (w.range || '') : '', note: (it.note || '') + (finesse ? ' Weapon Finesse: uses Dex to hit.' : '') });
  };
  for (const it of weapons) {
    if (it === offW) continue;
    const a = mk(it, 'main'); a.sys = true; out.push(a);
    if(it.srdId==='campaign-blackthorn-whistle-dagger'){const thrown=mk({...it,weapon:{...it.weapon,ranged:true,thrown:true}},'main');Object.assign(thrown,{id:a.id+'_throw',name:it.name+' (thrown)',count:'1',reach:'20 ft. range increment',sys:true});out.push(thrown);}
    if (it.weapon.double) { const b = mk(it, 'off2'); b.sys = true; b.tags.push('off-hand', 'light', 'double'); b.count = '1 + @twf_extra'; out.push(b); }
  }
  if (offW) { const b = mk(offW, 'off'); b.sys = true; b.count = '1 + @twf_extra'; out.push(b); }
  if(vx){const a=out.find(a=>a.tags.includes(wtag('Kōgyoku')));if(a){const L=vx.L;const bank=ch.features.find(f=>f.id==='sys_c'+vx.i+'_fbankai')?.on; a.reach=bank?(L>=40?'25 ft':L>=35?'20 ft':L>=30?'15 ft':'10 ft'):L>=40?'15 ft':'';
    if(L>=3){const u=vx.def.units.T.find(z=>L>=z.min&&L<=z.max),mult=L>=40?4:L>=26?3:L>=14?2:1; const attack=E.clone(a);Object.assign(attack,{id:'atk_valtarran_ironclad',name:'Ironclad Thrust',count:'1',fid:'sys_c'+vx.i+'_fironclad_thrust',note:'Rolling it spends the Ironclad Thrust cost (1 RP, a standard action; free at 40). One attack; resolve the opposed STR check and the throw at the table. Bonus technique dice never multiply on crit.'});attack.dice.push({d:(u.n*mult)+'d'+u.s,type:'slashing',nocrit:true});attack.noExtra=true;out.push(attack);}
    // every other damaging technique gets its own roll, built from its table at the current class level
    const u=vx.def.units.T.find(z=>L>=z.min&&L<=z.max)||{n:1,s:6};
    const tDice=v=>{const mm=/^\+?(\d+|½)T\b/.exec(String(v||'').trim());if(!mm)return null;const n=Math.floor((mm[1]==='½'?0.5:+mm[1])*u.n);return n>0?n+'d'+u.s:null;};
    const strFlat=v=>{const t=String(v||'');if(/3×\s*STR/i.test(t))return '3*@str.mod';if(/2×\s*STR/i.test(t))return '2*@str.mod';if(/1½\s*STR/i.test(t))return 'floor(1.5*@str.mod)';return null;};
    const canon=n=>String(n||'').replace(/\s*\[B\]\s*$/i,'').trim();
    const SKIP=new Set(['Ironclad Thrust','Pressure Shift','Flashstep','Sovereign Counter','Crippling Assault [B]']);
    for(const ft of vx.def.features||[]){
      if(!ft.lvl||ft.lvl>L||SKIP.has(ft.name)||!(ft.rankTables||[]).length)continue;
      const t=ft.rankTables[0],h=t[0].map(x=>String(x).toLowerCase()),row=t.slice(1).filter(r=>/^\d+$/.test(r[0])&&+r[0]<=L).sort((a,b)=>+a[0]-+b[0]).at(-1);if(!row)continue;
      const col=re=>h.findIndex((x,i)=>i>0&&re.test(x));
      const fid='sys_c'+vx.i+'_f'+E.slug(canon(ft.name).toLowerCase());
      const areaI=col(/^(damage|damage \+ str mod|impact damage|total damage)$/), bonusI=col(/^(bonus damage|bonus|initial bonus|bonus per hit|bonus\/hit)$/), perI=col(/^per hit$/), atkI=col(/^attack$/), cntI=col(/^attacks$/);
      const cost=ft.cost&&ft.cost.amount?ft.cost.amount+' '+(ft.cost.abbr||'RP'):'no cost';
      const act={standard:'a standard action',fullround:'a full-round action',swift:'a swift action',immediate:'an immediate action'}[ft.action]||'an action';
      const info=t[0].slice(1).map((x,j)=>x+' '+(row[j+1]||'—')).join(' · ');
      const base={id:'atk_valtarran_'+E.slug(canon(ft.name).toLowerCase()),name:canon(ft.name),fid,icon:'broadsword'};
      if(areaI>0){
        const dmg=row[areaI],d1=tDice(dmg);if(!d1)continue;
        const flat=h[areaI]==='damage + str mod'?'@str.mod':(strFlat(dmg)||'0');
        const area=E.clone(a);Object.assign(area,base,{count:'1',hit:'0',iter:'0',dice:[{d:d1,type:/kid|spirit|mortal ties/i.test(ft.text)?'spiritual':'force',nocrit:true}],flat,crit:'—',tags:(a.tags||[]).filter(x=>x!=='melee').concat(['area','technique']),
          note:'Level '+L+': '+info+'. No weapon damage: everyone in the area saves (usually Reflex half, DC 10 + class level + STR mod; Kidō uses INT). Rolling it spends '+cost+' ('+act+').'});
        area.area=true;area.noExtra=true;area.enh=0;area.tags=(area.tags||[]).filter(t=>!/^w-/.test(t)&&t!==wtag('Kōgyoku')&&t!=='weapon');
        const phys='10 + '+L+' + @str.mod', kido='10 + '+L+' + @int.mod';
        if(/Reflex half/i.test(ft.text))area.save={kind:'Reflex',half:true,dc:phys};
        else if(/Fortitude save or stun/i.test(ft.text))area.save={kind:'Fortitude',effect:'stunned 1 round',dc:phys};
        if(/melee touch/i.test(ft.text)){area.area=false;area.hit='@bab + @str.mod';area.save=null;area.note='Level '+L+': '+info+'. Melee touch attack, then an opposed grapple check; on a win this is the total slam damage. Rolling it spends '+cost+' ('+act+').';}
        if(/ranged touch/i.test(ft.text)){area.area=false;area.save={kind:'Fortitude',effect:'healing suppression and the tether',dc:kido};area.hit='@bab + @dex.mod';area.note=area.note.replace('No weapon damage: everyone in the area saves (usually Reflex half, DC 10 + class level + STR mod; Kidō uses INT)','Ranged touch attack; Fortitude save (DC 10 + class level + INT mod) against the binding');}
        out.push(area);continue;
      }
      const bv=bonusI>0?row[bonusI]:(perI>0?row[perI]:null);
      const atk=E.clone(a);Object.assign(atk,base,{count:cntI>0&&/^\d+$/.test(row[cntI])?row[cntI]:'1',iter:'0',tags:(a.tags||[]).concat(['technique']),
        note:'Level '+L+': '+info+'. Rolling it spends '+cost+' ('+act+'). Bonus technique dice never multiply on a crit.'+(ft.requiresForm?' Needs Bankai active.':'')});
      const bd=tDice(bv);if(bd)atk.dice=atk.dice.concat([{d:bd,type:'slashing',nocrit:true}]);atk.noExtra=true;
      const ab=atkI>0?parseInt(String(row[atkI]).replace('+',''),10):0;if(ab)atk.hit=String(atk.hit||'0')+' + '+ab;
      if(/touch attack/i.test(ft.text))atk.note+=' Touch attack.';
      // penalties from the table: "−2/−2/−9" per attack, or one value for every attack
      const penI=col(/^(penalty|first penalty)$/);
      if(penI>0){const pv=String(row[penI]||'').replace(/−/g,'-').trim();if(pv.includes('/'))atk.pens=pv.split('/').map(x=>parseInt(x,10)||0);else{const n=parseInt(pv,10);if(n)atk.hit=String(atk.hit||'0')+' + ('+n+')';}}
      // a save the technique forces on a hit, with its DC
      const physDC='10 + '+L+' + @str.mod', rider=(re,kind,effect)=>{if(!atk.save&&re.test(ft.text))atk.save={kind,effect,dc:physDC};};
      rider(/Fort(?:itude)? save or brief launch/i,'Fortitude','launched and prone');
      rider(/Fort(?:itude)? save prevents push/i,'Fortitude','pushed');
      rider(/Fort(?:itude)? save or prone/i,'Fortitude','prone');
      rider(/Fortitude save or prone/i,'Fortitude','prone');
      rider(/Fortitude save or cannot use arm/i,'Fortitude','no arm attacks or shields');
      rider(/Fortitude save or fall prone/i,'Fortitude','prone');
      out.push(atk);
    }
  }}
  // unarmed strike is always there
  if (!weapons.some((w) => w.weapon.unarmed)) {
    const monkX = cc.list.find((x) => (x.c.key || '') === 'monk');
    const hbX = cc.list.find((x) => x.c.homebrew && x.row && x.row.cols && Object.keys(x.row.cols).some((k) => /unarmed/i.test(k)));
    let dmg = D.size(sz).name === 'Small' ? '1d2' : '1d3', note = fl.ius || monkX || hbX ? '' : 'Nonlethal unless you have Improved Unarmed Strike.';
    const pick = monkX || hbX;
    if (pick && pick.row && pick.row.cols) { const k = Object.keys(pick.row.cols).find((c) => /unarmed/i.test(c)); if (k && /d\d/.test(pick.row.cols[k])) dmg = pick.row.cols[k].replace(/[^\dd+]/g, ''); }
    const u = E.blankAttack({ id: 'atk_unarmed', name: 'Unarmed strike', icon: 'punch', tags: ['weapon', 'melee', 'unarmed', 'light', 'monk', 'flurry', 'w-unarmed-strike', 'w-unarmed'], stat: fl.finesse ? 'finesse' : 'melee', hit: '0', iter: '5', count: 'min(4, max(1, 1 + floor((@bab - 1) / 5)))', dice: [{ d: dmg, type: 'bludgeoning' }], flat: '@str.mod', crit: critText(impCrit.some((t) => ['w-unarmed-strike', 'w-unarmed'].includes(t)) ? 19 : 20, 2), note });
    u.sys = true; out.push(u);
  }
  // natural attacks from race or forms
  const tplNat = (d.templates || []).flatMap((t) => { const fx = window.Templates35 ? window.Templates35.effects(t, d, cc.level + num((d.race || {}).hd)) : null; return (fx && fx.natural) || []; });
  for (const n of (d.natural || []).concat((d.race && d.race.natural) || [], tplNat)) {
    const a = E.blankAttack({ id: 'atk_nat_' + E.slug(n.name), name: n.name, icon: n.icon || 'claw-slashes', tags: ['natural', 'melee', n.primary === false ? 'secondary' : 'primary'], stat: 'melee', hit: n.primary === false || weapons.length ? (fl.multiattack ? '-2' : '-5') : '0', iter: '0', count: String(n.count || 1), dice: [{ d: n.dice || '1d4', type: n.type || '' }], flat: n.primary === false || weapons.length ? 'if(@str.mod > 0, floor(@str.mod/2), @str.mod)' : '@str.mod', crit: '20/×2' });
    a.sys = true; out.push(a);
  }
  // keep the player's own attacks
  const keepUser = ch.attacks.filter((a) => !a.sys && !String(a.id).startsWith('atk_') || (a.user));
  ch.attacks = out.concat(keepUser.filter((a) => !out.some((o) => o.id === a.id)));
  // two-weapon fighting numbers used by the toggles
  const twfStat = ch.stats.find((s) => s.id === 'twf_extra');
  const extra = (fl.itwf ? 1 : 0) + (fl.gtwf ? 1 : 0);
  if (!twfStat) ch.stats.push(E.blankStat({ id: 'twf_extra', name: 'Extra off-hand attacks', base: extra, section: 'Hidden', sys: true })); else twfStat.base = extra;
  const tw = ch.features.find((f) => f.id === 'sys_tac_twoweapon'), dw = ch.features.find((f) => f.id === 'sys_tac_doubleweapon');
  const offLight = (offW && offW.weapon.light) || !offW;
  const pMain = fl.twf ? (offLight ? -2 : -4) : (offLight ? -4 : -6), pOff = fl.twf ? (offLight ? -2 : -4) : (offLight ? -8 : -10);
  const penal = [m('hit:#weapon', pMain, 'untyped', { note: 'main hand' }), m('hit:#off-hand', pOff - pMain, 'untyped', { note: 'off hand' })];
  if (tw) { tw.mods = penal.map((x) => Object.assign({}, x)); tw.desc = 'Main hand ' + pMain + ', off hand ' + pOff + (fl.twf ? ' (Two-Weapon Fighting)' : '') + '. Off-hand attacks add half your Strength bonus to damage.' + (fl.twd ? ' +1 shield AC (Two-Weapon Defense).' : ''); if (fl.twd) tw.mods.push(m('ac', 1, 'shield')); }
  if (dw) { dw.mods = penal.map((x) => Object.assign({}, x)); dw.desc = 'Both ends: main ' + pMain + ', other end ' + pOff + ' (the off end counts as light).'; if (fl.twd) dw.mods.push(m('ac', 1, 'shield')); }
};
})();

;(function(root){const D=root.D35,E=root.Engine;const sync=D.sync,load=D.loadInfo,skills=D.skillDefs;D.skillDefs=d=>{const rows=skills(d);if(d.race?.id==='campaign-clovenborn')for(const row of rows)if(['disable_device','open_lock'].includes(row.key))row.trained=false;return rows;};D.loadInfo=(ch,V)=>{if(ch.d35?.race?.id!=='campaign-viltrumite')return load(ch,V);const actual=V?.stats?.str?.value??(Number(ch.d35.abil.str.base||0)+6);const v={...(V||{}),stats:{...(V?.stats||{}),str:{value:actual+4}}};return load(ch,v);};
D.sync=function(ch,...args){const d=ch.d35;if(d){const r=d.race;if(r&&['campaign-red-oni','campaign-viltrumite','campaign-clovenborn'].includes(r.id))r.hd=0;const approved=root.__SRD?.races?.find(x=>x.id===r?.id&&x.src==='campaign-homebrew');if(approved){r.traits=approved.traits.slice();r.abil={...approved.abil};r.nat=approved.nat||0;r.ctype=approved.ctype||r.ctype;r.favored=approved.favored||r.favored;}
for(const it of d.gear?.items||[]){if(it.srdId!=='campaign-jack-fullblade')continue;if(it.name==='Fullblade (Jack Kures)')it.name='Family Heirloom Fullblade';if(it.weapon){it.weapon.base='Family Heirloom Fullblade';it.weapon.dmg ||= '2d8';it.weapon.crit ||= '19–20/×2';it.weapon.twoHanded=true;}it.campaignDurability ||= {hardness:8,hp:15,max:30};}
}const out=sync.call(D,ch,...args);return out;};
})(window);

;(function(root){'use strict';const D=root.D35,E=root.Engine,S=root.SRD,FX=root.FX35;
const key=f=>E.tagSlug(f.name||'');const is=(f,id)=>f.origin?.id===id||key(f)===id;const active=f=>!f.off&&(f.kind==='feat'||f.origin?.type==='feat');
const isPsi=f=>active(f)&&!f.origin?.sys&&((f.tags||[]).some(t=>E.tagSlug(t)==='psionic')||(S.get('feats',f.origin?.id)?.types||[]).some(t=>E.tagSlug(t)==='psionic')||is(f,'psionic-body'));
FX.actualHitDice=ch=>{const d=ch.d35;if(!d)return 0;const race=d.race||{};const rhd=['campaign-red-oni','campaign-viltrumite','campaign-clovenborn'].includes(race.id)?0:Math.max(0,Math.floor(Number(race.hd)||0));return Math.max(0,Math.floor(Number(D.calcClasses(d).level)||0))+rhd;};
FX.applyHpFeats=ch=>{const fs=ch.features||[], count=fs.filter(isPsi).length;for(const [id,v,note] of [['improved-toughness',String(FX.actualHitDice(ch)),'PGM Improved Toughness'],['psionic-body',String(2*count),'PGM Psionic Body']]){const all=fs.filter(f=>active(f)&&is(f,id));for(let i=0;i<all.length;i++){const f=all[i];f.mods=(f.mods||[]).filter(m=>m.note!==note);if(i===0&&!f.mods.some(m=>m.t==='max:hp'||m.t==='hp_max'))f.mods.push({t:'max:hp',v,bt:'untyped',op:'add',note});}}};
FX.flightManeuverability=(ch)=>{const ranks=['clumsy','poor','average','good','perfect'],base=String(ch.d35?.speed?.flyMan||'average').toLowerCase(),has=(ch.features||[]).some(f=>active(f)&&is(f,'improved-flight'));return ranks[Math.min(4,Math.max(0,ranks.indexOf(base))+(has?1:0))];};
const old=D.sync;D.sync=function(ch,...args){if(ch?.d35&&Array.isArray(ch.d35.classes))FX.applyHpFeats(ch);const result=old.call(this,ch,...args);if(ch?.d35)FX.applyHpFeats(ch);return result;};
})(window);

/* 0.3.33. Shared feat checks and sheet modifiers. Recomputed from current sources on each sync.
   Keep feat records, homebrew and overrides intact. */
;(function(root){
'use strict';
const D=root.D35,E=root.Engine,FX=root.FX35,F=FX.FEATS;
const R=root.Rules33={};
const standard=f=>!!f&&!f.off&&!f.origin?.sys&&(f.kind==='feat'||f.origin?.type==='feat');
R.key=f=>String(f.origin?.id||E.tagSlug(f.name||'')).replace(/^sup-feat-/,'');
R.all=(ch,k)=>(ch.features||[]).filter(f=>standard(f)&&R.key(f)===k);
R.has=(ch,k)=>R.all(ch,k).length>0;
R.hd=ch=>FX.actualHitDice(ch);
const norm=x=>String(x||'').toLowerCase().trim();
R.practiced=(ch,c,kind,base)=>{
 const pool=ch.d35.classes.filter(k=>k.def?.[kind]?.abil&&k.level>0);
 const picked=R.all(ch,kind==='psi'?'practiced-manifester':'practiced-spellcaster').some(f=>{
   const a=norm(f.origin?.choice);return a?[c.id,c.name,c.key].some(t=>norm(t)===a):pool.length===1&&pool[0]===c;
 });
 return picked?Math.min(4,Math.max(0,R.hd(ch)-base)):0;
};
R.bond=(ch,c)=>{
 const animals=(ch.d35.companions||[]).filter(z=>z.kind==='animal');
 return R.has(ch,'natural-bond')&&c.kind==='animal'&&(animals.length===1||ch.d35.bond33===c.id);
};
R.status=e=>{
 if(e.referenceOnly)return 'Reference · GM review';
 if(e.automation)return e.automation;
 const id=String(e.id).replace(/^sup-feat-/,'');
 if(FX.METAMAGIC[id]!=null)return 'Metamagic';
 if(['psicrystal-containment','psionic-meditation','psionic-talent','power-specialization','greater-power-specialization','power-penetration','greater-power-penetration','psionic-endowment','greater-psionic-endowment','overchannel','talented','narrow-mind','speed-of-thought','wild-talent','improved-psicrystal','psionic-affinity','autonomous'].includes(id))return 'Conditional · sheet or power panel';
 const x=F[e.id]?.('')||{};
 return x.needsChoice?'Choose '+x.needsChoice:x.mode&&x.mode!=='passive'?'Action or toggle':x.flags||x.adds?'Conditional':x.mods?.length?'Sheet modifier':'Review effect';
};
for(const [key,choice] of [['practiced-spellcaster','casting class'],['sup-feat-practiced-manifester','manifesting class'],['domain-focus','domain']])F[key]=()=>({needsChoice:choice,multi:true});
for(const key of ['psionic-talent','expanded-knowledge','improved-psicrystal','extra-wild-shape','sup-feat-extra-rage'])F[key]??=()=>({multi:true});
const M=(t,v,bt='untyped',o={})=>({t,v:String(v),bt,op:'add',...o});
const oldClass=FX.CLASS;
const plus=(cls,fn)=>{const base=oldClass[cls];oldClass[cls]=(x,d)=>[...(base?.(x,d)||[]),...fn(x,d)];};
const bonus=(name,n,desc)=>({key:'bonus33',name:name+' ('+n+')',desc,mode:'passive',kind:'ability'});
plus('fighter',x=>[bonus('Fighter bonus feats',1+Math.floor(x.L/2),'Choose fighter bonus feats at level 1 and every even fighter level.')]);
plus('wizard',x=>[{key:'scribe33',name:'Scribe Scroll',mode:'passive',desc:'Wizard item creation feat. Check the scroll and crafting costs.'},...(x.L>=5?[bonus('Wizard bonus feats',Math.floor(x.L/5),'Select a permitted bonus feat every five wizard levels.')]:[])]);
plus('psion',x=>[bonus('Psion bonus feats',1+Math.floor(x.L/5),'Choose a psionic, metapsionic or psionic item creation feat at 1st and every five levels.')]);
plus('psychic-warrior',x=>[bonus('Psychic warrior bonus feats',1+(x.L>=2?1:0)+Math.floor(x.L/5),'Bonus feat at 1st, 2nd and every five levels thereafter.')]);
plus('ranger',x=>[...(x.L>=3?[{key:'endurance33',name:'Endurance',mode:'passive',mods:[M('fort',4,'untyped',{sit:true,note:'Endurance checks against qualifying environmental dangers'})]}]:[]),...(x.L>=9?[{key:'evasion33',name:'Evasion',mode:'passive',desc:'While in light or no armor, qualifying successful Reflex saves prevent all damage. Adjudicate before applying damage.'}]:[])]);
plus('druid',x=>x.L>=16?[{key:'elemental33',name:'Elemental wild shape',kind:'form',mode:'toggle',action:'standard',uses:{max:String(x.L>=20?3:x.L>=18?2:1),per:'dawn'},dur:{v:String(x.L),u:'hours'},desc:'Separate daily elemental uses. Choose the form and apply its statistics.'}]:[]);
plus('wilder',x=>x.L>=3?[{key:'euphoria33',name:'Surging euphoria',kind:'buff',mode:'toggle',action:'',mods:['hit:*','dmg:#weapon','#save'].map(k=>M(k,x.L>=19?3:x.L>=11?2:1,'morale')),desc:'Enable after a successful wild surge. End after the appropriate number of rounds. Resolve enervation separately.'}]:[]);
FX.extraFeatures=FX.extraFeatures||[];
FX.extraFeatures.push((ch,d,cc,add,want)=>{
 const has=k=>R.has(ch,k),num=k=>R.all(ch,k).length;
 const use=(id,note,mods)=>add('rules33_'+id,{name:note,kind:'ability',cat:'Applied bonuses',mode:'passive',mods},{type:'rules33',id});
 for(const x of cc.list){
  const cast=x.def.cast;if(!cast?.abil)continue;
  const cl=cast.clHalf||(+cast.clAdj===-3&&/^(Pal|Rgr)$/.test(cast.list||''))?Math.floor(x.L/2):Math.max(0,x.L+(+cast.clAdj||0));
  const inc=R.practiced(ch,x.c,'cast',cl);
  if(inc)use('practice_'+x.i,'Practiced Spellcaster · '+x.c.name,[M('c'+x.i+'_cl',inc)]);
 }
 for(const g of want){
  if(g.origin?.type!=='class'||g.origin?.hb)continue;
  const key=String(g.origin.id).split(':')[1];
  if(['wildshape','elemental33'].includes(key)){
   const elem=key==='elemental33',x=cc.list.find(z=>z.c.key==='druid');
   if(!elem&&x)g.uses.max=String([5,6,7,10,14,18].filter(l=>x.L>=l).length);
   g.uses.max=String(Number(g.uses.max)+num('extra-wild-shape')*(elem?1:2));
   if(has('fast-wild-shape'))g.action='move';
   if(has('natural-spell'))g.desc+=' Natural Spell allows casting in wild shape. Check components.';
  }
  if(key==='turn'&&has('quicken-turning'))g.action='free';
  if(key==='rage'&&has('extra-rage'))g.uses.max=String(Number(g.uses.max)+2*num('extra-rage'));
 }
 if(has('menacing-demeanor'))use('menacing','Menacing Demeanor',[M('sk_intimidate',4)]);
 if(has('autonomous'))use('auto','Autonomous',[M('sk_autohypnosis',2),M('sk_knowledge_psionics',2)]);
 if(has('psionic-affinity'))use('psiAffinity','Psionic Affinity',[M('sk_psicraft',2),M('sk_use_psionic_device',2)]);
 if(d.pgmPsi?.focus){
  for(const f of R.all(ch,'focused-skill-user')){
   const ids=String(f.origin?.choice||'').split(',').filter(k=>k.startsWith('sk_')&&+d.skills?.[k.slice(3)]?.ranks>0);
   if(ids.length)use('skills_'+f.id,'Focused Skill User',ids.map(k=>M(k,2,'competence')));
  }
  const shield=D.shieldWorn(d),armor=D.armorWorn(d);
  if(has('focused-shield')&&shield)use('readyshield','Focused Shield',[M('ac',1),M('touch',-1)]);
  if(has('deflective-armor')&&armor?.armor?.kind==='heavy')use('armor','Deflective Armor',[M('touch',E.num(armor.armor.bonus)+E.num(armor.enh))]);
 }
 // User rules attach directly to their source. The engine already handles toggles, timing and stacking.
 for(const f of [...want,...ch.features.filter(f=>!f.origin?.sys)]){
  if(f.mods?.some(m=>m.r33))f.mods=f.mods.filter(m=>!m.r33);
  if(!Array.isArray(d.rules33))continue;
  for(const r of d.rules33){
   if(r.source!==f.id||r.key!==(f.origin?.id||'')||!['passive','toggle'].includes(f.mode))continue;
   const cl=r.scale==='hd'?R.hd(ch):cc.list.find(x=>x.c.id===r.scale)?.L;
   if(r.scale&&cl==null)continue;
   if(!(ch.stats||[]).some(s=>s.id===r.target)||!Number.isSafeInteger(r.flat)||!Number.isSafeInteger(r.step)||!Number.isSafeInteger(r.inc)||r.step<1)continue;
   f.mods=f.mods||[];f.mods.push(M(r.target,r.flat+(r.scale?Math.floor(cl/r.step)*r.inc:0),r.type,{r33:true,note:'Linked bonus'}));
  }
 }
});
// Shared class uses. Normal activations and dependencies are checked before charging.
const wild33={'cheetahs-speed':['speed',50,60],'eagles-wings':['fly',60,60],'elephants-hide':['ac',7,10]};
for(const [id,[t,v,minutes]] of Object.entries(wild33))F[id]=()=>({
 mode:'toggle',action:'standard',dur:{v:String(minutes*10),u:'rounds'},mods:[M(t,v,'untyped',{op:'set',note:'Wild feat'})],desc2:'Costs one normal Wild Shape use. Verify form requirements and any conditional effects.'
});
F['sup-feat-privileged-energy']=()=>({needsChoice:'energy'});
F['sup-feat-focused-skill-user']=()=>({needsChoice:'three trained skills',multi:true});
F['extra-music']=()=>({multi:true});F['sup-feat-extra-smiting']=()=>({multi:true});
const activate33=E.activate;
E.activate=function(ch,id,ev,opts={}){
 const f=ch.features.find(x=>x.id===id);
 if(!ch.d35||!f||f.on||f.mode==='passive'||opts.free)return activate33.call(this,ch,id,ev,opts);
 const k=f.origin?.id,isWild=f.origin?.type==='feat'&&Object.hasOwn(wild33,k),music=k==='bard:courage',turn=['paladin:turn','cleric:turn'].includes(k)&&R.has(ch,'quicken-turning');
 const uses=music?'bard:music':isWild?'druid:wildshape':null;
 const shared=uses&&ch.features.find(x=>x.origin?.id===uses),left=shared?E.usesLeft(E.compute(ch),shared):0;
 const clock=ch.combat,limit=turn?'turn33':isWild||k==='druid:wildshape'||k==='druid:elemental33'?'wild33':null;
 const warn=text=>{ev.push({type:'toast',text,kind:'warn'});return false;};
 if(!opts.force){
  if(uses&&!left)return warn('No '+(music?'Bardic Music':'Wild Shape')+' uses left.');
  if(clock?.inCombat&&limit&&clock.used?.[limit])return warn((turn?'Quickened turning':'Wild Shape or a wild feat')+' was already used this round.');
 }
 const used=activate33.call(this,ch,id,ev,opts);
 if(used){
  if(limit&&clock?.inCombat)(clock.used??={})[limit]=1;
  if(shared&&left>0){shared.usesLeft=left-1;E.log(ch,shared.name+' · '+(left-1)+' uses remaining','info');}
 }
 return used;
};
FX.extraFeatures.push((ch,d,cc,add,want)=>{
 for(const f of ch.features){
  if(!f.origin||f.origin.type!=='feat')continue;
  if(f.origin.id==='elephants-hide'){
   const nat=f.mods?.find(m=>m.note==='Wild feat');
   if(nat)Object.assign(nat,{op:'add',bt:'natural',v:String(Math.max(0,7-E.num(d.race?.nat)))});
  }
 }
 const H=key=>R.has(ch,key),n=key=>R.all(ch,key).length;
 for(const f of want){
  if(f.origin?.type!=='class'||f.origin?.hb)continue;
  const id=f.origin.id;
  if(id==='lurk:augment33')f.uses.max+=' + '+(3*n('lurk-augment-extra'));
  if(id==='paladin:smite'&&H('extra-smiting'))f.uses.max=String(+f.uses.max+2*n('extra-smiting'));
  if(id==='bard:music'&&H('extra-music'))f.uses.max=String(+f.uses.max+4*n('extra-music'));
  if(id==='bard:courage')f.desc+=' Costs one use of Bardic Music.';
  if(id==='cleric:turn'||id==='paladin:turn'){
   if(H('improved-turning')&&f.roll){f.roll.damage+=' + 1';f.desc+=' Improved Turning adds one effective level to turning and one HD to the damage roll.';}
  }
  const key=id==='paladin:layonhands'?'paladin':id==='monk:wholeness'?'monk':'';
  if(!key)continue;
  const L=cc.list.find(x=>x.c.key===key)?.L;if(!L)continue;
  f.uses={max:key==='monk'?String(L*2):L+' * max(0, @cha.mod)',per:'dawn'};
  f.desc+=' Uses track individual points of healing. Choose an amount when activating.';
 }
});
// Complete Psionic, tables 1-2, 1-3 and 1-5. Populate native definitions on old and new sheets.
const lurkPP=[1,2,3,5,7,11,15,19,23,27,35,43,51,59,67,79,91,103,115,127];
const mindPP=[0,0,0,0,4,6,8,10,12,14,18,22,26,30,35,40,45,50,55,62];
const mindKnown=[0,0,0,0,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9];
R.extended=c=>!!c&&!c.homebrew&&['lurk','ardent','divine-mind'].includes(c.key)&&c.def?.srdId===c.key;
function ensure(c){
 if(!R.extended(c)||!c.def.table?.length||c.def.cpAuto33)return c;
 const def=c.def,key=c.key,mind=key==='divine-mind',ard=key==='ardent';
 def.psi=def.psi||{abil:key==='lurk'?'int':'wis'};
 for(const row of def.table){
  const L=+row.lvl;
  if(L<1||L>20)continue;
  row.cols??={};
  if(!ard)row.pp=String((mind?mindPP:lurkPP)[L-1]);
  row.cols['Powers Known']=String(ard?L+1:mind?mindKnown[L-1]:L);
  delete row.cols['Powers known'];
  row.cols['Maximum Power Level Known']=String(mind?Math.max(0,Math.floor((L-2)/3)):ard?Math.min(9,Math.ceil(L/2)):Math.min(6,Math.ceil(L/3)));
  if(row.special)row.special=row.special.replace(/;? ?Supplemental class:.*$/i,'');
  if(mind)row.special=({1:'Psychic aura, Wild Talent, Mantle',4:'Divine grace',5:'Manifesting',6:'Mantle',8:'Change aura',10:'Second aura',12:'Mantle',14:'Change aura',18:'Change aura',20:'Third aura'})[L]||'';
  if(key==='lurk')row.special=({1:'Lurk augment',2:'Psionic sneak attack',6:'Initiative boost',9:'Evasion',15:'Slippery mind'})[L]||'';
 }
 def.cpAuto33=true;
 return c;
}
const sr33=D.classFromSRD,ds33=D.sync;
D.classFromSRD=(...args)=>ensure(sr33(...args));
D.sync=function(ch,...args){
 for(const c of ch?.d35?.classes||[])ensure(c);
 return ds33.call(this,ch,...args);
};
plus('lurk',(x,d)=>{
 const out=[{key:'augment33',name:'Lurk augment',mode:'action',action:'swift',uses:{max:x.L+' + @int.mod',per:'dawn'},desc:'Tracks one augment per activation. Resolve the chosen effect and PP manually.'}];
 if(x.L>=6)out.push({key:'lurkinit33',name:'Initiative boost',mode:'passive',mods:[M('init','max(0, @int.mod)')]});
 if(x.L>=2){
  const dice=1+Math.floor((x.L-2)/5);
  out.push({key:'lurksneak33',name:'Psionic sneak attack +'+dice+'d6',mode:'toggle',action:'free',desc:'Enable on qualifying attacks. Requires personal focus.',dur:{v:'1',u:'rounds'},mods:d.pgmPsi?.focus?[M('dice:*',0,'untyped',{dice:dice+'d6',dtype:'psionic sneak attack',nocrit:true})]:[]});
 }
 return out;
});
plus('divine-mind',(x,d)=>{
 const L=x.L,n=1+Math.floor(L/5),out=[{key:'wildtalent33',name:'Wild Talent',mode:'passive',desc:'Two extra PP, included in your reserve.'}];
 if(L>=4&&!d.classes.some(c=>c.key==='paladin'&&c.level>=2))out.push({key:'grace33',name:'Divine grace',mode:'passive',mods:[M('#save','max(0, @cha.mod)')]});
 const a=(key,name,mods)=>({key:'aura33_'+key,name:'Psychic aura · '+name,mode:'toggle',action:L<8?'':L<14?'standard':L<18?'move':'swift',mods,desc:'Radius '+Math.min(50,5*Math.ceil(L/2))+' ft. Personal bonuses only. Apply allies separately.'+(L<8?' Changes require an hour of meditation.':'')});
 out.push(a('attack','Attack',[M('hit:*',n,'morale'),M('dmg:*',n,'morale')]),a('defense','Defense',[M('ac',n,'morale')]),a('perception','Perception',['init','sk_listen','sk_spot'].map(t=>M(t,n+1,'morale'))));
 return out;
});
const actClass33=E.activate;
E.activate=function(ch,id,ev,opts={}){
 const f=ch.features.find(g=>g.id===id),key=f?.origin?.id;
 if(!f?.on&&!opts.force){
  let reason='';
  if(key==='lurk:lurksneak33'&&!ch.d35?.pgmPsi?.focus)reason='Gain psionic focus before using psionic sneak attack.';
  if(key?.startsWith?.('divine-mind:aura33_')){
   const L=ch.d35.classes.find(c=>c.key==='divine-mind')?.level||1;
   if(L<8&&ch.combat?.inCombat)reason='Aura changes require an hour of meditation at this level.';
   if(ch.features.filter(g=>g.on&&g.origin?.id?.startsWith?.('divine-mind:aura33_')).length>=(L>=20?3:L>=10?2:1))reason='End another psychic aura first.';
  }
  if(reason){ev.push({type:'toast',text:reason,kind:'warn'});return false;}
 }
 return actClass33.call(this,ch,id,ev,opts);
};
})(window);
