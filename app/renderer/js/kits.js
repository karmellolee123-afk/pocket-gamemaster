/* Starter kits: optional, one-click bundles of plain data. Nothing here is a hard rule;
   every stat, type and feature they add can be edited or deleted afterwards. */
(function () {
'use strict';
const E = window.Engine;
const MOD = 'floor((@value-10)/2)';
const st = (id, name, o) => Object.assign({ id, name }, o);
const ab = (id, name, abbr) => st(id, name, { abbr, base: 10, mod: MOD, tags: ['ability'], section: 'Abilities', display: 'score' });
const tog = (id, name, icon, o) => Object.assign({ id, name, icon, mode: 'toggle', kind: 'buff' }, o);
const cond = (id, name, icon, desc, mods, o) => Object.assign({ id, name, icon, mode: 'toggle', kind: 'condition', color: '#b5483b', desc, mods: mods || [] }, o);
const m = (t, v, bt, o) => Object.assign({ t, v: String(v), bt: bt || 'untyped', op: 'add' }, o);
const atk = (v, bt) => [m('#attack', v, bt), m('hit:*', v, bt)];

const BT35 = [
  ['untyped', 'Untyped', 'stack'], ['alchemical', 'Alchemical'], ['armor', 'Armor'], ['circumstance', 'Circumstance', 'stack'],
  ['competence', 'Competence'], ['deflection', 'Deflection'], ['dodge', 'Dodge', 'stack'], ['enhancement', 'Enhancement'],
  ['inherent', 'Inherent'], ['insight', 'Insight'], ['luck', 'Luck'], ['morale', 'Morale'], ['natural', 'Natural Armor'],
  ['profane', 'Profane'], ['racial', 'Racial', 'stack'], ['resistance', 'Resistance'], ['sacred', 'Sacred'], ['shield', 'Shield'], ['size', 'Size'],
].map(([id, name, stack]) => ({ id, name, stack: stack || 'highest' }));

const SKILLS35 = [
  ['Appraise', 'int'], ['Balance', 'dex'], ['Bluff', 'cha'], ['Climb', 'str'], ['Concentration', 'con'], ['Craft', 'int'], ['Decipher Script', 'int'],
  ['Diplomacy', 'cha'], ['Disable Device', 'int'], ['Disguise', 'cha'], ['Escape Artist', 'dex'], ['Forgery', 'int'], ['Gather Information', 'cha'],
  ['Handle Animal', 'cha'], ['Heal', 'wis'], ['Hide', 'dex'], ['Intimidate', 'cha'], ['Jump', 'str'], ['Knowledge', 'int'], ['Listen', 'wis'],
  ['Move Silently', 'dex'], ['Open Lock', 'dex'], ['Perform', 'cha'], ['Profession', 'wis'], ['Ride', 'dex'], ['Search', 'int'], ['Sense Motive', 'wis'],
  ['Sleight of Hand', 'dex'], ['Spellcraft', 'int'], ['Spot', 'wis'], ['Survival', 'wis'], ['Swim', 'str'], ['Tumble', 'dex'], ['Use Magic Device', 'cha'], ['Use Rope', 'dex'],
];
const SKILLS5 = [
  ['Acrobatics', 'dex'], ['Animal Handling', 'wis'], ['Arcana', 'int'], ['Athletics', 'str'], ['Deception', 'cha'], ['History', 'int'], ['Insight', 'wis'],
  ['Intimidation', 'cha'], ['Investigation', 'int'], ['Medicine', 'wis'], ['Nature', 'int'], ['Perception', 'wis'], ['Performance', 'cha'],
  ['Persuasion', 'cha'], ['Religion', 'int'], ['Sleight of Hand', 'dex'], ['Stealth', 'dex'], ['Survival', 'wis'],
];
const skill = (pre) => ([name, a]) => st(pre + E.slug(name), name, { base: 0, formula: '@' + a + '.mod', tags: ['skill'], section: 'Skills', display: 'signed', desc: 'Base = ranks. Key ability: ' + a.toUpperCase() + '.' });

const KITS = [
  {
    id: 'd20', name: 'd20 core (3.5e / PF1 style)', icon: 'dice-twenty-faces-twenty',
    desc: 'Six abilities with modifiers, Level, AC/Touch/Flat-footed, saves, initiative, BAB, melee/ranged/grapple, speed, SR, DR, hit points, 3.5e bonus types and the standard/move/swift/immediate action bar.',
    data: {
      sections: ['Abilities', 'Defense', 'Saves', 'Offense', 'Movement', 'Other'],
      stats: [
        st('level', 'Level', { base: 1, section: 'Other', pin: false }),
        ab('str', 'Strength', 'STR'), ab('dex', 'Dexterity', 'DEX'), ab('con', 'Constitution', 'CON'),
        ab('int', 'Intelligence', 'INT'), ab('wis', 'Wisdom', 'WIS'), ab('cha', 'Charisma', 'CHA'),
        st('ac', 'Armor Class', { abbr: 'AC', base: 10, formula: '@dex.mod', tags: ['defense'], section: 'Defense', pin: true }),
        st('touch', 'Touch AC', { abbr: 'Touch', base: 10, formula: '@dex.mod', tags: ['defense'], section: 'Defense', pin: true }),
        st('ff', 'Flat-Footed AC', { abbr: 'Flat', base: 10, tags: ['defense'], section: 'Defense', pin: true }),
        st('fort', 'Fortitude', { abbr: 'Fort', formula: '@con.mod', tags: ['save'], section: 'Saves', display: 'signed', pin: true, desc: 'Base = class save bonus.' }),
        st('ref', 'Reflex', { abbr: 'Ref', formula: '@dex.mod', tags: ['save'], section: 'Saves', display: 'signed', pin: true }),
        st('will', 'Will', { abbr: 'Will', formula: '@wis.mod', tags: ['save'], section: 'Saves', display: 'signed', pin: true }),
        st('init', 'Initiative', { abbr: 'Init', formula: '@dex.mod', section: 'Offense', display: 'signed', pin: true }),
        st('bab', 'Base Attack Bonus', { abbr: 'BAB', section: 'Offense', display: 'signed' }),
        st('melee', 'Melee Attack', { abbr: 'Melee', formula: '@bab + @str.mod', tags: ['attack'], section: 'Offense', display: 'signed', pin: true }),
        st('ranged', 'Ranged Attack', { abbr: 'Ranged', formula: '@bab + @dex.mod', tags: ['attack'], section: 'Offense', display: 'signed', pin: true }),
        st('grapple', 'Grapple', { abbr: 'Grapple', formula: '@bab + @str.mod', tags: ['attack'], section: 'Offense', display: 'signed' }),
        st('speed', 'Speed', { abbr: 'Speed', base: 30, section: 'Movement', display: 'ft', pin: true }),
        st('sr', 'Spell Resistance', { abbr: 'SR', section: 'Defense', pin: true }),
        st('dr', 'Damage Reduction', { abbr: 'DR', section: 'Defense', suffix: '/—', pin: true }),
      ],
      pools: [{ id: 'hp', name: 'Hit Points', abbr: 'HP', kind: 'health', max: '10', cur: 10, color: '#c0392b', display: 'bar', refresh: { rest: '@level' } }],
      bonusTypes: BT35,
      actionTypes: [
        { id: 'standard', name: 'Standard', abbr: 'Std', per: '1', shape: 'circle', color: '#4caf50' },
        { id: 'move', name: 'Move', abbr: 'Move', per: '1', shape: 'triangle', color: '#e6b422' },
        { id: 'swift', name: 'Swift', abbr: 'Swift', per: '1', shape: 'diamond', color: '#ef7d32' },
        { id: 'immediate', name: 'Immediate', abbr: 'Imm', per: '1', shape: 'hex', color: '#b05cd6', uses: ['swift'], carry: true },
        { id: 'fullround', name: 'Full-round', abbr: 'Full', per: '1', shape: 'square', color: '#d64545', uses: ['standard', 'move'] },
        { id: 'free', name: 'Free', abbr: 'Free', per: '', shape: 'star', color: '#4aa3df' },
        { id: 'aoo', name: 'Attack of Opportunity', abbr: 'AoO', per: '1', shape: 'shield', color: '#9aa5b1' },
      ],
      refreshes: [{ id: 'rest', name: '8-Hour Rest', endTemp: true }, { id: 'dawn', name: 'New Day (Dawn)' }],
    },
  },
  { id: 'skills35', name: '3.5e skills', icon: 'skills', desc: 'All 35 core 3.5e skills. Base = ranks, the key ability modifier is added by formula.', data: { sections: ['Skills'], stats: SKILLS35.map(skill('sk_')) } },
  {
    id: 'd5e', name: '5e core', icon: 'perspective-dice-six-faces-random',
    desc: 'Abilities, level, proficiency bonus, six saves, AC, initiative, speed, spell DC/attack, 18 skills, hit points & hit dice, action / bonus action / reaction, short & long rests.',
    data: {
      sections: ['Abilities', 'Defense', 'Saves', 'Offense', 'Movement', 'Skills', 'Other'],
      stats: [
        st('level', 'Level', { base: 1, section: 'Other' }),
        st('prof', 'Proficiency Bonus', { abbr: 'Prof', formula: '2 + floor((@level-1)/4)', section: 'Other', display: 'signed', pin: true }),
        ab('str', 'Strength', 'STR'), ab('dex', 'Dexterity', 'DEX'), ab('con', 'Constitution', 'CON'),
        ab('int', 'Intelligence', 'INT'), ab('wis', 'Wisdom', 'WIS'), ab('cha', 'Charisma', 'CHA'),
        ...['str', 'dex', 'con', 'int', 'wis', 'cha'].map((a) => st('save_' + a, a.toUpperCase() + ' save', { abbr: a.toUpperCase(), formula: '@' + a + '.mod', tags: ['save'], section: 'Saves', display: 'signed', desc: 'Add + @prof to the formula if proficient.' })),
        st('ac', 'Armor Class', { abbr: 'AC', base: 10, formula: '@dex.mod', tags: ['defense'], section: 'Defense', pin: true }),
        st('init', 'Initiative', { abbr: 'Init', formula: '@dex.mod', section: 'Offense', display: 'signed', pin: true }),
        st('speed', 'Speed', { abbr: 'Speed', base: 30, section: 'Movement', display: 'ft', pin: true }),
        st('spelldc', 'Spell Save DC', { abbr: 'DC', base: 8, formula: '@prof + @int.mod', section: 'Offense', pin: true }),
        st('spellatk', 'Spell Attack', { abbr: 'Spell', formula: '@prof + @int.mod', tags: ['attack'], section: 'Offense', display: 'signed' }),
        ...SKILLS5.map(skill('s5_')),
        st('passive', 'Passive Perception', { abbr: 'Passive', base: 10, formula: '@s5_perception', section: 'Skills', pin: true }),
      ],
      pools: [
        { id: 'hp', name: 'Hit Points', abbr: 'HP', kind: 'health', max: '10', cur: 10, color: '#c0392b', display: 'bar', refresh: { long: 'full' } },
        { id: 'hd', name: 'Hit Dice', abbr: 'HD', kind: 'resource', max: '@level', cur: 1, color: '#a0522d', display: 'pips', refresh: { long: 'max(1, floor(@level/2))' } },
      ],
      actionTypes: [
        { id: 'action', name: 'Action', abbr: 'Act', per: '1', shape: 'circle', color: '#4caf50' },
        { id: 'bonus', name: 'Bonus Action', abbr: 'Bonus', per: '1', shape: 'triangle', color: '#ef7d32' },
        { id: 'reaction', name: 'Reaction', abbr: 'React', per: '1', shape: 'hex', color: '#b05cd6' },
        { id: 'movement', name: 'Movement', abbr: 'Move', per: '1', shape: 'diamond', color: '#e6b422' },
        { id: 'free', name: 'Free', abbr: 'Free', per: '', shape: 'star', color: '#4aa3df' },
      ],
      refreshes: [{ id: 'short', name: 'Short Rest' }, { id: 'long', name: 'Long Rest', endTemp: true }],
    },
  },
  {
    id: 'slots', name: 'Spell slots by level', icon: 'spell-book', desc: 'Nine spell-slot pools shown as pips. They refill on your long/8-hour rest. Set each maximum to match your caster.',
    apply(ch) {
      const rid = (ch.refreshes.find((r) => r.endTemp) || ch.refreshes[0] || { id: 'rest' }).id;
      const def = [4, 3, 3, 3, 2, 2, 1, 1, 1];
      return { pools: def.map((n, i) => ({ id: 'slot' + (i + 1), name: ordinal(i + 1) + '-level slots', abbr: 'L' + (i + 1), kind: 'resource', max: String(n), cur: n, color: '#6c5ce7', display: 'pips', refresh: { [rid]: 'full' } })) };
    },
  },
  {
    id: 'psionics', name: 'Psionics', icon: 'psychic-waves', desc: 'Power point pool and psionic focus, refilled on rest.',
    apply(ch) {
      const rid = (ch.refreshes.find((r) => r.endTemp) || ch.refreshes[0] || { id: 'rest' }).id;
      return { pools: [
        { id: 'pp', name: 'Power Points', abbr: 'PP', kind: 'resource', max: '20', cur: 20, color: '#8e44ad', display: 'bar', refresh: { [rid]: 'full' } },
        { id: 'focus', name: 'Psionic Focus', abbr: 'Focus', kind: 'resource', max: '1', cur: 1, color: '#00b3a4', display: 'pips', refresh: { [rid]: 'full' } },
      ] };
    },
  },
  {
    id: 'ki', name: 'Ki / martial pool', icon: 'meditation', desc: 'A ki-style pool that refills on rest. Change its maximum to any formula, like 110 + @wis.mod + @con.mod.',
    apply(ch) {
      const rid = (ch.refreshes.find((r) => r.endTemp) || ch.refreshes[0] || { id: 'rest' }).id;
      return { pools: [{ id: 'ki', name: 'Ki', abbr: 'Ki', kind: 'resource', max: '10', cur: 10, color: '#2e86de', display: 'bar', refresh: { [rid]: 'full' } }] };
    },
  },
  {
    id: 'cond35', name: '3.5e conditions', icon: 'knockout', desc: 'Shaken, stunned, prone, fatigued, exhausted, entangled, sickened, negative levels and more, as toggles with their penalties.',
    data: {
      features: [
        cond('blinded', 'Blinded', 'blindfold', 'Lose Dex bonus to AC. 50% miss chance on attacks. −4 on most Str/Dex skills. Opponents get +2 to hit you.', [m('ac', -2), m('touch', -2)]),
        cond('dazed', 'Dazed', 'sleepy', 'Can take no actions, but has no AC penalty.', [], { dur: { v: '1', u: 'rounds' } }),
        cond('dazzled', 'Dazzled', 'sunbeams', '−1 on attack rolls, Search and Spot.', atk(-1)),
        cond('deafened', 'Deafened', 'hearing-disabled', '−4 initiative. 20% spell failure on verbal spells.', [m('init', -4)]),
        cond('entangled', 'Entangled', 'thorny-vine', '−2 on attacks, −4 Dex. Half speed, can’t run or charge.', [...atk(-2), m('dex', -4), m('speed', '0.5', 'untyped', { op: 'mul' })]),
        cond('exhausted', 'Exhausted', 'falling', '−6 Str and Dex. Half speed. An hour of rest makes it Fatigued.', [m('str', -6), m('dex', -6), m('speed', '0.5', 'untyped', { op: 'mul' })]),
        cond('fatigued', 'Fatigued', 'snail', '−2 Str and Dex. Can’t run or charge. Becoming fatigued again makes you Exhausted.', [m('str', -2), m('dex', -2)], { ladder: 'exhausted' }),
        cond('frightened', 'Frightened', 'terror', 'Flees from the source. −2 on attacks, saves, skills and ability checks. More fear makes you Panicked.', [...atk(-2), m('#save', -2), m('#skill', -2)], { ladder: 'panicked' }),
        cond('panicked', 'Panicked', 'terror', 'Drops what it holds and flees at top speed. −2 on saves, skills and ability checks. Cowers if cornered.', [m('#save', -2), m('#skill', -2)]),
        cond('cowering', 'Cowering', 'terror', 'Frozen in fear: can take no actions, −2 AC and loses Dex bonus to AC.', [m('ac', -2), m('touch', -2)]),
        cond('confused', 'Confused', 'surprised', 'Acts randomly each round: roll d% (01–10 attack the caster, 11–20 act normally, 21–50 babble, 51–70 flee, 71–100 attack the nearest creature).'),
        cond('fascinated', 'Fascinated', 'sunbeams', 'Stands or sits quietly, taking no actions other than paying attention. −4 on skill checks made as reactions.'),
        cond('shaken', 'Shaken', 'terror', '−2 on attacks, saves, skills and ability checks. More fear makes you Frightened.', [...atk(-2), m('#save', -2), m('#skill', -2)], { ladder: 'frightened' }),
        cond('sickened', 'Sickened', 'vomiting', '−2 on attacks, weapon damage, saves, skills and ability checks.', [...atk(-2), m('dmg:*', -2), m('#save', -2), m('#skill', -2)]),
        cond('nauseated', 'Nauseated', 'vomiting', 'Can only take a single move action each turn.'),
        cond('prone', 'Prone', 'falling', '−4 on melee attacks. +4 AC against ranged, −4 AC against melee.', [m('melee', -4), m('hit:#melee', -4), m('ac', '4', 'untyped', { sit: true, note: 'vs ranged' }), m('ac', '-4', 'untyped', { sit: true, note: 'vs melee' })]),
        cond('staggered', 'Staggered', 'dodging', 'Only a single move or standard action each round.'),
        cond('stunned', 'Stunned', 'knockout', 'Drops what it holds, can’t act, loses Dex bonus to AC, −2 AC.', [m('ac', -2), m('touch', -2)], { dur: { v: '1', u: 'rounds' } }),
        cond('paralyzed', 'Paralyzed', 'frozen-body', 'Helpless: Strength and Dexterity count as 0. Can take purely mental actions.', [m('str', '0', 'untyped', { op: 'set' }), m('dex', '0', 'untyped', { op: 'set' })]),
        cond('grappling', 'Grappling', 'crossed-chains', 'No threatened squares. Lose Dex bonus to AC against opponents you aren’t grappling.'),
        cond('neglevels', 'Negative levels', 'death-skull', '−1 on attacks, saves, skills and ability checks and −5 max HP per negative level.',
          [...atk('-@n'), m('#save', '-@n'), m('#skill', '-@n'), m('max:hp', '-5*@n')], { param: { label: 'Negative levels', min: '1', max: '20', step: '1', def: '1' } }),
      ],
    },
  },
  {
    id: 'buffs35', name: 'Common 3.5e buffs & combat options', icon: 'magic-swirl',
    desc: 'Haste, Bless, Prayer, the six ability buffs, Mage Armor, Shield, Shield of Faith, Barkskin, Heroism, Enlarge Person, Rage, Power Attack, Combat Expertise, Fight Defensively, Total Defense and Charge. Durations scale with @level.',
    data: {
      groups: [],
      features: [
        tog('haste', 'Haste', 'run', { dur: { v: '@level', u: 'rounds' }, desc: '+1 on attacks, +1 dodge to AC and Reflex, +30 ft speed, one extra attack on a full attack.', mods: [...atk(1), m('ac', 1, 'dodge'), m('touch', 1, 'dodge'), m('ref', 1, 'dodge'), m('speed', 30, 'enhancement')] }),
        tog('bless', 'Bless', 'holy-symbol', { dur: { v: '@level', u: 'minutes' }, desc: '+1 morale on attacks and on saves against fear.', mods: [...atk(1, 'morale'), m('#save', 1, 'morale', { sit: true, note: 'vs fear' })] }),
        tog('prayer', 'Prayer', 'prayer', { dur: { v: '@level', u: 'rounds' }, desc: '+1 luck on attacks, weapon damage, saves and skill checks.', mods: [...atk(1, 'luck'), m('dmg:*', 1, 'luck'), m('#save', 1, 'luck'), m('#skill', 1, 'luck')] }),
        ...[['bulls', "Bull's Strength", 'str', 'muscle-up'], ['cats', "Cat's Grace", 'dex', 'dodge'], ['bears', "Bear's Endurance", 'con', 'bear-head'], ['foxs', "Fox's Cunning", 'int', 'fox'], ['owls', "Owl's Wisdom", 'wis', 'owl'], ['eagles', "Eagle's Splendor", 'cha', 'eagle-emblem']]
          .map(([id, name, a, icon]) => tog(id, name, icon, { dur: { v: '@level', u: 'minutes' }, desc: '+4 enhancement to ' + a.toUpperCase() + '.', mods: [m(a, 4, 'enhancement')] })),
        tog('magearmor', 'Mage Armor', 'magic-shield', { dur: { v: '@level', u: 'hours' }, desc: '+4 armor bonus to AC.', mods: [m('ac', 4, 'armor'), m('ff', 4, 'armor')] }),
        tog('shield', 'Shield', 'energy-shield', { dur: { v: '@level', u: 'minutes' }, desc: '+4 shield bonus to AC; blocks magic missile.', mods: [m('ac', 4, 'shield'), m('ff', 4, 'shield')] }),
        tog('sof', 'Shield of Faith', 'holy-symbol', { dur: { v: '@level', u: 'minutes' }, desc: '+2 deflection to AC, +1 per six levels (max +5).', mods: ['ac', 'touch', 'ff'].map((t) => m(t, 'min(5, 2 + floor(@level/6))', 'deflection')) }),
        tog('barkskin', 'Barkskin', 'oak', { dur: { v: '10*@level', u: 'minutes' }, desc: '+2 natural armor, +1 per three levels above 3rd (max +5).', mods: [m('ac', 'clamp(2 + floor((@level-3)/3), 2, 5)', 'natural'), m('ff', 'clamp(2 + floor((@level-3)/3), 2, 5)', 'natural')] }),
        tog('heroism', 'Heroism', 'laurel-crown', { dur: { v: '10*@level', u: 'minutes' }, desc: '+2 morale on attacks, saves and skill checks.', mods: [...atk(2, 'morale'), m('#save', 2, 'morale'), m('#skill', 2, 'morale')] }),
        tog('enlarge', 'Enlarge Person', 'strong', { dur: { v: '@level', u: 'minutes' }, desc: 'Size +1: +2 size Str, −2 size Dex, −1 on attacks and AC, reach +5 ft.', mods: [m('str', 2, 'size'), m('dex', -2, 'size'), ...atk(-1, 'size'), m('ac', -1, 'size'), m('touch', -1, 'size')] }),
        tog('rage', 'Rage', 'gorilla', { color: '#c0392b', uses: { max: '1 + floor(@level/4)', per: 'dawn' }, dur: { v: '3 + @con.mod', u: 'rounds' }, desc: '+4 morale Str and Con, +2 morale on Will saves, −2 AC. Fatigued afterwards.',
          mods: [m('str', 4, 'morale'), m('con', 4, 'morale'), m('will', 2, 'morale'), m('ac', -2), m('touch', -2), m('ff', -2)], trig: [{ on: 'end', fx: 'activate', feat: 'fatigued', amt: '', text: '' }] }),
        tog('powerattack', 'Power Attack', 'hammer-drop', { kind: 'feat', desc: 'Take a penalty on melee attacks for the same bonus on damage (double for two-handed: change the damage formula to 2*@n).', param: { label: 'Penalty', min: '0', max: '@bab', step: '1', def: '1' }, mods: [m('hit:#melee', '-@n'), m('dmg:#melee', '@n')] }),
        tog('expertise', 'Combat Expertise', 'shield-reflect', { kind: 'feat', desc: 'Trade up to 5 points of attack for dodge AC.', param: { label: 'Points', min: '0', max: '5', step: '1', def: '1' }, mods: [...atk('-@n'), m('ac', '@n', 'dodge'), m('touch', '@n', 'dodge')] }),
        tog('defensive', 'Fight Defensively', 'checked-shield', { kind: 'feat', dur: { v: '1', u: 'rounds' }, desc: '−4 on attacks, +2 dodge AC this round.', mods: [...atk(-4), m('ac', 2, 'dodge'), m('touch', 2, 'dodge')] }),
        tog('totaldef', 'Total Defense', 'shield', { kind: 'feat', action: 'standard', dur: { v: '1', u: 'rounds' }, desc: '+4 dodge AC until your next turn; no attacks.', mods: [m('ac', 4, 'dodge'), m('touch', 4, 'dodge')] }),
        tog('charge', 'Charge', 'sprint', { kind: 'feat', action: 'fullround', dur: { v: '1', u: 'rounds' }, desc: '+2 on the charge attack, −2 AC until your next turn.', mods: [...atk(2), m('ac', -2), m('touch', -2), m('ff', -2)] }),
      ],
    },
  },
  {
    id: 'cond5e', name: '5e conditions', icon: 'chained-heart', desc: 'The 5e conditions as toggles with their rules text (advantage and disadvantage are shown as reminders).',
    data: {
      features: [
        cond('blinded5', 'Blinded', 'blindfold', 'Auto-fail sight checks. Your attacks have disadvantage; attacks against you have advantage.'),
        cond('charmed5', 'Charmed', 'charm', 'Can’t attack the charmer; the charmer has advantage on social checks with you.'),
        cond('frightened5', 'Frightened', 'terror', 'Disadvantage on checks and attacks while the source is in sight; can’t move closer to it.'),
        cond('grappled5', 'Grappled', 'crossed-chains', 'Speed becomes 0.', [m('speed', '0', 'untyped', { op: 'set' })]),
        cond('incap5', 'Incapacitated', 'knockout', 'Can’t take actions or reactions.'),
        cond('invisible5', 'Invisible', 'ghost', 'Your attacks have advantage; attacks against you have disadvantage.', [], { color: '#5b8bd6', kind: 'buff' }),
        cond('poisoned5', 'Poisoned', 'poison-bottle', 'Disadvantage on attack rolls and ability checks.'),
        cond('prone5', 'Prone', 'falling', 'Disadvantage on attacks. Melee attacks within 5 ft have advantage against you; ranged have disadvantage.'),
        cond('restrained5', 'Restrained', 'manacles', 'Speed 0. Disadvantage on attacks and Dex saves; attacks against you have advantage.', [m('speed', '0', 'untyped', { op: 'set' })]),
        cond('stunned5', 'Stunned', 'knockout', 'Incapacitated, auto-fail Str and Dex saves, attacks against you have advantage.'),
        cond('exhaustion5', 'Exhaustion', 'snail', 'Each level stacks its effects (5e 2014) or gives −2 per level to d20 tests (2024 rules).', [], { param: { label: 'Level', min: '1', max: '6', step: '1', def: '1' } }),
      ],
    },
  },
];
function ordinal(n) { return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }

/* merge a kit into a character; never overwrites anything that already exists */
function applyKit(ch, kitId) {
  const kit = KITS.find((k) => k.id === kitId); if (!kit) return 'Unknown kit';
  const d = kit.apply ? kit.apply(ch) : kit.data;
  let added = 0;
  const addAll = (list, arr, make) => { for (const x of list || []) if (!arr.some((y) => y.id === x.id)) { arr.push(make ? make(E.clone(x)) : E.clone(x)); added++; } };
  for (const s of d.sections || []) if (!ch.sections.includes(s)) ch.sections.push(s);
  addAll(d.stats, ch.stats, E.blankStat);
  addAll(d.pools, ch.pools, E.blankPool);
  addAll(d.bonusTypes, ch.bonusTypes);
  addAll(d.actionTypes, ch.actionTypes);
  addAll(d.refreshes, ch.refreshes);
  addAll(d.groups, ch.groups);
  addAll(d.features, ch.features, (f) => { const x = E.blankFeature(f); if (x.param && E.blank(x.n)) x.n = Number(x.param.def) || 0; if (x.param) x.n = Number(x.param.def) || 0; return x; });
  addAll(d.attacks, ch.attacks, E.blankAttack);
  E.normalize(ch);
  return added;
}
window.Kits = { list: KITS, apply: applyKit };
})();
