/*
 * Muse PRO: the menus and dialogs used to manage folders.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { el, icon, t, plural } = MP.dom;
  const { menu, dialog, confirm, toast } = MP.overlay;

  const nameOf = (folder) => folder.name || t('untitledFolder');

  const picture = () => MP.state.picture(MP.store.state());

  /** Applies a change and offers to take it back, until something else changes. */
  async function change(edit, message) {
    const before = await MP.store.update(edit);
    if (!before || !message) return;
    const after = picture();
    const dismiss = toast(message, { action: { label: t('undo'), run: () => MP.store.restoreFolders(before) } });
    const stop = MP.store.onChange(() => {
      if (picture() === after) return;
      stop();
      dismiss();
    });
  }

  function moveChats(chats, folderId, spot = null) {
    const folder = MP.folders.find(MP.store.state(), folderId);
    const message = folder
      ? plural('movedTo', chats.length, nameOf(folder))
      : plural('takenOut', chats.length);
    return change((draft) => MP.folders.file(draft, chats, folderId, spot), message);
  }

  /** Which folder should this chat go to? */
  function moveMenu(anchor, chat, rect) {
    const state = MP.store.state();
    const current = MP.folders.folderOf(state, chat);
    return menu(anchor, [
      { heading: t('moveTo') },
      ...state.folders.map((folder) => ({
        label: nameOf(folder),
        color: folder.color,
        checked: folder.id === current,
        run: () => folder.id !== current && moveChats([chat], folder.id),
      })),
      state.folders.length > 0 && {
        label: t('noFolder'),
        icon: 'close',
        checked: current === '',
        run: () => current !== '' && moveChats([chat], ''),
      },
      state.folders.length > 0 && { separator: true },
      { label: t('newFolderMenu'), icon: 'folderAdd', run: () => folderDialog({ chat }) },
    ], { label: t('moveTo'), rect });
  }

  function folderMenu(anchor, folder, rect) {
    const { folders } = MP.store.state();
    const index = folders.findIndex((item) => item.id === folder.id);
    const sort = (value) => MP.store.update((draft) => MP.folders.update(draft, folder.id, { sort: value }));
    return menu(anchor, [
      { label: t('editFolder'), icon: 'pencil', run: () => folderDialog({ folder }) },
      { label: t('addChats'), icon: 'plus', run: () => chatsDialog(folder) },
      { separator: true },
      { heading: t('sortHeading') },
      { label: t('sortRecent'), icon: 'sort', checked: folder.sort !== 'manual', run: () => sort('recent') },
      { label: t('sortManual'), icon: 'more', checked: folder.sort === 'manual', run: () => sort('manual') },
      { separator: true },
      { label: t('moveUp'), icon: 'up', disabled: index <= 0, run: () => MP.store.update((draft) => MP.folders.nudge(draft, folder.id, -1)) },
      { label: t('moveDown'), icon: 'down', disabled: index === folders.length - 1, run: () => MP.store.update((draft) => MP.folders.nudge(draft, folder.id, 1)) },
      { separator: true },
      { label: t('deleteFolder'), icon: 'trash', danger: true, run: () => removeFolder(folder) },
    ], { label: nameOf(folder), rect });
  }

  async function removeFolder(folder) {
    const state = MP.store.state();
    const inside = Object.values(state.chats).filter((id) => id === folder.id).length;
    const agreed = await confirm({
      title: t('deleteFolderTitle', nameOf(folder)),
      text: inside ? t('deleteFolderText') : t('deleteFolderEmptyText'),
      submit: t('deleteFolder'),
    });
    if (agreed) await change((draft) => MP.folders.remove(draft, folder.id), t('folderDeleted', nameOf(folder)));
  }

  function colorField(selected) {
    const known = [...new Set([...MP.state.PALETTE, ...MP.store.state().colors, selected])];
    const swatch = (color) => el('label', { class: 'mp-swatch', style: { '--mp-c': color } },
      el('input', { type: 'radio', name: 'color', value: color, checked: color === selected, 'aria-label': color }));
    const row = el('div', { class: 'mp-swatches' }, known.map(swatch));
    const custom = el('label', { class: 'mp-swatch mp-swatch-custom', title: t('customColor') },
      el('input', {
        type: 'color',
        value: selected,
        'aria-label': t('customColor'),
        on: {
          change: (event) => {
            const color = MP.base.hex(event.target.value);
            const existing = row.querySelector(`input[value="${color}"]`);
            if (existing) existing.checked = true;
            else {
              const added = swatch(color);
              custom.before(added);
              added.firstChild.checked = true;
            }
          },
        },
      }),
      icon('plus', 14));
    row.append(custom);
    return row;
  }

  /** Creates or edits a folder. With `chat`, the new folder starts with it inside. */
  async function folderDialog({ folder = null, chat = null } = {}) {
    const state = MP.store.state();
    const free = MP.state.PALETTE.find((color) => !state.folders.some((item) => item.color === color));
    const name = el('input', {
      type: 'text', name: 'name', maxlength: 80, value: folder?.name || '', placeholder: t('folderNameHint'),
      autocomplete: 'off', required: true, autofocus: true,
    });
    const colors = colorField(folder?.color || free || MP.state.DEFAULT_COLOR);
    const rules = el('input', {
      type: 'text', name: 'rules', value: (folder?.rules || []).join(', '), placeholder: t('rulesHint'), autocomplete: 'off',
    });
    const outcome = await dialog({
      title: folder ? t('editFolderTitle') : t('newFolderTitle'),
      submit: folder ? t('save') : t('create'),
      check: () => (name.value.trim() ? '' : t('nameNeeded')),
      body: [
        el('label', { class: 'mp-field' }, el('span', {}, t('folderName')), name),
        el('div', { class: 'mp-field', role: 'radiogroup', 'aria-label': t('color') }, el('span', {}, t('color')), colors),
        el('label', { class: 'mp-field' }, el('span', {}, t('rules')), rules, el('small', {}, t('rulesHelp'))),
      ],
    });
    if (outcome !== 'submit') return;
    const values = { name: name.value, color: colors.querySelector('input[type="radio"]:checked')?.value, rules: rules.value };
    await MP.store.update((draft) => {
      const target = folder ? MP.folders.update(draft, folder.id, values) : MP.folders.create(draft, values);
      if (target && chat) MP.folders.file(draft, [chat], target.id);
      if (values.color && !MP.state.PALETTE.includes(values.color)) {
        draft.colors = [values.color, ...draft.colors.filter((color) => color !== values.color)];
      }
    });
  }

  /** Picks many chats at once for a folder. */
  async function chatsDialog(folder) {
    const state = MP.store.state();
    const chats = MP.sidebar.chats();
    const filter = el('input', { type: 'search', placeholder: t('filterChats'), 'aria-label': t('filterChats'), autocomplete: 'off', autofocus: true });
    const rows = chats.map((chat) => {
      const owner = MP.folders.folderOf(state, chat);
      const other = owner && owner !== folder.id ? MP.folders.find(state, owner) : null;
      const box = el('input', { type: 'checkbox', checked: owner === folder.id });
      const node = el('label', { class: 'mp-check' }, box, el('span', { class: 'mp-check-title' }, chat.title || t('untitledChat')),
        other && el('span', { class: 'mp-tag', style: { '--mp-c': other.color } }, nameOf(other)));
      return { chat, box, node, was: owner === folder.id, words: MP.base.fold(chat.title) };
    });
    const none = el('p', { class: 'mp-text', hidden: rows.length > 0 }, t('noChatsFound'));
    filter.addEventListener('input', () => {
      const wanted = MP.base.fold(filter.value);
      let shown = 0;
      for (const row of rows) {
        row.node.hidden = !row.words.includes(wanted);
        shown += row.node.hidden ? 0 : 1;
      }
      none.hidden = shown > 0;
    });
    const outcome = await dialog({
      title: t('addChatsTitle', nameOf(folder)),
      submit: t('save'),
      wide: true,
      body: [filter, el('div', { class: 'mp-checks' }, rows.map((row) => row.node), none), el('small', {}, t('addChatsHelp'))],
    });
    if (outcome !== 'submit') return;
    const added = rows.filter((row) => row.box.checked && !row.was).map((row) => row.chat);
    const removed = rows.filter((row) => !row.box.checked && row.was).map((row) => row.chat);
    if (!added.length && !removed.length) return;
    await change((draft) => {
      if (removed.length) MP.folders.file(draft, removed, '');
      if (added.length) MP.folders.file(draft, added, folder.id);
    }, t('folderUpdated', nameOf(folder)));
  }

  MP.folderForms = Object.freeze({ nameOf, moveChats, moveMenu, folderMenu, folderDialog, chatsDialog, removeFolder });
})(globalThis);
