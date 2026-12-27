// Interface layouts share the same sheet, hotbar and permission-aware route list.
(() => {
  'use strict';
  const { UI, App, RPGNav } = window;
  const root = document.getElementById('app');
  const palette = document.createElement('button');
  palette.className = 'interface-picker';
  palette.title = 'Choose interface layout';
  palette.setAttribute('aria-label', palette.title);
  palette.dataset.interfacePicker = '';
  palette.innerHTML = UI.icon('palette');
  document.querySelector('.session-launch').after(palette);

  const nav = document.createElement('nav');
  nav.id = 'interface-routes';
  nav.setAttribute('aria-label', 'Field shortcuts');
  root.append(nav);
  const layouts = UI.SKINS.filter((s) => s.layout);
  const featured = [...layouts, UI.SKINS[0]];
  let key;
  function sync() {
    const style = document.body.dataset.interface;
    if (!App.ch || !layouts.some((s) => s.id === style)) {
      nav.replaceChildren();
      key = null;
      return;
    }
    const groups = RPGNav.visible();
    const next = style + groups.map((g) => g.id).join();
    if (key === next) return;
    key = next;
    const heading = { riot: 'Jump in!', clover: 'My pocket', vault: 'Terminal', codex: 'Index', orbit: 'Systems' }[
      style
    ];
    nav.innerHTML =
      '<strong>' +
      heading +
      '</strong>' +
      groups
        .map(
          (g, i) =>
            '<button type="button" data-rpg-group="' +
            UI.esc(g.id) +
            '" title="' +
            UI.esc(g.name) +
            '">' +
            '<small>' +
            String(i + 1).padStart(2, '0') +
            '</small>' +
            UI.icon(g.icon) +
            '<span>' +
            UI.esc(g.name) +
            '</span></button>',
        )
        .join('') +
      '<button type="button" data-interface-picker title="Change style">' +
      UI.icon('palette') +
      '<span>Style</span></button>';
  }
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class', 'data-mode'] });
  new MutationObserver(sync).observe(document.getElementById('rpgNav'), { childList: true });
  sync();

  const descriptions = {
    vault: 'Green phosphor, keyboard commands and a searchable inventory manifest.',
    codex: 'An open spellbook, ribbon tabs and gold-framed equipment.',
    riot: 'Slashed banners, halftone print, chunky type and a comic strip of actions.',
    clover: 'A pocket phone, round inventory slots and a hillside village.',
    orbit: 'A right-hand console, numbered instruments and a compact tactical readout.',
    gilded: 'The familiar dark leather, antique gold and free-form dashboard.',
  };
  function choose(id) {
    if (!App.ch || !UI.SKINS.some((s) => s.id === id)) return;
    App.edit(
      (ch) => {
        ch.theme ||= {};
        ch.theme.skin = id;
      },
      { undo: false },
    );
    UI.applyTheme(App.ch);
    sync();
    App.render();
    requestAnimationFrame(() => window.SheetBoxes?.apply());
  }
  function picker() {
    if (!App.ch) return;
    const current = App.ch.theme?.skin || 'gilded';
    const markup = featured
      .map(
        (s) =>
          '<button type="button" class="interface-sample demo-' +
          s.id +
          '" data-design="' +
          s.id +
          '" aria-pressed="' +
          (current === s.id) +
          '">' +
          '<span class="sample-art" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>' +
          '<b>' +
          s.name +
          '</b><small>' +
          descriptions[s.id] +
          '</small></button>',
      )
      .join('');
    const m = UI.modal({
      title: 'Choose your interface',
      icon: 'palette',
      cls: 'wide',
      body:
        '<div class="interface-samples">' +
        markup +
        '</div><p class="hint">Applies to this character. Your custom panel positions, accent overrides and hotbar assignments stay saved.</p>',
      footer:
        '<button type="button" class="btn" data-all-skins>All skins & fonts</button><span class="grow"></span><button class="btn" data-close>Close</button>',
    });
    m.querySelector('[data-all-skins]').onclick = () => {
      UI.closeModal();
      UI.customize('look');
    };
    for (const b of m.querySelectorAll('[data-design]'))
      b.onclick = () => {
        UI.closeModal();
        choose(b.dataset.design);
      };
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest?.('[data-interface-picker]')) picker();
  });
  const panel = document.createElement('dialog');
  panel.id = 'layout-menu';
  panel.setAttribute('aria-label', 'Main menu');
  root.append(panel);
  function menu() {
    const style = document.body.dataset.interface;
    if (!App.ch || !layouts.some((s) => s.id === style) || !panel.showModal) return false;
    if (panel.open) {
      panel.close();
      return true;
    }
    const groups = [...RPGNav.visible()];
    groups.splice(Math.min(4, groups.length), 0, {
      id: 'camp',
      name: 'Campfire',
      icon: 'campfire',
      hint: 'Rest, travel and craft',
    });
    if (style === 'clover') {
      groups.push({ id: 'book', name: 'Session', icon: 'scroll-unfurled' });
      if (groups.length < 9) groups.push({ id: 'find', name: 'Find', icon: 'magnifying-glass' });
    }
    const health = App.V?.pools?.[window.Engine.healthPool(App.ch)?.id];
    const hp = health ? 'HP ' + health.cur + ' / ' + health.max : '';
    const heading = layouts.find((s) => s.id === style).name;
    const worn = App.ch.d35?.gear?.items?.filter((item) => item.equipped).map((item) => item.name) || [];
    const details = {
      arms: worn.slice(0, 3).join(' · '),
      path: App.ch.d35?.classes?.map((c) => c.name + ' ' + c.level).join(' / '),
      settings: heading,
      chronicle: App.ch.sessionBook?.entries?.length ? App.ch.sessionBook.entries.length + ' session entries' : '',
    };
    const art = groups
      .map(
        (g) =>
          '<figure data-art="' +
          UI.esc(g.id) +
          '" hidden>' +
          UI.icon(g.icon) +
          '<figcaption>' +
          UI.esc(g.hint || g.name) +
          '</figcaption><p>' +
          UI.esc(details[g.id] || '') +
          '</p></figure>',
      )
      .join('');
    panel.innerHTML =
      '<section><header><small>' +
      heading +
      '</small><h1>' +
      UI.esc(App.ch.name) +
      '</h1><b>' +
      UI.esc(hp) +
      '</b></header><div class="destinations">' +
      groups
        .map(
          (g, i) =>
            '<button type="button" data-destination="' +
            UI.esc(g.id) +
            '"><em>' +
            String(i + 1).padStart(2, '0') +
            '</em>' +
            UI.icon(g.icon) +
            '<b>' +
            UI.esc(g.name) +
            '</b></button>',
        )
        .join('') +
      '</div><aside>' +
      art +
      '</aside><footer><button data-return>Resume</button>' +
      (style === 'clover' ? '' : '<button data-book>Session</button>') +
      '<button data-look>Style</button></footer></section>';
    panel.showModal();
    panel.querySelector('[data-destination=arms]')?.focus({ preventScroll: true });
    return true;
  }
  function preview(e) {
    const button = e.target.closest('[data-destination]');
    if (!button) return;
    for (const el of panel.querySelectorAll('[data-destination]')) el.classList.toggle('selected', el === button);
    for (const el of panel.querySelectorAll('figure')) el.hidden = el.dataset.art !== button.dataset.destination;
  }
  panel.addEventListener('focusin', preview);
  panel.onpointerover = (e) => {
    const button = e.target.closest('[data-destination]');
    if (button && button !== document.activeElement) button.focus({ preventScroll: true });
  };
  panel.onclick = (e) => {
    const button = e.target.closest('button');
    if (!button && e.target !== panel) return;
    panel.close();
    if (!button) return;
    const group = RPGNav.visible().find((g) => g.id === button.dataset.destination);
    if (button.dataset.destination === 'camp') RPGNav.go('adventure');
    else if (button.dataset.destination === 'book') window.SessionBook.open();
    else if (button.dataset.destination === 'find') window.SessionBook.open('Find');
    else if (group) RPGNav.go(RPGNav.links(group)[0][0]);
    else if (button.hasAttribute('data-look')) picker();
    else if (button.hasAttribute('data-book')) document.querySelector('.session-launch').click();
  };
  panel.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      panel.close();
      return;
    }
    if (/^[1-9]$/.test(e.key)) {
      panel.querySelectorAll('[data-destination]')[Number(e.key) - 1]?.click();
      return;
    }
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!delta) return;
    e.preventDefault();
    const buttons = [...panel.querySelectorAll('button')];
    const current = buttons.indexOf(document.activeElement);
    const cols = styleColumns();
    const step = e.key === 'ArrowDown' || e.key === 'ArrowUp' ? cols : 1;
    buttons[(current + delta * step + buttons.length) % buttons.length].focus();
  };
  function styleColumns() {
    return getComputedStyle(panel.querySelector('.destinations')).gridTemplateColumns.split(' ').length;
  }
  window.InterfaceLayouts = { choose, picker, menu };
})();
