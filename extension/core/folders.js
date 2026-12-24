/*
 * Muse PRO: folder rules, without touching the page.
 *
 * A "chat" here is what page/site.js reads from the sidebar:
 *   { key, titleKey, uuid, title, unread, active }
 *
 * Functions that change something receive a draft of the state and edit it.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { fold, line, hex, uid } = MP.base;
  const { MAX, DEFAULT_COLOR } = MP.state;

  /** Explicit "no folder". It wins over automatic rules. */
  const NONE = '-';

  const find = (state, id) => state.folders.find((folder) => folder.id === id) || null;

  /** Words, padded with one space on each side so rules can match word starts. */
  function wordsOf(text) {
    return ` ${fold(text).replace(/[^\p{L}\p{N}#@&+]+/gu, ' ').trim()} `;
  }

  /** A rule matches from the start of a word: "invoice" finds "Invoices 2026". */
  function ruleMatches(folder, title) {
    if (!folder.rules.length) return false;
    const words = wordsOf(title);
    return folder.rules.some((rule) => {
      const wanted = wordsOf(rule).trimEnd();
      return wanted.trim() !== '' && words.includes(wanted);
    });
  }

  /** What the person decided for this chat, or undefined when nothing was decided. */
  function explicitFolder(state, chat) {
    for (const key of [chat.uuid, chat.titleKey]) {
      const value = key ? state.chats[key] : undefined;
      if (value === NONE || (value && find(state, value))) return value;
    }
    return undefined;
  }

  /** @returns the folder id a chat belongs to, or '' when it has none. */
  function folderOf(state, chat) {
    const explicit = explicitFolder(state, chat);
    if (explicit !== undefined) return explicit === NONE ? '' : explicit;
    const automatic = state.folders.find((folder) => ruleMatches(folder, chat.title));
    return automatic ? automatic.id : '';
  }

  function parseRules(text) {
    const parts = Array.isArray(text) ? text : String(text ?? '').split(/[,;\n]/);
    const seen = new Set();
    const rules = [];
    for (const part of parts) {
      const rule = line(part, 60);
      const id = wordsOf(rule).trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      rules.push(rule);
    }
    return rules.slice(0, MAX.rules);
  }

  function create(state, { name, color, rules } = {}) {
    if (state.folders.length >= MAX.folders) return null;
    const folder = {
      id: uid('f'),
      name: line(name, 80),
      color: hex(color) || DEFAULT_COLOR,
      collapsed: false,
      sort: 'recent',
      order: [],
      rules: parseRules(rules || []),
    };
    state.folders.push(folder);
    return folder;
  }

  function update(state, id, patch) {
    const folder = find(state, id);
    if (!folder) return null;
    if (patch.name !== undefined) folder.name = line(patch.name, 80);
    if (patch.color !== undefined) folder.color = hex(patch.color) || folder.color;
    if (patch.rules !== undefined) folder.rules = parseRules(patch.rules);
    if (patch.collapsed !== undefined) folder.collapsed = Boolean(patch.collapsed);
    if (patch.sort !== undefined) folder.sort = patch.sort === 'manual' ? 'manual' : 'recent';
    if (patch.order !== undefined) folder.order = [...patch.order].slice(0, MAX.order);
    return folder;
  }

  /** Deletes the folder only. Its chats go back to "no folder". */
  function remove(state, id) {
    state.folders = state.folders.filter((folder) => folder.id !== id);
    for (const [key, value] of Object.entries(state.chats)) {
      if (value === id) delete state.chats[key];
    }
  }

  /**
   * Puts chats in a folder, or takes them out when folderId is ''.
   *
   * `spot` is where they were dropped: { key, side: 'before' | 'after' }, with
   * `visible` being the order on screen. Dropping at a spot fixes the order of
   * that folder; dropping on the folder itself keeps the current sorting. Chats
   * that are not on screen, as during a search, keep the place they had.
   */
  function file(state, chats, folderId, spot = null) {
    const target = folderId ? find(state, folderId) : null;
    if (folderId && !target) return;
    const keys = chats.map((chat) => chat.key);

    for (const chat of chats) {
      if (chat.uuid && chat.titleKey) delete state.chats[chat.titleKey];
      if (target) {
        state.chats[chat.key] = target.id;
      } else if (state.folders.some((folder) => ruleMatches(folder, chat.title))) {
        state.chats[chat.key] = NONE;
      } else {
        delete state.chats[chat.key];
      }
    }

    for (const folder of state.folders) {
      if (folder !== target) folder.order = folder.order.filter((key) => !keys.includes(key));
    }
    if (!target) return;

    if (spot && spot.key && !keys.includes(spot.key)) {
      const saved = target.sort === 'manual' ? target.order : [];
      const order = [...new Set([...saved, ...(spot.visible || target.order)])].filter((key) => !keys.includes(key));
      const index = order.indexOf(spot.key);
      const at = index < 0 ? order.length : spot.side === 'before' ? index : index + 1;
      order.splice(at, 0, ...keys);
      target.order = order.slice(0, MAX.order);
      target.sort = 'manual';
    } else if (target.sort === 'manual') {
      target.order = [...keys, ...target.order.filter((key) => !keys.includes(key))].slice(0, MAX.order);
    }
  }

  /** Moves a folder before or after another one. */
  function reorder(state, id, targetId, side) {
    if (id === targetId) return;
    const moving = find(state, id);
    if (!moving || !find(state, targetId)) return;
    const rest = state.folders.filter((folder) => folder !== moving);
    const index = rest.findIndex((folder) => folder.id === targetId);
    rest.splice(side === 'before' ? index : index + 1, 0, moving);
    state.folders = rest;
  }

  /** Moves a folder one step: -1 is up, 1 is down. */
  function nudge(state, id, step) {
    const index = state.folders.findIndex((folder) => folder.id === id);
    const next = index + step;
    if (index < 0 || next < 0 || next >= state.folders.length) return;
    const [folder] = state.folders.splice(index, 1);
    state.folders.splice(next, 0, folder);
  }

  function sorted(folder, chats) {
    if (folder.sort !== 'manual' || !folder.order.length) return chats;
    const rank = new Map(folder.order.map((key, index) => [key, index]));
    const of = (chat) => rank.get(chat.key) ?? rank.get(chat.titleKey) ?? Infinity;
    return chats
      .map((chat, index) => ({ chat, index, rank: of(chat) }))
      .sort((a, b) => (a.rank === b.rank ? a.index - b.index : a.rank - b.rank))
      .map((entry) => entry.chat);
  }

  /**
   * Decides what the sidebar shows.
   *
   * @param options.unreadOnly  the unread filter is on
   * @param options.searching   Muse is filtering the list by a search text
   */
  function arrange(state, chats, { unreadOnly = false, searching = false } = {}) {
    const inside = new Map(state.folders.map((folder) => [folder.id, []]));
    const outside = [];
    for (const chat of chats) {
      const id = folderOf(state, chat);
      if (id) inside.get(id).push(chat);
      else outside.push(chat);
    }

    const filtering = unreadOnly || searching;
    const shown = (chat) => !unreadOnly || chat.unread;
    const unreadIn = (group) => group.filter((chat) => chat.unread).length;

    const folders = state.folders.map((folder) => {
      const all = sorted(folder, inside.get(folder.id));
      const matching = all.filter(shown);
      const open = filtering ? true : !folder.collapsed;
      return {
        folder,
        all,
        chats: open ? matching : [],
        open,
        hidden: filtering && matching.length === 0,
        count: all.length,
        unread: unreadIn(all),
        active: all.some((chat) => chat.active),
      };
    });

    const matching = outside.filter(shown);
    const headed = state.folders.length > 0;
    const open = !headed || filtering || !state.view.unfiledCollapsed;
    return {
      folders,
      unfiled: {
        all: outside,
        chats: open ? matching : [],
        open,
        headed: headed && !(filtering && matching.length === 0),
        count: outside.length,
        unread: unreadIn(outside),
      },
      unread: unreadIn(chats),
      empty: filtering && !folders.some((entry) => entry.chats.length) && matching.length === 0,
    };
  }

  /**
   * Version 2 stored some chats by title, before knowing their id. Once the id
   * is known, and if no other chat has the same title, the entry moves to it.
   *
   * @returns the pairs to move, or an empty list.
   */
  function adoptable(state, chats) {
    const byTitle = new Map();
    for (const chat of chats) {
      if (!byTitle.has(chat.titleKey)) byTitle.set(chat.titleKey, []);
      byTitle.get(chat.titleKey).push(chat);
    }
    const pairs = [];
    for (const [title, group] of byTitle) {
      const chat = group[0];
      if (group.length === 1 && chat.uuid && state.chats[title] && !state.chats[chat.uuid]) {
        pairs.push({ from: title, to: chat.uuid });
      }
    }
    return pairs;
  }

  function adopt(state, pairs) {
    for (const { from, to } of pairs) {
      if (!state.chats[from] || state.chats[to]) continue;
      state.chats[to] = state.chats[from];
      delete state.chats[from];
      for (const folder of state.folders) {
        folder.order = folder.order.map((key) => (key === from ? to : key));
      }
    }
  }

  MP.folders = Object.freeze({
    NONE, find, folderOf, explicitFolder, ruleMatches, parseRules,
    create, update, remove, file, reorder, nudge, arrange, adoptable, adopt,
  });
})(globalThis);
