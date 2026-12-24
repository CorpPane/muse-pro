/*
 * Muse PRO: the shape of everything the person configures.
 *
 * Whatever comes from storage, from a backup file or from version 2 goes
 * through normalize() first, so the rest of the code can trust the shape.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { clamp, hex, isObject, isSafeKey, line, uid } = MP.base;

  const SCHEMA = 3;
  const DEFAULT_COLOR = '#f59e0b';
  const MAX = Object.freeze({
    folders: 200,
    chats: 20000,
    order: 2000,
    rules: 30,
    snippets: 200,
    colors: 24,
    words: 50,
    snippetText: 12000,
  });

  /** Folder colors offered by default. The person can add their own. */
  const PALETTE = Object.freeze([
    '#f59e0b', '#f97316', '#ef4444', '#ec4899', '#a855f7', '#6366f1',
    '#3b82f6', '#06b6d4', '#14b8a6', '#22c55e', '#84cc16', '#94a3b8',
  ]);

  function defaults() {
    return {
      schema: SCHEMA,
      enabled: true,
      view: { times: true, tint: true, channelsLast: true, unfiledCollapsed: false },
      sound: { done: true, scope: 'away', waiting: true, volume: 0.7 },
      approvals: {
        enabled: false,
        mode: 'read',
        always: false,
        queue: false,
        sound: true,
        until: 0,
        never: [],
      },
      folders: [],
      chats: {},
      colors: [],
      snippets: [],
      share: false,
    };
  }

  const list = (value) => (Array.isArray(value) ? value : []);
  const strings = (value, max, size) => [
    ...new Set(list(value).filter((v) => typeof v === 'string').map((v) => line(v, size)).filter(Boolean)),
  ].slice(0, max);

  function normalizeFolder(raw) {
    if (!isObject(raw) || !isSafeKey(raw.id)) return null;
    return {
      id: raw.id.slice(0, 80),
      name: line(raw.name, 80),
      color: hex(raw.color) || DEFAULT_COLOR,
      collapsed: Boolean(raw.collapsed),
      sort: raw.sort === 'manual' ? 'manual' : 'recent',
      order: list(raw.order).filter(isSafeKey).slice(0, MAX.order),
      rules: strings(raw.rules, MAX.rules, 60),
    };
  }

  function normalizeSnippet(raw, index) {
    if (!isObject(raw) || typeof raw.trigger !== 'string' || typeof raw.text !== 'string') return null;
    // Version 2 accepted names made only of symbols, such as "/?".
    const trigger = triggerName(raw.trigger) || (raw.trigger.trim() && `shortcut-${index + 1}`);
    if (!trigger || !raw.text.trim()) return null;
    return {
      id: isSafeKey(raw.id) ? raw.id.slice(0, 80) : uid('s'),
      trigger,
      text: raw.text.slice(0, MAX.snippetText),
      hotkey: line(raw.hotkey, 40),
    };
  }

  /** "/Weekly report" becomes "weekly-report". The slash is only for display. */
  function triggerName(text) {
    return String(text ?? '')
      .trim()
      .replace(/^\/+/, '')
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^\p{L}\p{N}_-]/gu, '')
      .slice(0, 32);
  }

  /** @returns a complete, safe state, whatever `raw` is. */
  function normalize(raw) {
    const base = defaults();
    if (!isObject(raw)) return base;
    const view = isObject(raw.view) ? raw.view : {};
    const sound = isObject(raw.sound) ? raw.sound : {};
    const approvals = isObject(raw.approvals) ? raw.approvals : {};

    const folders = [];
    const known = new Set();
    for (const item of list(raw.folders)) {
      const folder = normalizeFolder(item);
      if (!folder || known.has(folder.id) || folders.length >= MAX.folders) continue;
      known.add(folder.id);
      folders.push(folder);
    }

    const chats = {};
    let count = 0;
    for (const [key, value] of Object.entries(isObject(raw.chats) ? raw.chats : {})) {
      if (count >= MAX.chats) break;
      if (!isSafeKey(key) || (value !== '-' && !known.has(value))) continue;
      chats[key.slice(0, 400)] = value;
      count += 1;
    }

    return {
      schema: SCHEMA,
      enabled: raw.enabled !== false,
      view: {
        times: view.times !== false,
        tint: view.tint !== false,
        channelsLast: view.channelsLast !== false,
        unfiledCollapsed: Boolean(view.unfiledCollapsed),
      },
      sound: {
        done: sound.done !== false,
        scope: sound.scope === 'always' ? 'always' : 'away',
        waiting: sound.waiting !== false,
        volume: sound.volume === undefined ? base.sound.volume : clamp(sound.volume, 0, 1),
      },
      approvals: {
        enabled: approvals.enabled === true,
        mode: approvals.mode === 'all' ? 'all' : 'read',
        always: approvals.always === true,
        queue: approvals.queue === true,
        sound: approvals.sound !== false,
        until: clamp(approvals.until, 0, Number.MAX_SAFE_INTEGER),
        never: strings(approvals.never, MAX.words, 60),
      },
      folders,
      chats,
      colors: [...new Set(list(raw.colors).map(hex).filter(Boolean))].slice(0, MAX.colors),
      snippets: list(raw.snippets).map(normalizeSnippet).filter(Boolean).slice(0, MAX.snippets),
      share: raw.share === true,
    };
  }

  /**
   * Version 2 state (and backups, which share its field names) to version 3.
   *
   * Two settings are not carried over as they were:
   * - "Always allow" was on by default in version 2 and grants a permanent
   *   permission inside Muse, so it starts off and is asked for again.
   * - "Read-only" keeps its name but became an allow list.
   */
  function fromV2(raw) {
    if (!isObject(raw)) return defaults();
    const auto = isObject(raw.autoApprove) ? raw.autoApprove : {};
    return normalize({
      enabled: raw.enabled,
      view: {
        times: raw.showAllTimestamps,
        tint: raw.tintedGroups,
        channelsLast: raw.channelsAtBottom,
        unfiledCollapsed: raw.ungroupedCollapsed,
      },
      sound: { done: raw.soundEnabled, scope: raw.soundMode === 'all' ? 'always' : 'away' },
      approvals: {
        enabled: auto.enabled === true,
        mode: auto.mode === 'readonly' ? 'read' : 'all',
        always: false,
        queue: auto.expandPendingPanel === true,
        sound: auto.soundEnabled,
      },
      folders: foldersFromV2(raw.groups),
      chats: raw.assignments,
      colors: raw.customColors,
      snippets: raw.snippets,
      share: raw.corppaneBridgeEnabled,
    });
  }

  function foldersFromV2(groups) {
    return list(groups).filter(isObject).map((group) => ({
      id: group.id,
      name: group.name,
      color: group.color,
      collapsed: group.collapsed,
      order: group.threadOrder,
      sort: group.sort || (list(group.threadOrder).length ? 'manual' : 'recent'),
      rules: group.rules,
    }));
  }

  /**
   * What the person arranged, in one text, to tell whether it changed since an
   * "Undo" was offered. Opening or closing a folder does not count.
   */
  function picture({ folders, chats, colors, snippets }) {
    return JSON.stringify([folders.map((folder) => ({ ...folder, collapsed: false })), chats, colors, snippets]);
  }

  /**
   * Backup file. Folders, chats and shortcuts keep the version 2 field names
   * because the CorpPane Chrome extension reads the same file.
   */
  function toBackup(state, now) {
    return {
      app: 'muse-pro',
      version: SCHEMA,
      exportedAt: new Date(now).toISOString(),
      groups: state.folders.map((f) => ({
        id: f.id,
        name: f.name,
        color: f.color,
        collapsed: f.collapsed,
        threadOrder: f.order,
        sort: f.sort,
        rules: f.rules,
      })),
      assignments: { ...state.chats },
      snippets: state.snippets.map((s) => ({ ...s, trigger: `/${s.trigger}` })),
      customColors: [...state.colors],
      settings: { view: { ...state.view }, sound: { ...state.sound } },
    };
  }

  /**
   * Reads a backup from any version. Auto-approve is never changed by a file:
   * a backup received from someone else must not be able to turn it on.
   *
   * @returns the next state, or null when the file is not a backup.
   */
  function fromBackup(raw, current) {
    if (!isObject(raw) || !(Array.isArray(raw.groups) || Array.isArray(raw.snippets))) return null;
    const settings = isObject(raw.settings) ? raw.settings : null;
    const legacy = fromV2(raw);
    const next = normalize({
      ...legacy,
      view: settings ? settings.view : legacy.view,
      sound: settings ? settings.sound : legacy.sound,
    });
    next.enabled = current.enabled;
    next.approvals = structuredClone(current.approvals);
    next.share = current.share;
    return next;
  }

  MP.state = Object.freeze({
    SCHEMA, MAX, PALETTE, DEFAULT_COLOR,
    defaults, normalize, fromV2, picture, toBackup, fromBackup, triggerName,
  });
})(globalThis);
