/*
 * Muse PRO: the small group of buttons next to "new chat" in the sidebar.
 *
 * Its id, mg-groups-root, is how the CorpPane Chrome extension knows that
 * Muse PRO is already organising the sidebar and steps aside.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { el, icon, t, plural, percent } = MP.dom;

  const button = (name, onClick, extra = {}) => el('button', {
    type: 'button', class: `mp-icon-button mp-bar-${name}`, on: { click: onClick }, ...extra,
  });

  const guard = button('guard', () => approvalsMenu(), { 'aria-haspopup': 'menu', hidden: true });
  const unread = button('unread', () => MP.sidebar.setUnreadOnly(!MP.sidebar.isUnreadOnly()), { 'aria-pressed': 'false' });
  const add = button('add', () => MP.folderForms.folderDialog(), { 'aria-label': t('newFolder'), title: t('newFolder') });
  const more = button('more', () => mainMenu(), { 'aria-haspopup': 'menu' });
  guard.append(icon('shield', 16));
  unread.append(icon('unread', 16), el('span', { class: 'mp-bar-dot', 'aria-hidden': 'true' }));
  add.append(icon('folderAdd', 16));

  const node = el('div', { id: 'mg-groups-root', class: 'mp-bar', role: 'toolbar', 'aria-label': 'Muse PRO', 'data-mp': '' }, guard, unread, add, more);
  let inHeader = false;
  let ringFor = null;

  /** @param spot where to go in the header, or null to live on top of the list */
  function mount(spot) {
    inHeader = Boolean(spot);
    node.toggleAttribute('data-mp-inline', !inHeader);
    if (spot && (node.parentElement !== spot.parent || node.nextSibling !== spot.before)) spot.parent.insertBefore(node, spot.before);
  }

  function unmount() {
    node.remove();
    inHeader = false;
  }

  function paint({ unreadOnly, unread: count }) {
    const state = MP.store.state();
    const label = unreadOnly ? t('showAllChats') : count ? plural('showUnread', count) : t('showUnreadNone');
    unread.setAttribute('aria-pressed', String(unreadOnly));
    unread.setAttribute('aria-label', label);
    unread.title = label;
    unread.toggleAttribute('data-mp-some', count > 0);

    const active = MP.approvals.isActive(state.approvals, Date.now());
    guard.hidden = !active;
    guard.title = t(state.approvals.mode === 'all' ? 'approvingAll' : 'approvingRead');
    guard.setAttribute('aria-label', guard.title);

    const quota = MP.store.quota();
    const key = JSON.stringify([quota?.percentUsed, quota?.unlimited]);
    if (key !== ringFor) {
      ringFor = key;
      more.replaceChildren(MP.usageView.ring(quota, 20), icon('more', 12));
      const usage = quota && !quota.unlimited ? `${percent(quota.percentUsed)} ${t('usageUsed')}` : '';
      more.setAttribute('aria-label', ['Muse PRO', usage].filter(Boolean).join(', '));
      more.title = more.getAttribute('aria-label');
    }
  }

  const turnOff = () => MP.store.update((draft) => {
    draft.approvals.enabled = false;
    draft.approvals.until = 0;
  });

  function approvalsMenu() {
    const { mode } = MP.store.state().approvals;
    MP.overlay.menu(guard, [
      { heading: t(mode === 'all' ? 'approvingAll' : 'approvingRead') },
      { heading: plural('approvedToday', MP.store.approvedToday()) },
      { label: t('turnOffApprovals'), icon: 'close', run: turnOff },
      { label: t('approvalSettings'), icon: 'gear', run: () => MP.main.openSettings('approvals') },
    ], { label: t('approvals') });
  }

  function mainMenu() {
    const state = MP.store.state();
    const active = MP.approvals.isActive(state.approvals, Date.now());
    const anyOpen = state.folders.some((folder) => !folder.collapsed);
    const usage = MP.usageView.card(MP.store.quota(), { onRefresh: () => MP.usage.refresh() });
    MP.overlay.menu(more, [
      { node: usage },
      { separator: true },
      { label: t('newFolder'), icon: 'folderAdd', run: () => MP.folderForms.folderDialog() },
      state.folders.length > 0 && {
        label: t(anyOpen ? 'collapseAll' : 'expandAll'),
        icon: anyOpen ? 'up' : 'down',
        run: () => MP.sidebar.setAll(anyOpen),
      },
      { separator: true },
      { label: t('exportChat'), icon: 'download', run: () => MP.exporter.save() },
      { label: t('copyChat'), icon: 'copy', run: () => MP.exporter.copy() },
      { separator: true },
      active
        ? { label: t('turnOffApprovals'), icon: 'shield', run: turnOff }
        : { label: t('approvals'), icon: 'shield', hint: t('off'), run: () => MP.main.openSettings('approvals') },
      { label: t('settings'), icon: 'gear', run: () => MP.main.openSettings() },
    ], { label: 'Muse PRO' });
  }

  MP.bar = Object.freeze({ node, mount, unmount, paint, isInHeader: () => inHeader });
})(globalThis);
