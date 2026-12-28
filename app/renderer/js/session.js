// The session book belongs to the current character. All persistent edits go through App.act.
(() => {
  'use strict';
  const { App: A, UI, Engine: E, Foundry: F, RPGNav: N } = window;
  const S = (window.SessionBook = {});
  const esc = (x) => UI.esc(String(x ?? ''));
  const dm = () => N.visible().some((g) => g.id === 'dm');
  const book = () => A.ch.sessionBook || { entries: [], pins: [] };
  const edit = (label, fn) =>
    A.act(label, (ev, ch) => {
      ch.sessionBook ||= { entries: [], pins: [] };
      fn(ch.sessionBook, ch);
    });
  const dialog = document.createElement('dialog');
  dialog.id = 'session';
  if (!dialog.close) dialog.close = () => { dialog.open = false; dialog.onclose?.(); };
  dialog.setAttribute('aria-labelledby', 'sessionTitle');
  document.getElementById('app').append(dialog);
  document.querySelector('.rpg-brand').textContent = '';
  const $ = (q) => dialog.querySelector(q);
  const val = (id) => $('#' + id)?.value.trim() || '';
  const btn = (k, t, v = '', active = false) =>
    '<button type="button" data-op="' +
    k +
    '" data-key="' +
    esc(v) +
    '" class="' +
    (active ? 'active' : '') +
    '">' +
    esc(t) +
    '</button>';
  const field = (id, label, v = '', type = 'text') =>
    '<label>' +
    esc(label) +
    '<input id="' +
    id +
    '" type="' +
    type +
    '" maxlength="140" value="' +
    esc(v) +
    '"></label>';
  const select = (id, list, v) =>
    '<select aria-label="' +
    id +
    '" id="' +
    id +
    '">' +
    list.map((x) => '<option ' + (v === x ? 'selected' : '') + '>' + esc(x) + '</option>').join('') +
    '</select>';
  const card = (title, body) => '<article><h3>' + esc(title) + '</h3>' + body + '</article>';
  const line = (a, b = '') => '<div class="line"><div>' + a + '</div>' + b + '</div>';
  const warn = (t) => {
    $('[role=status]').textContent = t;
  };
  const tabs = ['Overview', 'Find', 'Journal', 'Field', 'Campfire', 'Party', 'Jobs', 'History', 'Guide'];
  let owner,
    page,
    graph,
    selected,
    docs = [],
    index,
    searchId = 0;
  const valid = () => dialog.open && owner === A.ch?.id;
  const visible = () => book().entries.filter((x) => x.type !== 'Secret' || dm());
  const features = () => [
    ['foundry', 'Foundry connection', () => F.panel()],
    ['ai', 'Local gamemaster', () => GM.open()],
    ['backup', 'Export recovery file', () => Recovery.export()],
    ...(A.ch.d35
      ? [
          ['plan', 'Build planner & rules check', () => Plan35.open()],
          ['level', 'Level up', () => LevelUp.open()],
          ['combat', 'Combat maneuvers & damage', () => CombatTools35.open()],
          ['target', 'Target analysis', () => Extras35.target()],
          ['focus', 'Concentration check', () => CombatTools35.openConcentration()],
          ['craft', 'Crafting workshop', () => Crafting35.open()],
          ...(SessionTable.closed().includes('Marketplace')
            ? []
            : [['shop', 'Nearby shops', () => Wave3.shop()]]),
          ...(SessionTable.closed().includes('Casino')
            ? []
            : [['casino', 'Games of chance', () => Casino35.open()]]),
          ['library', 'Homebrew library', () => HBLib.open()],
        ]
      : []),
    ...[...N.visible(), ...N.nav.filter((g) => g.field)].flatMap((g) =>
      N.links(g)
        .filter(([r]) => !r.startsWith('codex:'))
        .map(([r, name]) => [
          'nav-' + r,
          name,
          () => (r === 'glance' ? Grimoire.close() : Grimoire.open(r)),
          g.name,
        ]),
    ),
  ];
  function tools(filter) {
    const pins = book().pins;
    return features()
      .filter(([id]) => filter(id))
      .sort(([a], [b]) => Number(pins.includes(b)) - Number(pins.includes(a)))
      .map(
        ([id, name, , group]) =>
          '<div class="line">' +
          btn('launch', name, id) +
          '<small>' +
          esc(group || 'Tool') +
          '</small>' +
          '<button aria-label="' +
          (pins.includes(id) ? 'Unpin ' : 'Pin ') +
          esc(name) +
          '" data-op="pin" data-key="' +
          id +
          '">' +
          (pins.includes(id) ? '★' : '☆') +
          '</button></div>',
      )
      .join('');
  }
  const recent = () => A.ch.log.filter((l) => l.t >= (book().start || 0));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const date = (t) => new Date(t).toLocaleDateString();
  const statIds = [
    'str',
    'dex',
    'con',
    'int',
    'wis',
    'cha',
    'ac',
    'touch',
    'ff',
    'init',
    'fort',
    'ref',
    'will',
    'bab',
    'grapple',
    'land',
  ];
  function numbers() {
    return Object.fromEntries(statIds.filter((k) => A.V.stats[k]).map((k) => [k, A.V.stats[k].value]));
  }
  function statName(k) {
    return A.ch.stats.find((x) => x.id === k)?.name || k;
  }
  function statDetails(k) {
    const { sv, terms, applied, off, sit } = Sheet35.parts(A.V, k);
    return (
      '<details><summary>' +
      esc(statName(k)) +
      ' · ' +
      esc(sv.value) +
      '</summary>' +
      (terms.length ? terms.map((t) => line(esc(t.label), esc(t.v))).join('') : line('Base', esc(sv.raw))) +
      [...applied, ...off, ...sit]
        .map((p) =>
          line(esc(p.src) + '<small>' + esc(p.why || (p.sit ? 'Situational' : p.bt)) + '</small>', esc(p.v)),
        )
        .join('') +
      '</details>'
    );
  }
  function builds() {
    const saved = book().builds || [],
      n = numbers();
    return (
      '<div class="grid">' +
      card('Current totals', Object.keys(n).map(statDetails).join('')) +
      card(
        'Compare builds',
        field(
          'build',
          'Save current numbers as',
          A.ch.d35?.classes.map((x) => x.name + ' ' + x.level).join(' / ') || A.ch.name,
        ) +
          btn('snapshot', 'Save numbers') +
          '<p>Compare earlier totals with the current sheet. Includes active effects.</p>' +
          saved
            .map(
              (x) =>
                '<details><summary>' +
                esc(x.name) +
                ' · ' +
                date(x.at) +
                '</summary>' +
                (Object.keys(n)
                  .filter((k) => x.n[k] !== n[k])
                  .map((k) => line(esc(statName(k)), esc(x.n[k]) + ' → ' + n[k]))
                  .join('') || 'No changes.') +
                '</details>',
            )
            .join('') +
          tools((k) => ['plan', 'level', 'nav-sheet:classes'].includes(k)),
      ) +
      '</div>'
    );
  }

  function overview() {
    const c = A.ch,
      v = A.V,
      hp = v.pools[E.healthPool(c)?.id];
    const status = F.connected
      ? F.status.isGM
        ? 'GM linked'
        : F.canSync34()
          ? 'Sheet linked'
          : 'Open your linked character'
      : 'Playing offline';
    const defaults = c.d35 ? ['plan', 'combat', 'shop', 'craft'] : ['foundry', 'ai', 'backup'];
    const pins = book().pins;
    const sections = {
      Character: card(
        c.name,
        (hp ? line('Hit points', '<b class="number">' + hp.cur + ' / ' + hp.max + '</b>') : '') +
          ['ac', 'init', 'fort', 'ref', 'will']
            .filter((k) => v.stats[k])
            .map(statDetails)
            .join('') +
          btn('builds', 'Compare builds') +
          ' ' +
          (c.d35 ? btn('launch', 'Check build', 'plan') : ''),
      ),
      Shortcuts: card(
        pins.length ? 'Pinned tools' : 'Quick access',
        tools((id) => (pins.length ? pins : defaults).includes(id)) +
          '<small>Use the stars in Find to pin tools here.</small>',
      ),
      Events: card(
        'Recent events',
        recent()
          .slice(0, 5)
          .map((x) => line(esc(x.text)))
          .join('') || '<p>No recent events.</p>',
      ),
      Journal: card(
        'Open threads',
        visible()
          .filter((x) => !x.done)
          .slice(-4)
          .reverse()
          .map((x) => line(esc(x.title), btn('read', x.type, x.id)))
          .join('') +
          btn('new', 'Add entry') +
          ' ' +
          btn('report', 'Session report'),
      ),
      Link: card(
        status,
        '<p>' +
          esc(
            F.connected
              ? F.status.world + ' · ' + F.party.filter((x) => x.active).length + ' online'
              : 'Your character and rules are on this device.',
          ) +
          '</p>' +
          btn('launch', 'Connection settings', 'foundry') +
          ' ' +
          btn('launch', 'Export backup', 'backup'),
      ),
    };
    const mode = c.combat.inCombat ? 'combatLayout' : 'layout';
    const order = book()[mode] || Object.keys(sections);
    return (
      '<div class="row strip">' +
      btn('tab', 'Search tools & rules', 'Find') +
      btn('layout', 'Arrange panels') +
      btn('compact', book().compact ? 'Roomy view' : 'Compact view') +
      '<small>' +
      esc(WorldTime35.label || '') +
      '</small></div><div class="grid">' +
      order.map((k) => sections[k]).join('') +
      '</div>'
    );
  }
  function arrange() {
    const mode = A.ch.combat.inCombat ? 'combatLayout' : 'layout';
    const names = ['Character', 'Shortcuts', 'Events', 'Journal', 'Link'];
    const order = book()[mode] || names;
    return card(
      (mode === 'layout' ? 'Exploration' : 'Combat') + ' panels',
      [...order, ...names.filter((n) => !order.includes(n))]
        .map((k) =>
          line(
            k,
            '<div>' +
              (order.includes(k) ? btn('up', 'Move up', k) + btn('toggle', 'Hide', k) : btn('toggle', 'Show', k)) +
              '</div>',
          ),
        )
        .join('') + btn('tab', 'Done', 'Overview'),
    );
  }
  let rules;
  async function find() {
    const token = ++searchId;
    $('#query').focus();
    $('#results').innerHTML = tools(() => true);
    const types = ['rules', 'feats', 'skills', 'spells', 'goods', 'armor', 'weapons', 'magicItems', 'conditions', 'classes'];
    await SRD.load(...types);
    if (!valid() || token !== searchId || !$('#query')) return;
    if (!rules) {
      const rows = types.flatMap((type) =>
        SRD.list(type).map((x) => ({
          type,
          title: x.name || x.title || x.id,
          source: x.pageTitle || x.src || type,
          optional: x.src === 'ua' || /^unearthed/.test(x.page || ''),
          body: [
            x.prereq,
            x.schoolLine,
            x.level,
            x.cost, x.price, ...SRD.itemTags(type,x),
            x.time,
            x.range,
            x.dur,
            x.benefit,
            x.text || x.desc || (Array.isArray(x.doc) ? SRD.docText(x.doc) : ''),
            x.special,
            x.classSkillsText,
          ]
            .filter((t) => typeof t === 'string')
            .join('\n'),
        })),
      );
      const db = new MiniSearch({
        fields: ['title', 'body'],
        storeFields: ['title', 'type'],
        tokenize: (s) =>
          s
            .toLowerCase()
            .split(/[^\p{L}\p{N}]+/u)
            .filter((w) => w.length > 1),
      });
      rules = {
        rows,
        db,
        ready: db.addAllAsync(rows.map((x, id) => ({ ...x, id, body: String(x.body).slice(0, 650) }))),
      };
    }
    await rules.ready;
    if (!valid() || token !== searchId || !$('#query')) return;
    docs = [
      ...visible(),
      ...A.ch.features.map((x) => ({ title: x.name, type: 'Ability', body: x.desc })),
      ...(A.ch.d35?.gear.items || [])
        .filter((x) => !x.unid && !x.unidentified)
        .map((x) => ({ title: x.name, type: 'Inventory', body: x.desc })),
    ];
    index = new MiniSearch({ fields: ['title', 'body'] });
    index.addAll(docs.map((x, id) => ({ id, title: x.title, body: x.body || '' })));
    search();
  }
  function search() {
    const q = val('query');
    const ids = features()
      .filter(([, n, , g]) => (n + ' ' + (g || '')).toLowerCase().includes(q.toLowerCase()))
      .map((x) => x[0]);
    let out = tools((id) => ids.includes(id));
    if (q && index) {
      const opts = { prefix: true, fuzzy: q.length > 4 ? 0.2 : false, boost: { title: 4 }, combineWith: 'AND' };
      const hits = [
        ...index.search(q, opts).map((x) => docs[x.id]),
        ...rules.db
          .search(q, opts)
          .map((x) => rules.rows[x.id])
          .filter(
            (x) =>
              (!x.optional || $('#optional').checked) &&
              (val('shelf') === 'All sources' || val('shelf') === x.type),
          ),
      ];
      out += hits
        .slice(0, 40)
        .map(
          (x) =>
            '<details><summary>' +
            esc(x.title) +
            ' · ' +
            esc(x.type) +
            (x.source ? ' · ' + esc(x.source) : '') +
            '</summary><p>' +
            esc(x.body || 'See the character sheet for details.') +
            '</p></details>',
        )
        .join('');
    }
    $('#results').innerHTML = out || (index ? 'No matches.' : 'Indexing local rules…');
  }
  const kinds = [
    'Note',
    'Quest',
    'NPC',
    'Location',
    'Faction',
    'Rumor',
    'Relationship',
    'Wishlist',
    'Achievement',
    'Legacy',
    'Session',
    'Encounter',
    'Merchant',
    'Bestiary','Decision','Contract','Rival','Guild','Title','Stronghold','Training','Research','Watch','Weather','Consequence',
    'Secret',
  ];
  const links = (x, y) => x.id !== y.id && (x.body || '').toLowerCase().includes('@' + y.title.toLowerCase());
  function journal() {
    return (
      '<div class="row strip">' +
      btn('new', 'New entry') +
      btn('map', 'Relationships') +
      btn('report', 'Session report') +
      btn('start', 'Start session') +
      btn('legacy', 'Record legacy') +
      (dm() ? btn('prep', 'DM prep') : '') +
      '</div>' +
      field('filter', 'Find by title, type, objective, date or faction') +
      '<div id="timeline">' +
      timeline('') +
      '</div>'
    );
  }
  function timeline(q) {
    return (
      visible()
        .slice()
        .reverse()
        .filter((x) => [x.title,x.type,x.body,x.day,x.deadline,x.affiliation,x.outcome,...(x.tasks||[]).map(t=>t.text)].join(' ').toLowerCase().includes(q.toLowerCase()))
        .map((x) =>
          line(
            '<small>' + date(x.at) + ' · ' + esc(x.type) + '</small><br>' + esc(x.title) + (x.done ? ' ✓' : '') +
            '<br><small>'+esc([x.day,x.affiliation,x.deadline&&!x.done?'Due '+x.deadline:'',x.tasks?.length?x.tasks.filter(t=>t.done).length+'/'+x.tasks.length+' objectives':''].filter(Boolean).join(' · '))+'</small>',
            btn('read', 'Open', x.id),
          ),
        )
        .join('') || '<p>Record a person, place or quest. Mention another entry with @ followed by its title.</p>'
    );
  }
  function editor(x = {}) {
    selected = x.id;
    const allowed = kinds.filter((k) => k !== 'Secret' || dm());
    return card(
      x.id ? 'Edit entry' : 'New entry',
      select('type', allowed, x.type) +
        field('title', 'Title', x.title) +
        '<details><summary>Calendar, objectives and relationships</summary>'+
        field('day','Campaign date',x.day??window.WorldTime35?.label)+field('deadline','Due by',x.deadline)+
        field('affiliation','Faction or contact',x.affiliation)+field('standing','Reputation or relationship',x.standing)+
        field('outcome','Reward, decision or consequence',x.outcome)+
        '<label>Objectives · one per line<textarea id="objectives" maxlength="3000">'+esc((x.tasks||[]).map(t=>t.text).join('\n'))+'</textarea></label></details>'+
        '<label>Details · use @Title to link another entry<textarea id="body" maxlength="8000">' +
        esc(x.body) +
        '</textarea></label>' +
        '<label><input type="checkbox" id="done" ' +
        (x.done ? 'checked' : '') +
        '> Resolved</label>' +
        '<label><input type="checkbox" id="memory" ' +
        (x.memory ? 'checked' : '') +
        '> Include in local AI context</label>' +
        '<small>Entries travel with this character and its exports. Secrets are excluded from AI and hidden outside GM mode. Keep confidential notes on a private character.</small>' +
        '<div class="row">' +
        btn('save', 'Save entry') +
        btn('tab', 'Cancel', 'Journal') +
        '</div>',
    );
  }
  function read(x) {
    selected = x.id;
    const related = visible().filter((y) => links(x, y) || links(y, x));
    return card(
      x.title,
      '<small>' +
        esc(x.type) +
        ' · ' +
        date(x.at) +
        '</small><p>' +
        esc(x.body) + '</p><p>'+esc([x.day,x.deadline&&'Due '+x.deadline,x.affiliation,x.standing,x.outcome].filter(Boolean).join(' · '))+
        '</p>'+ (x.tasks||[]).map((t,i)=>line(esc(t.text),x.locked?(t.done?'✓':'○'):btn('objective',t.done?'✓ Done':'Complete',String(i)))).join('')+'<p>'+
        '</p><div class="row">' +
        (x.locked ? '' : btn('edit', 'Edit')) +
        btn('lock', x.locked ? 'Unlock' : 'Lock') +
        btn('tab', 'Timeline', 'Journal') +
        (x.type !== 'Secret'
          ? btn('ask', 'Ask local GM') +
            (dm() && F.connected && F.status.isGM ? btn('reveal', 'Share with party') : '')
          : '') +
        '</div>' +
        related.map((y) => line(links(x, y) ? 'Mentions' : 'Mentioned by', btn('read', y.title, y.id))).join(''),
    );
  }
  function checkpoint(ch) {
    return {
      money: ch.d35 ? Casino35.purseCp(ch) : 0,
      xp: Number(ch.d35?.xp) || 0,
      items: (ch.d35?.gear.items || []).map((i) => i.id),
    };
  }
  S.summarize = (events, notes) => {
    const total = (re) => events.reduce((sum, l) => sum + Number(re.exec(l.text)?.[1] || 0), 0);
    const result = [
      'Encounters started · ' + events.filter((l) => l.text === 'Encounter started').length,
      'Damage taken · ' + total(/^Took (\d+) (?:damage|of )/),
      'Healing received · ' + total(/^Healed (\d+)/),
      'Rolls · ' + events.filter((l) => l.text.startsWith('🎲')).length,
      'Completed quests · ' + notes.filter((x) => x.type === 'Quest' && x.done).length,
    ];
    const prev = book().baseline,
      now = checkpoint(A.ch);
    if (prev && A.ch.d35)
      result.push(
        'Purse change · ' + Casino35.cpText(now.money - prev.money),
        'XP change · ' + (now.xp - prev.xp),
        'New inventory entries · ' + now.items.filter((id) => !prev.items.includes(id)).length,
      );
    return result.join('\n');
  };
  function buybacks() {
    if (!A.ch.buybacks?.length) return '';
    return card(
      'Buy back sold gear',
      A.ch.buybacks
        .map((batch, i) =>
          line(esc(batch.items.map((x) => x.name).join(', ')), btn('buyback', Casino35.cpText(batch.cp), i)),
        )
        .join(''),
    );
  }
  S.buyback = (i) => {
    const batch = A.ch.buybacks?.[i],
      gear = A.ch.d35?.gear;
    if (!batch || !gear || batch.items.some((x) => gear.items.some((y) => y.id === x.id))) return false;
    if (batch.cp > Casino35.purseCp(A.ch)) return false;
    A.act('Buy back gear', (ev, ch) => {
      if (!UX35.spendCoins(gear.coins, Casino35.cpCoins(batch.cp))) return;
      gear.items.push(...batch.items.map((item) => ({ ...item, junk: false })));
      ch.buybacks.splice(i, 1);
      E.log(
        ch,
        'Bought back ' + batch.items.map((x) => x.name).join(', ') + ' for ' + Casino35.cpText(batch.cp),
        'gold',
      );
    });
    return true;
  };
  function legacy() {
    const c = A.ch;
    const awards = visible().filter((x) => x.type === 'Achievement' || (x.type === 'Quest' && x.done));
    return editor({
      type: 'Legacy',
      title: c.name + ' · ' + date(Date.now()),
      body: [
        c.d35?.classes.map((x) => x.name + ' ' + x.level).join(' / '),
        'Milestones',
        ...awards.map((x) => '@' + x.title),
        'Possessions',
        ...(c.d35?.gear.items || []).map((i) => i.name + ' × ' + (i.qty || 1)),
      ].join('\n'),
    });
  }

  function report() {
    const events = recent();
    const lines = events
      .slice(0, 45)
      .reverse()
      .map((l) => (l.r ? 'Round ' + l.r + ' · ' : '') + l.text);
    const notes = visible().filter((x) => (x.updated || x.at) >= (book().start || 0) && x.type !== 'Secret');
    return editor({
      type: 'Session',
      title:
        'Session ' + date(Date.now()) + ' · ' + (book().entries.filter((x) => x.type === 'Session').length + 1),
      body: [
        events.length + ' recorded events · ' + notes.length + ' journal entries',
        S.summarize(events, notes),
        'Based on retained log entries. Review totals before saving.',
        ...notes.map((x) => '@' + x.title),
        ...lines,
      ]
        .join('\n')
        .slice(0, 8000),
    });
  }
  async function graphView() {
    if (!window.cytoscape)
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'vendor/session/cytoscape.min.js';
        s.onload = resolve;
        s.onerror = reject;
        document.head.append(s);
      });
    if (!valid() || !$('#relations')) return;
    const rows = visible();
    const nodes = rows.map((x) => ({ data: { id: x.id, label: x.title } }));
    const edges = rows.flatMap((x) =>
      rows.filter((y) => links(x, y)).map((y) => ({ data: { source: x.id, target: y.id } })),
    );
    graph = cytoscape({
      container: $('#relations'),
      elements: [...nodes, ...edges],
      layout: { name: 'circle', padding: 42 },
      style: [
        {
          selector: 'node',
          style: { label: 'data(label)', color: '#f4dfae', 'background-color': '#8bb9aa', 'font-size': 13 },
        },
        {
          selector: 'edge',
          style: {
            'curve-style': 'bezier',
            'target-arrow-shape': 'triangle',
            'line-color': '#967b53',
            'target-arrow-color': '#967b53',
            width: 2,
          },
        },
      ],
    });
    graph.on('tap', 'node', (e) => action('read', e.target.id()));
  }
  S.chance = (bonus, ac) => Math.max(5, Math.min(95, (21 + bonus - ac) * 5));
  function odds() {
    const ac = val('armor');
    return (
      A.ch.attacks
        .map((a) => {
          const av = A.V.attacks[a.id];
          if (!av?.hits?.length) return '';
          const average = av.dice.reduce((n, d) => n + (d.n * (d.s + 1)) / 2, Number(av.flat) || 0);
          const probs = av.hits.map((b) => S.chance(b, +ac));
          return line(
            esc(a.name) + '<small> ' + av.hits.map((b) => (b >= 0 ? '+' + b : b)).join(' / ') + '</small>',
            ac
              ? probs.join('% / ') +
                  '% · ' +
                  ((probs.reduce((a, b) => a + b, 0) * average) / 100).toFixed(1) +
                  ' avg'
              : 'Enter AC',
          );
        })
        .join('') +
      '<small>Full sequence before critical hits, concealment, special effects and damage reduction.</small>'
    );
  }
  S.compare = (id) => {
    const ch = E.clone(A.ch),
      items = ch.d35.gear.items,
      item = items.find((x) => x.id === id);
    if (!item) return [];
    const original=A.ch.d35.gear.items.find(i=>i.id===id);
    const slot = Body35.equipSlotFor(original);
    const current = D35.equipped(A.ch.d35).filter(i=>Body35.slotOf(i)===slot);
    if (
      !item.equipped && slot!=='orbit' &&
      (item.slot !== 'ring' || items.filter((i) => i.slot === 'ring' && i.equipped).length >= 2)
    )
      for (const old of current) items.find((i) => i.id === old.id).equipped = false;
    item.equipped = !item.equipped;
    if(item.equipped)item.stored=item.board=item.dropped=false;
    D35.sync(ch);
    const v = E.compute(ch);
    const rows = [
      'ac',
      'touch',
      'ff',
      'fort',
      'ref',
      'will',
      'land',
      'str',
      'dex',
      'con',
      'int',
      'wis',
      'cha',
    ].map((k) => [ch.stats.find((x) => x.id === k)?.name || k, A.V.stats[k]?.value, v.stats[k]?.value]);
    const attacks = (c, V) =>
      c.attacks.map((a) => a.name + ' ' + (V.attacks[a.id]?.hits || []).join('/')).join(', ');
    rows.push(['Attack bonuses', attacks(A.ch, A.V), attacks(ch, v)]);
    return rows.filter(([, a, b]) => a !== b);
  };
  function fieldView() {
    const powers = A.ch.features
      .filter((x) => x.mode !== 'passive' && !x.off)
      .map((f) => {
        const state = A.V.feats[f.id];
        return line(
          esc(f.name),
          state.ok
            ? btn('use', f.on ? 'End' : state.usesLeft == null ? 'Use' : 'Use · ' + state.usesLeft, f.id)
            : '<small>' + esc(state.why) + '</small>',
        );
      })
      .join('');
    const actions = A.ch.actionTypes
      .map((x) => {
        const a = A.V.actions[x.id];
        return a && a.max > 0
          ? line(esc(x.name), a.used + ' / ' + (Number.isFinite(a.max) ? a.max : '∞') + ' used')
          : '';
      })
      .join('');
    return (
      '<div class="grid">' +
      card(
        'This turn',
        (A.ch.combat.inCombat ? actions : '<p>Outside combat</p>') +
          tools((id) => ['combat', 'focus', 'target', 'nav-glance', 'nav-sheet:spells'].includes(id)),
      ) +
      card(
        'Attack forecast',
        field('armor', 'Known target AC', '', 'number') + '<div id="odds">' + odds() + '</div>',
      ) +
      (A.ch.d35
        ? card(
            'Try equipment',
            A.ch.d35.gear.items
              .filter((x) => !x.unid && !x.unidentified && Body35.slotOf(x))
              .map(
                (i) =>
                  line(esc(i.name), btn('try', i.equipped ? 'Try removing' : 'Try wearing', i.id)) + '<div></div>',
              )
              .join('') || 'No wearable equipment.',
          )
        : '') +
      (powers ? card('Ability availability', powers) : '') +
      card(
        'Active effects',
        A.ch.features
          .filter((x) => x.on && x.mode !== 'passive')
          .map((x) => line(esc(x.name), esc(x.left ?? '')))
          .join('') || 'No active effects.',
      ) +
      '</div>'
    );
  }
  const places = {
    Tavern: ['Rumor', 'A regular overheard a deal about'],
    Blacksmith: ['Quest', 'Commission repairs for'],
    Alchemist: ['Quest', 'Gather ingredients for'],
    Library: ['Note', 'Research the origin of'],
    Temple: ['Quest', 'Seek help from the priest of'],
    Bank: ['Note', 'Record a loan or deposit with'],
    Stables: ['Note', 'Arrange passage to'],
    Stronghold: ['Location', 'Plan an upgrade at'],
    Guild: ['Quest', 'Accept a contract from'],
    Casino: ['Note', 'Record a wager at'],
    Marketplace: ['Wishlist', 'Look for supplies from'],
  };
  const seeds = {
    NPC: [
      'NPC',
      'a cartographer who hides a second map',
      'a deserter seeking a pardon',
      'a healer who owes the guild money',
    ],
    Settlement: ['Location', 'river port', 'salt mining town', 'fortified market'],
    Shop: ['Merchant', 'lamp oil, rope, chalk', 'silver wire, ink, wax', 'saddles, tents, feed'],
    Tavern: ['Location', 'the Cobalt Heron', 'the Last Lantern', 'the Broken Wheel'],
    Treasure: [
      'Note',
      'a sealed coffer and a disputed claim',
      'a carved key and a signet ring',
      'a silver mirror with a hidden letter',
    ],
    Weather: [
      'Note',
      'heavy rain flooding the ford',
      'low fog concealing the pass',
      'a crosswind scattering tracks',
    ],
    Wilderness: [
      'Encounter',
      'a wounded scout stalked by wolves',
      'a merchant wagon blocking the bridge',
      'an abandoned camp with fresh tracks',
    ],
    Dungeon: ['Location', 'a flooded archive', 'a chapel with a false floor', 'a prison beneath the cistern'],
    Faction: ['Faction', 'a league of pilots', 'a secretive guild of scribes', 'a displaced royal court'],
    Bounty: [
      'Quest',
      'recover a missing ledger',
      'bring back a runaway apprentice alive',
      'identify a counterfeit seal',
    ],
    Travel: [
      'Encounter',
      'a washed-out road',
      'a toll demanded by two rival lords',
      'a rider with a stolen horse',
    ],
  };
  function generate(k) {
    const [type, ...options] = seeds[k];
    const name =
      pick(['Grey', 'Alder', 'Vale', 'Mire', 'East', 'Ash']) + pick(['ford', 'water', 'watch', 'moor', 'gate']);
    const person =
      pick(['Mira', 'Tomas', 'Orren', 'Lysa', 'Edda']) + ' ' + pick(['Rook', 'Ash', 'Bell', 'Thorne']);
    return {
      type,
      title: k === 'NPC' ? person : k + ' · ' + name,
      body:
        pick(options) +
        (k==='NPC'?'\nTemperament — '+pick(['Watchful','Generous','Blunt','Suspicious','Restless'])+
          '\nGoal — '+pick(['Protect a sibling','Pay a debt','Discredit a rival','Win guild membership','Clear an old accusation']):'') +
        '.\n\nContact — ' +
        person +
        '\nPlace — ' +
        name +
        '\nComplication — ' +
        pick([
          'The witness is lying.',
          'The road closes at dusk.',
          'A rival has already paid.',
          'The guild demands silence.',
        ]),
    };
  }
  function prep() {
    return (
      card(
        'Session preparation',
        visible()
          .filter((x) => !x.done)
          .map((x) => line(esc(x.title), btn('read', x.type, x.id)))
          .join('') +
          btn('world', 'Create linked settlement, faction, NPC & bounty') +
          '<h3>Generate an editable draft</h3><div class="row">' +
          Object.keys(seeds)
            .map((k) => btn('generate', k, k))
            .join('') +
          '</div>',
      ) + tools((id) => id.startsWith('nav-dm:'))
    );
  }
  function camp() {
    const closed = dm() ? book().closed || [] : SessionTable.closed();
    const activities = {
      Marketplace: 'shop',
      Blacksmith: 'craft',
      Alchemist: 'craft',
      Casino: 'casino',
      Library: 'nav-srd',
      Guild: 'plan',
    };
    return (
      '<p class="strip">Record downtime in the journal or open a tool. Use the party ledger for purchases.</p><div class="grid">' +
      buybacks() +
      (A.ch.d35 && Object.keys(places).some((k) => !closed.includes(k))
        ? card(
            'Pay for a service',
            select(
              'location',
              Object.keys(places).filter((k) => !closed.includes(k)),
            ) +
              field('service', 'Service or upkeep') +
              field('amount', 'Agreed price (gp)', '', 'number') +
              btn('expense', 'Pay & record') +
              '<p><small>Deducts coins and records a receipt. Resolve healing, training and other effects separately.</small></p>',
          )
        : '') +
      Object.keys(places)
        .filter((k) => dm() || !closed.includes(k))
        .map((k) =>
          card(
            k,
            (closed.includes(k)
              ? 'Closed'
              : btn('place', places[k][0] + ' entry', k) +
                ' ' +
                (activities[k] ? btn('launch', 'Open', activities[k]) : '')) +
              (dm() ? ' ' + btn('placeToggle', closed.includes(k) ? 'Reopen' : 'Close here', k) : ''),
          ),
        )
        .join('') +
      '</div>'
    );
  }
  async function history() {
    const days = (await PG.store.history?.(owner)) || [];
    if (!valid() || page !== 'History' || !$('#versions')) return;
    $('#versions').innerHTML =
      days.map((d) => line(d, btn('restore', 'Open as copy', d))).join('') ||
      '<p>Daily versions appear after a changed desktop save. Export a recovery file for a portable backup.</p>';
  }
  const prompts = {
    Recap: 'Summarize the recorded events and unresolved questions.',
    Rules: 'Explain this 3.5 rule and identify the supporting rulebook passage.',
    Roleplay: 'Respond as the NPC in this entry using only their known background.',
    Encounter: 'Suggest an encounter for the party and explain the difficulty.',
    Description: 'Draft a brief scene description using the established details.',
    Quest: 'Draft a quest with two possible outcomes.',
    Advancement: 'Explain advancement choices supported by this character sheet.',
    Consistency: 'Identify possible contradictions between this note and approved campaign memory.',
  };
  function ai(x) {
    return card(
      'Ask the local gamemaster',
      select('task', Object.keys(prompts)) +
        '<label>Review the context before sending<textarea id="context" maxlength="1700">' +
        esc((x.title + '\n' + x.body).slice(0, 1700)) +
        '</textarea></label>' +
        btn('sendAI', 'Send to local GM'),
    );
  }
  function show(body) {
    graph?.destroy();
    graph = null;
    $('main').innerHTML = body;
    $('main').scrollTop = 0;
    warn('');
  }
  function draw(next = page) {
    if (!valid()) return;
    page = next;
    index = null;
    dialog.classList.toggle('compact', !!book().compact);
    dialog.innerHTML =
      '<header><div><small>' +
      esc(A.ch.name) +
      ' · ' +
      esc(F.connected ? 'Foundry linked' : 'Offline') +
      '</small><h2 id="sessionTitle">' + (page === 'Shop' ? (F.status.isGM?'Manage shops':esc(SessionTable.shopLabel())) : 'Journal') + '</h2></div>' +
      btn('close', 'Close ×') +
      '</header>' +
      '<nav aria-label="Journal tools">' +
      tabs.map((t) => btn('tab', ({Journal:'Session log', Field:'Combat tools', Campfire:'Locations'})[t] || t, t)).join('') +
      '</nav><div role="status"></div><main></main>';
    $('nav').hidden = page === 'Shop';
    if (page === 'Shop') $('nav').style.display = 'none';
    $('[data-key="' + page + '"]')?.setAttribute('aria-current', 'true');
    const pages = {
      Overview: overview,
      Journal: journal,
      Field: fieldView,
      Campfire: camp,
      Find: () =>
        '<input id="query" type="search" aria-label="Find" placeholder="Search tools, rules, abilities, gear and journal"><div class="row">' +
        select('shelf', [
          'All sources',
          'rules',
          'feats',
          'skills',
          'spells',
          'goods',
          'armor',
          'weapons',
          'magicItems',
          'conditions',
          'classes',
        ]) +
        '<label><input type="checkbox" id="optional" ' +
        (A.settings.uaFeats ? 'checked' : '') +
        '> Include variant rules</label></div><div id="results"></div>',
      Guide: () => '<article><h3>Getting around</h3><p>Open the palette near Menu to switch layouts. Pick Gilded Tavern for the original view. The field shortcuts open Skills, Spells, Inventory, Quests and Rules directly when available. Press Esc to return to the field.</p><p>Journal opens Notes. Choose Session log for your existing linked entries and recaps, Party ledger for transfers, Craft commissions for jobs, History for recovery or More tools for search and build comparisons. The former Session button and Table tab are gone. Old Table links open the character sheet. On wider windows, Gear shows equipment and inventory together.</p><h3>DM · Set up a recurring merchant</h3><p>1. Update Pocket and Foundry Link together. Connect as GM and enable Game Master mode. Open Game Master → Shops → Manage shops.<br><br>2. Enter the NPC token name or select one from the current scene. Matching ignores letter case and surrounding spaces. Use distinctive names because identical names share a shop. A name with an added number is a different merchant.<br><br>3. Set a greeting and accepted payment. All coins allows change. Single-coin shops accept only that denomination. Save the merchant.<br><br>4. Select that merchant in Add merchandise. Set an item name, a public description, rarity, price in gp, quantity and an optional interval in game days. Use 0.01 gp for one copper. Use 0 days for manual restocks. Add a private discovery and DC from 1 to 99 if appropriate. Save the item.<br><br>5. Keep the DM app connected on the same scene. Removing or hiding the token makes the shop unavailable. Close shop pauses sales without clearing inventory. Restock replenishes the initial quantity. Recent sales and appraisal results appear under Game Master → Shops. Data belongs to this GM installation and Foundry world.</p><h3>Player · Visit a shop</h3><p>1. Open a linked character, then Gear → Inventory. Look for the merchant’s name. No shops available means no matching open shop is visible. If needed, open that button and choose Check again.<br><br>2. Enter a quantity. Review the total and remaining coins before pressing Buy. One platinum equals ten gold, one hundred silver or one thousand copper. A copper-only seller will refuse platinum even if your purse has enough total value.<br><br>3. Wait for the DM receipt. If disconnected, reconnect with the same character and choose Check receipt. A rejected purchase returns your payment. Do not submit a second order while waiting.<br><br>4. With one full Appraise rank, open the purchased item’s menu and select Appraise. The DM app uses your synced bonus. One roll is saved per purchase, including a stack. A discovery is added to the description. Effects are applied manually. A failed check does not reveal whether a secret exists.</p><h3>Craft commissions</h3><p>Add at least one full rank in a Craft specialty and sync the character. The DM opens Game Master → Shops → Craft commissions, selects the crafter and specialty, describes the materials and reward, sets a hidden DC and chooses 1–10 successes. Briefs are public to the party. Players open Journal → Craft commissions or use the crafting workshop. Attempt stage requests a DM roll. Failure pauses the job until the DM allows a retry. On completion the DM handles the agreed materials, item or reward separately. Archive finished jobs when done.</p><h3>Inventory</h3><p>Choose Gear → Inventory → Select, mark items in the grid or list, then Move. Choose loose inventory, the board or a carried bag. A selected container keeps its contents. If the load exceeds a bag’s capacity or would create a loop, nothing moves. Undo reverses a successful move as one action.<br><br></p></article>',
      Jobs: () => SessionTable.jobsView({btn,line,card,field,esc,dm}),
      Shop: () => SessionTable.shopView({ btn, line, card, field, esc, dm }),
      Party: () => SessionTable.view({ btn, line, card, field, esc, dm }),
      History: () =>
        card(
          'Daily restore points · UTC',
          '<div id="versions"></div>' + btn('launch', 'Export recovery file', 'backup'),
        ) + card('Character log', A.ch.log.map((l) => line(esc(l.text), date(l.t))).join('')),
    };
    show(pages[page]());
    if(page==='Shop')SessionTable.updateQuotes(dialog);
    if (page === 'Find') find().catch((e) => warn(e.message));
    if (page === 'History') history().catch((e) => warn(e.message));
  }
  async function action(k, v, b) {
    if (!valid()) return dialog.close();
    const entries = visible(),
      x = entries.find((x) => x.id === selected);
    if (k === 'close') return dialog.close();
    if (k === 'tab') return draw(v);
    if (k === 'use' && A.V.feats[v]?.ok) {
      dialog.close();
      return A.useFeature(v, document.getElementById("gmMenuBtn"));
    }
    if (k === 'launch') {
      const f = features().find(([id]) => id === v);
      if (f) {
        dialog.close();
        return f[2]();
      }
    }
    if (k === 'compact') edit('Display density', (s) => (s.compact = !s.compact));
    if (k === 'builds') return show(builds());
    if (k === 'snapshot') {
      const name = val('build');
      if (!name) return warn('Give this build a name.');
      edit(
        'Save build totals',
        (s) => (s.builds = [{ name, at: Date.now(), n: numbers() }, ...(s.builds || [])].slice(0, 20)),
      );
      return show(builds());
    }
    if (k === 'layout') return show(arrange());
    if (k === 'up' || k === 'toggle') {
      const mode = A.ch.combat.inCombat ? 'combatLayout' : 'layout';
      edit('Arrange session', (s) => {
        const a = (s[mode] ||= ['Character', 'Shortcuts', 'Events', 'Journal', 'Link']);
        const i = a.indexOf(v);
        if (k === 'up' && i > 0) [a[i - 1], a[i]] = [v, a[i - 1]];
        if (k === 'toggle') i < 0 ? a.push(v) : a.splice(i, 1);
      });
      return show(arrange());
    }
    if (k === 'pin') {
      edit('Pin tool', (s) => (s.pins = s.pins.includes(v) ? s.pins.filter((i) => i !== v) : s.pins.concat(v)));
      if (page === 'Find') return search();
    }
    if (k === 'new') return show(editor());
    if (k === 'legacy') return show(legacy());
    if (k === 'buyback' && !S.buyback(+v)) return warn('Check your purse and inventory first.');
    if (k === 'report') return show(report());
    if (k === 'start' && book().start && recent().length) {
      return show(
        card(
          'Start another session?',
          '<p>This resets the report start time. History stays available.</p>' +
            btn('report', 'Review report') +
            ' ' +
            btn('restart', 'Start now'),
        ),
      );
    }
    if (k === 'start' || k === 'restart') {
      edit('Start session', (s, ch) => {
        s.start = Date.now();
        s.baseline = checkpoint(ch);
      });
      draw();
      return warn('Session started. Earlier events remain in History.');
    }
    if (k === 'save') {
      const type = val('type'),
        title = val('title');
      if (entries.some((e) => e.id !== selected && e.title.toLowerCase() === title.toLowerCase()))
        return warn('Use a distinct title so @mentions find the right entry.');
      if (!title || !kinds.includes(type) || (type === 'Secret' && !dm()))
        return warn('Choose an available type and enter a title.');
      const entry = {
        id: selected || E.uid('note'),
        at: x?.at || Date.now(),
        updated: Date.now(),
        type,
        title,
        body: val('body'),day:val('day'),deadline:val('deadline'),affiliation:val('affiliation'),
        standing:val('standing'),outcome:val('outcome'),
        tasks:[...new Set(val('objectives').split(/\n/).map(s=>s.trim()).filter(Boolean))].map(text=>({text,done:!!x?.tasks?.some(t=>t.text===text&&t.done)})),
        done: $('#done').checked,
        memory: type !== 'Secret' && $('#memory').checked,
      };
      edit('Save journal entry', (s) => {
        const i = s.entries.findIndex((e) => e.id === entry.id);
        if (i < 0) s.entries.push(entry);
        else s.entries[i] = entry;
      });
      return draw('Journal');
    }
    if(k==='objective'&&x&&!x.locked&&x.tasks?.[+v]){
      edit('Update objective',()=>{x.tasks[+v].done=!x.tasks[+v].done;});
      return show(read(x));
    }
    if (k === 'read') return show(read(entries.find((x) => x.id === v)));
    if (k === 'edit' && x && !x.locked) return show(editor(x));
    if (k === 'lock' && x) {
      edit('Lock entry', () => (x.locked = !x.locked));
      return show(read(x));
    }
    if (k === 'reveal' && dm() && F.connected && F.status.isGM && x && x.type !== 'Secret') {
      return show(
        card(
          'Share visible text?',
          '<p>' +
            esc(x.title) +
            '\n' +
            esc(x.body.slice(0, 2000)) +
            '</p>' +
            '<label>Recipient<select id="recipient"><option value="all">Everyone</option>'+
            (F.party||[]).filter(p=>!p.isGM&&p.userId).map(p=>'<option value="'+esc(p.userId)+'">'+esc(p.name)+'</option>').join('')+
            '</select></label><p>Foundry records are public. Keep secrets local.</p>'+
            btn('confirmShare', 'Send visible text') +
            btn('read', 'Cancel', x.id),
        ),
      );
    }
    if (k === 'confirmShare' && dm() && F.connected && F.status.isGM && x && x.type !== 'Secret') {
      const result = await F.sendGM({ note: x.title + '\n' + x.body.slice(0, 2000) }, val('recipient'));
      return warn(result?.ok ? 'Sent to selected recipients.' : 'Delivery failed.');
    }
    if (k === 'ask' && x && x.type !== 'Secret') return show(ai(x));
    if (k === 'sendAI') {
      const q = prompts[val('task')] + '\n' + val('context');
      dialog.close();
      GM.open();
      return GM.ask(q);
    }
    if (k === 'map') {
      show(
        card(
          'Relationships',
          '<p>Arrows follow @mentions. Select an entry to open it.</p><div id="relations"></div>',
        ),
      );
      return graphView();
    }
    if (k === 'prep' && dm()) return show(prep());
    if (k === 'world' && dm()) {
      const settlement = generate('Settlement'),
        faction = generate('Faction'),
        contact = generate('NPC'),
        quest = generate('Bounty');
      const region = [settlement, faction, contact, quest];
      settlement.body += '\nGoverned by @' + faction.title;
      contact.body += '\nLives in @' + settlement.title + ' and works for @' + faction.title;
      quest.body += '\nOffered by @' + contact.title + ' in @' + settlement.title;
      edit('Generate region', (s) =>
        region.forEach((r) => s.entries.push({ ...r, id: E.uid('note'), at: Date.now() })),
      );
      return draw('Journal');
    }
    if (k === 'generate' && dm()) return show(editor(generate(v)));
    if (k === 'expense') {
      const amount = Math.round(+val('amount') * 100),
        name = val('service'),
        location = val('location');
      if (!name || !Number.isSafeInteger(amount) || amount < 1 || amount > Casino35.purseCp(A.ch))
        return warn('Enter a service and an affordable positive price.');
      edit('Downtime expense', (s, c) => {
        if (!UX35.spendCoins(c.d35.gear.coins, Casino35.cpCoins(amount))) return;
        const body = 'Paid ' + Casino35.cpText(amount) + ' at ' + location;
        s.entries.push({ id: E.uid('note'), type: 'Note', title: name, at: Date.now(), body, done: true });
        E.log(c, name + ' · ' + body, 'gold');
      });
      draw();
      return warn('Expense recorded in your journal.');
    }
    if (k === 'place') return show(editor({ type: places[v][0], title: v, body: places[v][1] + ' ' }));
    if (k === 'placeToggle' && dm())
      edit('Local locations', (s) => {
        s.closed = (s.closed || []).includes(v) ? s.closed.filter((n) => n !== v) : [...(s.closed || []), v];
      });
    if (k === 'try') {
      const box = b.parentElement.nextElementSibling;
      box.innerHTML =
        S.compare(v)
          .map(([label, a, z]) => line(esc(label), esc(a) + ' → ' + esc(z)))
          .join('') || 'No calculated change.';
      return;
    }
    if (k === 'restore') {
      const raw = await PG.store.version(owner, v);
      if (!raw || !valid()) return warn('Version unavailable.');
      const copy = E.normalize(JSON.parse(raw));
      copy.id = E.uid('c');
      copy.name += ' · ' + v;
      copy.sample = false;
      delete copy.pgmSceneKey;
      delete copy.pgmCompanionOwner;
      delete copy.partyPending;
      dialog.close();
      return A.addChar(copy);
    }
    if (k.startsWith('party-')) return SessionTable.action(k.slice(6), v, { val, warn, draw });
    draw();
  }
  S.open = (tab = 'Overview') => {
    if (!A.ch) return;
    owner = A.ch.id;
    if (!dialog.open) {
      if (dialog.showModal) dialog.showModal();
      else dialog.open = true;
    }
    draw(tab);
  };
  S.refresh = () => {
    if (!valid() || !['Party','Shop','Jobs'].includes(page)) return;
    if (page==='Shop'&&!F.status.isGM)return draw();
    if ([...dialog.querySelectorAll('input')].some((el) => el.value !== el.defaultValue))
      return warn('The ledger changed. Finish this edit or refresh.');
    draw();
  };
  document.addEventListener('click', (e) => {
    const link = e.target.closest?.('[data-session-open]');
    if(link?.closest('.modal')) UI.closeModal();
    if (link) S.open(link.dataset.sessionOpen || 'Overview');
  });
  window.addEventListener(
    'keydown',
    (e) => {
      if (dialog.open) {
        e.stopImmediatePropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          dialog.close();
        }
      } else if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === 'k' &&
        !document.querySelector('.modal-root.open')
      ) {
        e.preventDefault();
        S.open('Find');
      }
    },
    true,
  );
  dialog.onclose = () => {
    graph?.destroy();
    graph = null;
    dialog.innerHTML = '';
    docs = [];
  };
  dialog.onclick = (e) => {
    const b = e.target.closest('[data-op]');
    if (b)
      action(b.dataset.op, b.dataset.key, b).catch((err) => {
        if (dialog.open) warn(err.message);
        else UI.toast({ text: err.message });
      });
  };
  dialog.oninput = (e) => {
    if(e.target.id==='merchant')SessionTable.fillMerchant(dialog);
    if(page==='Shop')SessionTable.updateQuotes(dialog);
    if (['query', 'shelf', 'optional'].includes(e.target.id)) search();
    if (e.target.id === 'filter') $('#timeline').innerHTML = timeline(val('filter'));
    if (e.target.id === 'armor') $('#odds').innerHTML = odds();
  };
})();
