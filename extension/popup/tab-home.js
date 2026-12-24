/* Muse PRO, popup: how things are right now. */
(function (root) {
  'use strict';

  const MP = root.MusePro;
  const { el, icon, t, plural } = MP.dom;
  const { group, button, doOnPage, ask, museTab, MUSE, LINKS } = MP.parts;

  /** state: 'checking' | 'closed' | 'reload' | 'ready' */
  let page = { state: 'checking', inFolders: 0 };

  async function look() {
    const answer = await ask('status');
    if (answer?.ready) page = { state: 'ready', inFolders: answer.inFolders };
    else page = { state: (await museTab()) ? 'reload' : 'closed', inFolders: 0 };
  }

  async function reload() {
    const tab = await museTab();
    if (tab) await chrome.tabs.reload(tab.id);
    window.close();
  }

  function connection() {
    if (!MP.store.state().enabled) return el('p', { class: 'note' }, t('isOff'));
    if (page.state === 'closed') {
      return el('div', { class: 'note note-action' }, el('span', {}, t('pageNotOpen')),
        button(t('openMuse'), () => chrome.tabs.create({ url: MUSE }), { kind: 'primary', id: 'open-muse' }));
    }
    if (page.state === 'reload') {
      return el('div', { class: 'note note-action' }, el('span', {}, t('pageNeedsReload')),
        button(t('reload'), reload, { kind: 'primary', id: 'reload', name: 'refresh' }));
    }
    return null;
  }

  function news() {
    const { cameFrom, sawNews } = MP.store.meta();
    if (cameFrom !== 2 || sawNews === 3) return null;
    return el('section', { class: 'news' },
      el('h2', {}, icon('heart', 16), t('newsTitle')),
      el('p', {}, t('newsText')),
      el('ul', {}, el('li', {}, t('newsRead')), el('li', {}, t('newsAlways'))),
      el('div', { class: 'actions' },
        button(t('gotIt'), async () => { await MP.store.saveMeta({ sawNews: 3 }); MP.app.paint(); }, { kind: 'primary', id: 'got-it' }),
        el('a', { href: LINKS.changes, target: '_blank', rel: 'noreferrer' }, t('allChanges'))));
  }

  function numbers() {
    const { folders, chats } = MP.store.state();
    // The page also knows the ones that got in by rule, but only among the chats it has loaded.
    const chosen = Object.values(chats).filter((id) => id !== MP.folders.NONE).length;
    const filed = Math.max(chosen, page.inFolders);
    return el('div', { class: 'numbers' },
      el('p', {}, el('strong', {}, String(folders.length)), plural('folders', folders.length)),
      el('p', {}, el('strong', {}, String(filed)), plural('filed', filed)),
      el('p', {}, el('strong', {}, String(MP.store.approvedToday())), t('approvedTodayShort')));
  }

  MP.tabs.home = {
    async start(paint) {
      await look();
      paint();
      if (page.state === 'ready') ask('refresh-usage');
    },
    render: () => [
      news(),
      connection(),
      group('', MP.usageView.card(MP.store.quota(), { chart: true, onRefresh: page.state === 'ready' ? () => ask('refresh-usage') : null })),
      numbers(),
      el('div', { class: 'actions' },
        button(t('newFolder'), () => doOnPage('new-folder'), { name: 'folderAdd', id: 'new-folder', disabled: page.state !== 'ready' }),
        button(t('exportChat'), () => doOnPage('export'), { name: 'download', id: 'export', disabled: page.state !== 'ready' })),
    ],
  };
})(globalThis);
