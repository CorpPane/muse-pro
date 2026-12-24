/*
 * Muse PRO: what is saved, and where.
 *
 * Everything lives in chrome.storage.local, on this computer. Nothing is
 * synced and nothing is sent anywhere.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { dayKey, isObject, line } = MP.base;

  const KEY = Object.freeze({
    state: 'musePro.state',
    quota: 'musePro.quota',
    activity: 'musePro.activity',
    previous: 'musePro.previous',
    meta: 'musePro.meta',
  });

  /** Version 2 keys. They are read once and left in place, except the last. */
  const V2 = Object.freeze({
    state: 'museGroupsState_v1',
    quota: 'museGroupsQuota_v1',
    approvals: 'museGroupsApprovals_v1',
    account: 'museGroupsAuth_v1',
  });

  const MAX_ACTIVITY = 60;

  const listeners = new Set();
  const cache = { state: MP.state.defaults(), quota: null, activity: emptyActivity(), meta: {} };
  let loading = null;
  let queue = Promise.resolve();

  function emptyActivity() {
    return { day: '', approved: 0, entries: [] };
  }

  /** False after the extension is updated or removed while a tab stays open. */
  function alive() {
    try {
      return Boolean(chrome.runtime?.id);
    } catch {
      return false;
    }
  }

  function normalizeActivity(raw) {
    if (!isObject(raw)) return emptyActivity();
    const entries = (Array.isArray(raw.entries) ? raw.entries : []).filter(isObject).map((entry) => ({
      at: Number(entry.at) || 0,
      title: line(entry.title, 160),
      outcome: entry.outcome === 'approved' ? 'approved' : 'held',
      reason: line(entry.reason, 20),
      hit: line(entry.hit, 60),
      always: entry.always === true,
    }));
    return { day: line(raw.day, 10), approved: Math.max(0, Number(raw.approved) || 0), entries: entries.slice(0, MAX_ACTIVITY) };
  }

  function activityFromV2(raw) {
    if (!isObject(raw)) return emptyActivity();
    const recent = (Array.isArray(raw.recent) ? raw.recent : []).filter(isObject);
    const today = dayKey(Date.now());
    return normalizeActivity({
      day: today,
      approved: recent.filter((entry) => dayKey(entry.at) === today).length,
      entries: recent.map((entry) => ({ at: entry.at, title: entry.title, outcome: 'approved', reason: 'ok' })),
    });
  }

  function absorb(stored) {
    if (KEY.state in stored) cache.state = MP.state.normalize(stored[KEY.state]);
    if (KEY.quota in stored) cache.quota = isObject(stored[KEY.quota]) ? stored[KEY.quota] : null;
    if (KEY.activity in stored) cache.activity = normalizeActivity(stored[KEY.activity]);
    if (KEY.meta in stored) cache.meta = isObject(stored[KEY.meta]) ? stored[KEY.meta] : {};
  }

  /**
   * Loads everything once. On the first run after an update from version 2 it
   * converts the old data. Doing it twice gives the same result, so it does
   * not matter whether the popup or the page gets here first.
   */
  function ready() {
    loading ??= (async () => {
      if (!alive()) return;
      chrome.storage.onChanged.addListener(onChanged);
      const stored = await chrome.storage.local.get([...Object.values(KEY), ...Object.values(V2)]);
      const writes = {};
      if (!stored[KEY.state] && isObject(stored[V2.state])) {
        writes[KEY.state] = MP.state.fromV2(stored[V2.state]);
        writes[KEY.meta] = { ...stored[KEY.meta], cameFrom: 2 };
        if (isObject(stored[V2.approvals])) writes[KEY.activity] = activityFromV2(stored[V2.approvals]);
        const quota = MP.quota.normalize(stored[V2.quota]);
        if (quota) writes[KEY.quota] = { ...quota, history: stored[V2.quota].history || [] };
      }
      if (Object.keys(writes).length) await chrome.storage.local.set(writes);
      if (V2.account in stored) await chrome.storage.local.remove(V2.account);
      absorb({ ...stored, ...writes });
    })();
    return loading;
  }

  function onChanged(changes, area) {
    if (area !== 'local') return;
    const fresh = {};
    for (const key of Object.values(KEY)) {
      if (key in changes) fresh[key] = changes[key].newValue;
    }
    const names = Object.keys(KEY).filter((name) => KEY[name] in fresh);
    if (!names.length) return;
    absorb(fresh);
    for (const listener of listeners) listener(names);
  }

  /** Runs one change at a time, always on top of what is saved right now. */
  function enqueue(job) {
    const result = queue.then(async () => (alive() ? job() : undefined));
    queue = result.catch(() => {});
    return result;
  }

  /**
   * Changes the state. `edit` receives a draft and edits it in place.
   * @returns the state before the change, for undo.
   */
  function update(edit) {
    return enqueue(async () => {
      const stored = await chrome.storage.local.get(KEY.state);
      const before = MP.state.normalize(stored[KEY.state] ?? cache.state);
      const draft = structuredClone(before);
      edit(draft);
      const next = MP.state.normalize(draft);
      cache.state = next;
      await chrome.storage.local.set({ [KEY.state]: next });
      return before;
    });
  }

  /** Puts folders and chats back as they were in `before`. Folders opened or closed since then stay so. */
  function restoreFolders(before) {
    return update((draft) => {
      const collapsed = new Map(draft.folders.map((folder) => [folder.id, folder.collapsed]));
      draft.folders = before.folders.map((folder) => ({ ...folder, collapsed: collapsed.get(folder.id) ?? folder.collapsed }));
      draft.chats = before.chats;
    });
  }

  function saveQuota(reading) {
    return enqueue(async () => {
      const stored = await chrome.storage.local.get(KEY.quota);
      const next = MP.quota.record(stored[KEY.quota], reading, Date.now());
      cache.quota = next;
      await chrome.storage.local.set({ [KEY.quota]: next });
    });
  }

  /** @param entry { title, outcome: 'approved' | 'held', reason, hit, always } */
  function logActivity(entry) {
    return enqueue(async () => {
      const stored = await chrome.storage.local.get(KEY.activity);
      const current = normalizeActivity(stored[KEY.activity]);
      const now = Date.now();
      const today = dayKey(now);
      const next = normalizeActivity({
        day: today,
        approved: (current.day === today ? current.approved : 0) + (entry.outcome === 'approved' ? 1 : 0),
        entries: [{ ...entry, at: now }, ...current.entries],
      });
      cache.activity = next;
      await chrome.storage.local.set({ [KEY.activity]: next });
    });
  }

  function clearActivity() {
    return enqueue(async () => {
      const next = { ...cache.activity, entries: [] };
      cache.activity = next;
      await chrome.storage.local.set({ [KEY.activity]: next });
      await chrome.storage.local.remove(V2.approvals);
    });
  }

  function approvedToday(now = Date.now()) {
    return cache.activity.day === dayKey(now) ? cache.activity.approved : 0;
  }

  /**
   * Replaces the state by a backup and keeps the current one for undo. What is
   * switched on right now stays as it is, however old `next` may be.
   */
  function replaceState(next) {
    return enqueue(async () => {
      const stored = await chrome.storage.local.get(KEY.state);
      const before = MP.state.normalize(stored[KEY.state] ?? cache.state);
      const { enabled, approvals, share } = before;
      const clean = MP.state.normalize({ ...next, enabled, approvals, share });
      cache.state = clean;
      await chrome.storage.local.set({ [KEY.state]: clean, [KEY.previous]: { savedAt: Date.now(), state: before } });
      return before;
    });
  }

  function saveMeta(patch) {
    return enqueue(async () => {
      const stored = await chrome.storage.local.get(KEY.meta);
      const next = { ...(isObject(stored[KEY.meta]) ? stored[KEY.meta] : {}), ...patch };
      cache.meta = next;
      await chrome.storage.local.set({ [KEY.meta]: next });
    });
  }

  MP.store = Object.freeze({
    KEY, V2, alive, ready, update, restoreFolders, replaceState,
    saveQuota, logActivity, clearActivity, approvedToday, saveMeta,
    state: () => cache.state,
    quota: () => cache.quota,
    activity: () => cache.activity,
    meta: () => cache.meta,
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
})(globalThis);
