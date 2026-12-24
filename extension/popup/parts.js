/*
 * Muse PRO: pieces shared by the popup tabs, and the line to the muse.ai tab.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { el, icon, t } = MP.dom;

  const isPage = document.documentElement.hasAttribute('data-page');
  const MUSE = 'https://muse.ai/';

  const LINKS = Object.freeze({
    source: 'https://github.com/CorpPane/muse-pro',
    issues: 'https://github.com/CorpPane/muse-pro/issues',
    changes: 'https://github.com/CorpPane/muse-pro/blob/main/CHANGELOG.md',
    privacy: 'https://github.com/CorpPane/muse-pro/blob/main/PRIVACY.md',
    license: 'https://github.com/CorpPane/muse-pro/blob/main/LICENSE',
    store: 'https://chromewebstore.google.com/detail/lgkojppadnnpccncebnpffhpemgbjpid',
    corppane: 'https://corppane.com',
  });

  function toggle(id, checked, onChange, { disabled = false } = {}) {
    return el('input', {
      type: 'checkbox', role: 'switch', class: 'switch', id, checked, disabled, on: { change: (event) => onChange(event.target.checked) },
    });
  }

  /** A line with a label, a short explanation and a control on the right. */
  function row(label, control, help = '') {
    return el('div', { class: 'row' },
      el('label', { class: 'row-text', for: control.id }, el('span', {}, label), help && el('small', {}, help)),
      control);
  }

  const group = (title, ...children) => el('section', { class: 'group' }, title && el('h2', {}, title), children);

  function button(label, onClick, { name = '', kind = '', id = null, disabled = false } = {}) {
    return el('button', { type: 'button', class: `button ${kind}`.trim(), id, disabled, on: { click: onClick } }, name && icon(name, 15), label);
  }

  function link(label, href, name = '') {
    return el('a', { class: 'link', href, target: '_blank', rel: 'noreferrer' }, name && icon(name, 16), el('span', {}, label), icon('external', 13));
  }

  /** Tells the result of an action in the footer, and to screen readers. */
  function say(message) {
    const place = document.getElementById('said');
    if (!place) return;
    place.textContent = message;
    clearTimeout(say.timer);
    say.timer = setTimeout(() => { place.textContent = ''; }, 5000);
  }

  // ----------------------------------------------------------- the muse tab

  /** The muse.ai tab being used: the active one, or the most recent. */
  async function museTab() {
    const tabs = await chrome.tabs.query({ url: `${MUSE}*` });
    const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    return tabs.find((tab) => tab.id === active?.id) || tabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0] || null;
  }

  /** Sends a command to the page. @returns its answer, or null when nobody is there. */
  async function ask(command) {
    const tab = await museTab();
    if (!tab) return null;
    try {
      return (await chrome.tabs.sendMessage(tab.id, { command })) ?? null;
    } catch {
      return null;
    }
  }

  /** Runs a command and brings the muse.ai tab forward. */
  async function doOnPage(command) {
    const tab = await museTab();
    const answer = await ask(command);
    if (!answer) return say(t(tab ? 'pageNeedsReload' : 'pageNotOpen'));
    await chrome.tabs.update(tab.id, { active: true });
    if (!isPage) window.close();
  }

  function openPage(tab) {
    chrome.tabs.create({ url: chrome.runtime.getURL(`popup/popup.html?view=page#${tab}`) });
    window.close();
  }

  MP.parts = Object.freeze({ isPage, MUSE, LINKS, toggle, row, group, button, link, say, museTab, ask, doOnPage, openPage });
  MP.tabs = {};
})(globalThis);
