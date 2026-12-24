/*
 * Muse PRO: the frame of the popup, which is also the settings page.
 */
(function (root) {
  'use strict';

  const MP = root.MusePro;
  const { el, icon, t } = MP.dom;
  const { toggle, isPage, openPage } = MP.parts;

  const ORDER = ['home', 'approvals', 'shortcuts', 'settings', 'about'];
  const panel = el('main', { id: 'panel', role: 'tabpanel', tabindex: '-1' });
  let current = ORDER.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';

  const buttons = ORDER.map((name) => el('button', {
    type: 'button', role: 'tab', id: `tab-${name}`, 'aria-controls': 'panel', on: { click: () => select(name) },
  }, t(`tab_${name}`)));

  const power = el('div', { class: 'power' });

  function paintPower() {
    const { enabled } = MP.store.state();
    power.replaceChildren(
      el('label', { for: 'power' }, t(enabled ? 'on' : 'off')),
      toggle('power', enabled, (value) => MP.store.update((draft) => { draft.enabled = value; })));
  }

  /** Draws the tab again and keeps the keyboard where it was. */
  function paint() {
    const focused = document.activeElement?.id;
    const typing = document.activeElement?.matches?.('textarea, input[type="text"], input[type="search"]') && panel.contains(document.activeElement);
    if (typing) return;
    const { scrollTop } = document.scrollingElement;
    paintPower();
    for (const button of buttons) {
      const chosen = button.id === `tab-${current}`;
      button.setAttribute('aria-selected', String(chosen));
      button.tabIndex = chosen ? 0 : -1;
    }
    panel.setAttribute('aria-labelledby', `tab-${current}`);
    panel.replaceChildren(...[MP.tabs[current].render()].flat().filter(Boolean));
    if (focused) document.getElementById(focused)?.focus({ preventScroll: true });
    document.scrollingElement.scrollTop = scrollTop;
  }

  function select(name) {
    current = name;
    history.replaceState(null, '', `#${name}`);
    paint();
    document.scrollingElement.scrollTop = 0;
  }

  const tablist = el('div', {
    class: 'tabs',
    role: 'tablist',
    'aria-label': 'Muse PRO',
    on: {
      keydown: (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const next = ORDER[(ORDER.indexOf(current) + step + ORDER.length) % ORDER.length];
        select(next);
        document.getElementById(`tab-${next}`).focus();
      },
    },
  }, buttons);

  async function start() {
    await MP.store.ready();
    document.getElementById('app').append(
      el('header', { class: 'top' },
        el('img', { src: '../icons/icon-48.png', width: 28, height: 28, alt: '' }),
        el('div', { class: 'brand' }, el('strong', {}, 'Muse PRO'), el('span', {}, t('tagline'))),
        power),
      tablist,
      panel,
      el('footer', {},
        el('span', { id: 'said', role: 'status' }),
        el('span', { class: 'version' }, `v${chrome.runtime.getManifest().version}`),
        !isPage && el('button', {
          type: 'button', class: 'mp-icon-button', 'aria-label': t('openInTab'), title: t('openInTab'), on: { click: () => openPage(current) },
        }, icon('external', 15))));
    paint();
    MP.store.onChange(paint);
    MP.app = Object.freeze({ paint, select });
    for (const tab of Object.values(MP.tabs)) tab.start?.(paint);
  }

  start();
})(globalThis);
