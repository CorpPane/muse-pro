/*
 * Muse PRO: folders in the sidebar.
 *
 * The page's own rows are never copied, moved or hidden behind a replica. The
 * element that holds them becomes a CSS grid, and each row receives a line
 * number. Because the rows stay where React put them, the native menu, rename,
 * hover and links keep working inside folders.
 *
 *   line 1      folder header   (ours)
 *   line 2..n   rows in it      (the page's)
 *   line n+1    next header     (ours) ...
 *   last lines  "no folder" and the remaining rows
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { el, icon, t, plural } = MP.dom;
  const { S } = MP.site;
  const { nameOf } = MP.folderForms;

  let section = null;
  let list = null;
  let observer = null;
  let scheduled = false;
  let unreadOnly = false;
  let chats = [];
  let plan = null;
  let touched = new Set();
  const heads = new Map();
  const watchers = new Set();

  // ----------------------------------------------------------- our elements

  function buildHead(id) {
    const name = el('span', { class: 'mp-folder-name' });
    const unread = el('span', { class: 'mp-badge' });
    const count = el('span', { class: 'mp-count' });
    const toggle = el('button', { type: 'button', class: 'mp-folder-toggle', on: { click: () => toggleFolder(id) } },
      icon('chevron', 14), el('span', { class: 'mp-folder-icon' }, icon('folder', 15)), name, unread, count);
    const more = el('button', {
      type: 'button',
      class: 'mp-icon-button mp-folder-more',
      'aria-haspopup': 'menu',
      on: { click: () => MP.folderForms.folderMenu(more, entryOf(id).folder) },
    }, icon('more', 15));
    const node = el('div', {
      class: 'mp-folder',
      'data-mp': '',
      'data-mp-folder': id,
      draggable: 'true',
      on: {
        contextmenu: (event) => {
          event.preventDefault();
          const spot = { left: event.clientX, top: event.clientY, bottom: event.clientY };
          MP.folderForms.folderMenu(more, entryOf(id).folder, spot);
        },
      },
    }, toggle, more);
    return { node, toggle, name, unread, count, more, back: el('div', { class: 'mp-back', 'data-mp': '', 'aria-hidden': 'true' }) };
  }

  const entryOf = (id) => plan.folders.find((entry) => entry.folder.id === id);

  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  function paintHead(head, entry) {
    const { folder, open, count, unread, active } = entry;
    head.node.style.setProperty('--mp-c', folder.color);
    head.back.style.setProperty('--mp-c', folder.color);
    head.node.toggleAttribute('data-mp-active', active && !open);
    setText(head.name, nameOf(folder));
    head.name.title = nameOf(folder);
    setText(head.unread, unread ? String(unread) : '');
    setText(head.count, String(count));
    head.toggle.setAttribute('aria-expanded', String(open));
    head.toggle.setAttribute('aria-label', [
      nameOf(folder),
      plural('chats', count),
      unread > 0 && plural('unread', unread),
    ].filter(Boolean).join(', '));
    head.more.setAttribute('aria-label', t('folderOptions', nameOf(folder)));
  }

  const loose = (() => {
    const count = el('span', { class: 'mp-count' });
    const toggle = el('button', {
      type: 'button',
      class: 'mp-loose',
      'data-mp': '',
      on: { click: () => !isFiltering() && MP.store.update((draft) => { draft.view.unfiledCollapsed = !draft.view.unfiledCollapsed; }) },
    }, icon('chevron', 14), el('span', {}, t('noFolder')), count);
    return { node: toggle, count };
  })();

  const empty = el('div', { class: 'mp-empty', 'data-mp': '' }, el('span', {}, t('nothingUnread')),
    el('button', { type: 'button', on: { click: () => setUnreadOnly(false) } }, t('showAll')));

  const dropLine = el('div', { class: 'mp-drop-line', 'data-mp': '', 'aria-hidden': 'true' });

  const isFiltering = () => unreadOnly || MP.site.isSearching();

  function toggleFolder(id) {
    if (isFiltering()) return;
    MP.store.update((draft) => {
      const folder = MP.folders.find(draft, id);
      if (folder) folder.collapsed = !folder.collapsed;
    });
  }

  // ------------------------------------------------------------------ layout

  /**
   * The list's children in order, each with the row it holds. A wrapper with
   * several rows (a date group, for instance) is flattened with
   * `display: contents` so that its rows can join the same grid.
   */
  function itemsOf(parent, byRow, group = null, found = []) {
    for (const child of parent.children) {
      if (MP.site.ours(child)) continue;
      const inside = child.matches(S.row) ? [child] : Array.from(child.querySelectorAll(S.row));
      const several = inside.length > 1;
      child.toggleAttribute('data-mp-flat', several);
      if (several) {
        touched.add(child);
        itemsOf(child, byRow, child, found);
      } else {
        found.push({ node: child, chat: inside.length ? byRow.get(inside[0]) : null, group });
      }
    }
    return found;
  }

  function layOut(state) {
    const previous = touched;
    touched = new Set();
    const byRow = new Map(chats.map((chat) => [chat.row, chat]));
    const items = itemsOf(list, byRow);
    const nodeOf = new Map(items.filter((item) => item.chat).map((item) => [item.chat, item.node]));

    let lineNumber = 1;
    const put = (node) => {
      const text = String(lineNumber);
      if (node.style.gridRow !== text) node.style.gridRow = text;
      lineNumber += 1;
    };
    const place = (node, folder = null) => {
      touched.add(node);
      node.removeAttribute('data-mp-off');
      node.setAttribute('data-mp-item', '');
      node.toggleAttribute('data-mp-in', Boolean(folder));
      if (folder) node.style.setProperty('--mp-c', folder.color);
      else node.style.removeProperty('--mp-c');
      put(node);
    };
    const putAway = (node) => {
      touched.add(node);
      node.setAttribute('data-mp-off', '');
    };
    const hide = (chat) => (chat.renaming ? place(nodeOf.get(chat)) : putAway(nodeOf.get(chat)));
    const own = (node) => {
      if (node.parentElement !== list) list.append(node);
      put(node);
    };

    if (!MP.bar.isInHeader()) own(MP.bar.node);

    // Whatever the page shows above the first chat stays above, except the
    // title of a group, which goes with the chats of that group.
    const firstChat = items.findIndex((item) => item.chat);
    const above = items.slice(0, Math.max(0, firstChat)).filter((item) => !item.group).map((item) => item.node);
    above.forEach((node) => place(node));

    const alive = new Set();
    for (const entry of plan.folders) {
      const { folder } = entry;
      alive.add(folder.id);
      if (!heads.has(folder.id)) heads.set(folder.id, buildHead(folder.id));
      const head = heads.get(folder.id);
      if (entry.hidden) {
        head.node.remove();
        head.back.remove();
      } else {
        paintHead(head, entry);
        const start = lineNumber;
        if (head.back.parentElement !== list) list.append(head.back);
        own(head.node);
        entry.chats.forEach((chat) => place(nodeOf.get(chat), folder));
        head.back.style.gridRow = `${start} / ${lineNumber}`;
      }
      const shown = new Set(entry.hidden ? [] : entry.chats);
      entry.all.filter((chat) => !shown.has(chat)).forEach(hide);
    }
    for (const [id, head] of heads) {
      if (alive.has(id)) continue;
      head.node.remove();
      head.back.remove();
      heads.delete(id);
    }

    if (plan.unfiled.headed) {
      loose.node.setAttribute('aria-expanded', String(plan.unfiled.open));
      setText(loose.count, String(plan.unfiled.count));
      own(loose.node);
    } else {
      loose.node.remove();
    }

    // Loose rows and the page's own extras keep the order they had.
    const shown = new Set(plan.unfiled.chats);
    const outside = new Set(plan.unfiled.all);
    const groupsInUse = new Set(items.filter((item) => shown.has(item.chat)).map((item) => item.group));
    for (const { node, chat, group } of items) {
      if (above.includes(node)) continue;
      if (chat ? shown.has(chat) : !group || groupsInUse.has(group)) place(node);
      else if (!chat) putAway(node);
      else if (outside.has(chat)) hide(chat);
    }

    if (plan.empty && unreadOnly) own(empty);
    else empty.remove();

    for (const node of previous) if (!touched.has(node)) undress(node);
    for (const chat of chats) dressRow(chat, state);
  }

  // ------------------------------------------------------------------- rows

  /** Rows can be dragged, except while their title is being edited. */
  function setDraggable(row, value) {
    if (value === row.hasAttribute('data-mp-drag')) return;
    if (value) {
      row.setAttribute('data-mp-drag', row.getAttribute('draggable') || '');
      row.setAttribute('draggable', 'true');
      return;
    }
    const own = row.getAttribute('data-mp-drag');
    if (own) row.setAttribute('draggable', own);
    else row.removeAttribute('draggable');
    row.removeAttribute('data-mp-drag');
  }

  function dressRow(chat, state) {
    const { row } = chat;
    setDraggable(row, !chat.renaming);

    const folder = MP.folders.find(state, MP.folders.folderOf(state, chat));
    const share = (name, value) => {
      if (value) row.dataset[name] = value;
      else delete row.dataset[name];
    };
    // Read by the CorpPane Chrome extension, and only written when the person allows it.
    share('corppaneFolder', state.share && folder ? nameOf(folder) : '');
    share('corppaneFolderId', state.share && folder ? folder.id : '');

    let button = row.querySelector('[data-mp-move]');
    if (chat.renaming) {
      button?.remove();
      return;
    }
    if (!button) {
      button = el('button', { type: 'button', class: 'mp-move', 'data-mp': '', 'data-mp-move': '', 'aria-haspopup': 'menu' }, icon('folder', 15));
      for (const type of ['pointerdown', 'mousedown', 'keydown']) button.addEventListener(type, (event) => event.stopPropagation());
      button.addEventListener('click', onMoveClick);
      row.insertBefore(button, MP.site.rowActionSpot(row));
    }
    const label = t('moveChat', chat.title);
    if (button.getAttribute('aria-label') !== label) {
      button.setAttribute('aria-label', label);
      button.title = t('moveTo');
    }
  }

  function onMoveClick(event) {
    event.preventDefault();
    event.stopPropagation();
    const button = event.currentTarget;
    const chat = chats.find((item) => item.row.contains(button));
    if (chat) MP.folderForms.moveMenu(button, chat);
  }

  function undress(node) {
    for (const name of ['data-mp-off', 'data-mp-item', 'data-mp-in', 'data-mp-flat']) node.removeAttribute(name);
    node.style.removeProperty('grid-row');
    node.style.removeProperty('--mp-c');
  }

  // ------------------------------------------------------------ drag and drop

  let drag = null;
  let hovered = { id: '', timer: 0 };

  function onDragStart(event) {
    if (!(event.target instanceof Element)) return;
    const head = event.target.closest('.mp-folder');
    const row = event.target.closest(S.row);
    const chat = row && chats.find((item) => item.row === row);
    if (head) {
      drag = { kind: 'folder', id: head.dataset.mpFolder };
      event.dataTransfer.setData('text/plain', nameOf(entryOf(drag.id).folder));
    } else if (chat && !chat.renaming) {
      drag = { kind: 'chat', chat };
      event.dataTransfer.setData('text/plain', chat.title);
    } else {
      return;
    }
    event.stopPropagation();
    event.dataTransfer.effectAllowed = 'move';
    MP.overlay.closeMenu();
    // Changing the source during dragstart would change its drag image.
    requestAnimationFrame(() => {
      list?.setAttribute('data-mp-dragging', drag?.kind || '');
      (head || row).setAttribute('data-mp-source', '');
    });
  }

  const boxOf = (node) => node.getBoundingClientRect();
  const nodeOfChat = (chat) => chat.row.closest('[data-mp-item]') || chat.row;

  /** What is under the pointer, by position and not by element. */
  function targetAt(y) {
    for (const entry of plan.folders) {
      if (entry.hidden) continue;
      const block = boxOf(heads.get(entry.folder.id).back);
      if (y < block.top || y > block.bottom) continue;
      if (drag.kind === 'folder') {
        return { folder: entry.folder, side: y < block.top + block.height / 2 ? 'before' : 'after' };
      }
      if (y <= boxOf(heads.get(entry.folder.id).node).bottom) return { folder: entry.folder, chat: null };
      let best = null;
      for (const chat of entry.chats) {
        const box = boxOf(nodeOfChat(chat));
        const distance = Math.abs(y - (box.top + box.height / 2));
        if (!best || distance < best.distance) best = { chat, distance, side: y < box.top + box.height / 2 ? 'before' : 'after' };
      }
      return { folder: entry.folder, chat: best?.chat || null, side: best?.side };
    }
    if (drag.kind === 'folder') return null;
    const start = plan.unfiled.headed ? boxOf(loose.node).top : Infinity;
    return y >= start ? { folder: null, chat: null } : null;
  }

  function showTarget(target) {
    for (const [id, head] of heads) {
      const into = drag.kind === 'chat' && target?.folder?.id === id && !target.chat;
      head.node.toggleAttribute('data-mp-over', into);
      head.back.toggleAttribute('data-mp-over', drag.kind === 'chat' && target?.folder?.id === id);
    }
    loose.node.toggleAttribute('data-mp-over', Boolean(target) && !target.folder);

    let row = '';
    let end = false;
    if (target?.chat) {
      row = nodeOfChat(target.chat).style.gridRow;
      end = target.side === 'after';
    } else if (drag.kind === 'folder' && target && target.folder.id !== drag.id) {
      const [first, last] = heads.get(target.folder.id).back.style.gridRow.split('/').map((part) => parseInt(part, 10));
      end = target.side === 'after';
      row = String(end ? last - 1 : first);
    }
    if (!row) return dropLine.remove();
    dropLine.style.gridRow = row;
    dropLine.toggleAttribute('data-mp-end', end);
    dropLine.style.setProperty('--mp-c', target.folder.color);
    if (dropLine.parentElement !== list) list.append(dropLine);
  }

  /** Waiting over a closed folder opens it. */
  function openOnHover(target) {
    const id = drag.kind === 'chat' && target?.folder && !entryOf(target.folder.id).open ? target.folder.id : '';
    if (id === hovered.id) return;
    clearTimeout(hovered.timer);
    hovered = { id, timer: id ? setTimeout(() => toggleFolder(id), 650) : 0 };
  }

  function onDragOver(event) {
    if (!drag) return;
    event.stopPropagation();
    const target = targetAt(event.clientY);
    showTarget(target);
    openOnHover(target);
    if (!target) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }

  function onDragLeave(event) {
    if (drag && !list.contains(event.relatedTarget)) {
      showTarget(null);
      openOnHover(null);
    }
  }

  function onDrop(event) {
    if (!drag) return;
    event.preventDefault();
    event.stopPropagation();
    const target = targetAt(event.clientY);
    const what = drag;
    endDrag();
    if (!target) return;
    if (what.kind === 'folder') {
      MP.store.update((draft) => MP.folders.reorder(draft, what.id, target.folder.id, target.side));
      return;
    }
    const state = MP.store.state();
    const current = MP.folders.folderOf(state, what.chat);
    const next = target.folder?.id || '';
    if (!target.chat && next === current) return;
    if (target.chat?.key === what.chat.key) return;
    const spot = target.chat && {
      key: target.chat.key,
      side: target.side,
      visible: entryOf(next).all.map((chat) => chat.key),
    };
    MP.folderForms.moveChats([what.chat], next, spot);
  }

  function endDrag() {
    if (!drag) return;
    showTarget(null);
    openOnHover(null);
    drag = null;
    list?.removeAttribute('data-mp-dragging');
    document.querySelectorAll('[data-mp-source]').forEach((node) => node.removeAttribute('data-mp-source'));
    refresh();
  }

  const DRAG_EVENTS = { dragstart: onDragStart, dragover: onDragOver, dragleave: onDragLeave, drop: onDrop, dragend: endDrag };

  // --------------------------------------------------------------- lifecycle

  function holdList(next) {
    if (next === list) return;
    letGoOfList();
    list = next;
    if (!list) return;
    list.setAttribute('data-mp-list', '');
    for (const [type, handler] of Object.entries(DRAG_EVENTS)) list.addEventListener(type, handler);
  }

  function letGoOfList() {
    if (!list) return;
    drag = null;
    list.removeAttribute('data-mp-list');
    list.removeAttribute('data-mp-dragging');
    for (const [type, handler] of Object.entries(DRAG_EVENTS)) list.removeEventListener(type, handler);
    for (const node of touched) undress(node);
    touched = new Set();
    for (const head of heads.values()) {
      head.node.remove();
      head.back.remove();
    }
    for (const node of [loose.node, empty, dropLine]) node.remove();
    list = null;
  }

  function watchSection(next) {
    observer?.disconnect();
    observer = null;
    section = next;
    if (!section) return;
    observer = new MutationObserver(refresh);
    observer.observe(section, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'aria-current', 'title', 'data-muse-thread-id'],
    });
  }

  /** Gives the page back exactly as it was. */
  function release() {
    letGoOfList();
    MP.bar.unmount();
    document.querySelectorAll('[data-mp-move]').forEach((node) => node.remove());
    document.querySelectorAll('[data-mp-drag]').forEach((row) => {
      setDraggable(row, false);
      delete row.dataset.corppaneFolder;
      delete row.dataset.corppaneFolderId;
    });
    document.querySelectorAll('[data-mp-last]').forEach((node) => node.removeAttribute('data-mp-last'));
    watchSection(null);
    chats = [];
    plan = null;
  }

  function render() {
    scheduled = false;
    const state = MP.store.state();
    const found = state.enabled && MP.store.alive() ? MP.site.chatSection() : null;
    if (!found) {
      if (section) release();
      return;
    }
    MP.site.stampIds();
    if (!MP.site.isReady()) {
      setTimeout(refresh, 150);
      return;
    }
    if (found !== section) {
      letGoOfList();
      watchSection(found);
    }

    const rows = MP.site.rows(section);
    chats = rows.map(MP.site.readChat);
    const pairs = MP.folders.adoptable(state, chats);
    if (pairs.length) MP.store.update((draft) => MP.folders.adopt(draft, pairs));

    plan = MP.folders.arrange(state, chats, { unreadOnly, searching: MP.site.isSearching() });
    MP.bar.mount(MP.site.barSpot(section));
    MP.bar.paint({ unreadOnly, unread: plan.unread });
    holdList(MP.site.listOf(section, rows));
    if (list) layOut(state);
    for (const channels of MP.site.channelSections(section)) channels.toggleAttribute('data-mp-last', state.view.channelsLast);

    // What we just changed is not news.
    observer.takeRecords();
    for (const watcher of watchers) watcher(chats);
  }

  /**
   * Asks for a new pass. Many calls in the same frame cost one pass. Animation
   * frames stop in background tabs, so a timer takes over there.
   */
  function refresh() {
    if (scheduled) return;
    scheduled = true;
    const run = () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      if (scheduled) render();
    };
    const frame = requestAnimationFrame(run);
    const timer = setTimeout(run, 120);
  }

  /** Cheap check for the page having replaced the sidebar. */
  function check() {
    const state = MP.store.state();
    const found = state.enabled ? MP.site.chatSection() : null;
    if (found !== section || (section && !MP.bar.node.isConnected)) refresh();
  }

  function setUnreadOnly(value) {
    unreadOnly = value;
    refresh();
  }

  function setAll(collapsed) {
    return MP.store.update((draft) => {
      for (const folder of draft.folders) folder.collapsed = collapsed;
      draft.view.unfiledCollapsed = false;
    });
  }

  MP.sidebar = Object.freeze({
    refresh, check, release, setUnreadOnly, setAll,
    isUnreadOnly: () => unreadOnly,
    chats: () => chats,
    onRender(watcher) {
      watchers.add(watcher);
    },
  });
})(globalThis);
