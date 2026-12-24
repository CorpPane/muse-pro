import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MP } from './core.mjs';

/** chrome.storage.local in memory. */
function fakeChrome(data = {}) {
  const listeners = [];
  const store = structuredClone(data);
  const tell = (changes) => setImmediate(() => listeners.forEach((listener) => listener(changes, 'local')));
  return {
    data: store,
    runtime: { id: 'x' },
    storage: {
      onChanged: { addListener: (listener) => listeners.push(listener) },
      local: {
        async get(keys) {
          const wanted = [keys].flat();
          return structuredClone(Object.fromEntries(Object.entries(store).filter(([key]) => wanted.includes(key))));
        },
        async set(values) {
          Object.assign(store, structuredClone(values));
          tell(Object.fromEntries(Object.entries(values).map(([key, newValue]) => [key, { newValue }])));
        },
        async remove(key) {
          delete store[key];
        },
      },
    },
  };
}

let round = 0;
async function load(data) {
  globalThis.chrome = fakeChrome(data);
  round += 1;
  await import(`../../extension/core/store.js?${round}`);
  await MP.store.ready();
  return MP.store;
}

test('changes made at the same time do not erase each other', async () => {
  const store = await load();
  await Promise.all(['a', 'b', 'c'].map((name) => store.update((draft) => { MP.folders.create(draft, { name }); })));
  assert.deepEqual(store.state().folders.map((item) => item.name), ['a', 'b', 'c']);
  assert.deepEqual(chrome.data['musePro.state'].folders.map((item) => item.name), ['a', 'b', 'c']);
});

test('a change starts from what is saved, not from what this tab remembers', async () => {
  const store = await load();
  const other = MP.state.defaults();
  MP.folders.create(other, { name: 'from another tab' });
  chrome.data['musePro.state'] = other;
  await store.update((draft) => { draft.view.times = false; });
  assert.equal(store.state().folders.length, 1);
});

test('undo puts folders back and leaves the rest alone', async () => {
  const store = await load();
  await store.update((draft) => { MP.folders.create(draft, { name: 'a' }); });
  await store.update((draft) => { MP.folders.create(draft, { name: 'b' }); });
  const before = await store.update((draft) => { draft.folders.pop(); });
  await store.update((draft) => { draft.share = true; draft.folders[0].collapsed = true; });
  await store.restoreFolders(before);
  assert.deepEqual(store.state().folders.map(({ name, collapsed }) => [name, collapsed]), [['a', true], ['b', false]]);
  assert.equal(store.state().share, true);
});

test('a backup, or undoing it, never switches anything on or off', async () => {
  const store = await load();
  const old = structuredClone(store.state());
  old.approvals = { ...old.approvals, enabled: true, mode: 'all' };
  await store.update((draft) => { draft.enabled = false; draft.share = true; draft.approvals.never = ['boss']; });
  await store.replaceState({ ...old, folders: [{ id: 'f', name: 'From the file' }] });
  const { enabled, share, approvals, folders } = store.state();
  assert.deepEqual([enabled, share, approvals.enabled, approvals.mode, approvals.never], [false, true, false, 'read', ['boss']]);
  assert.equal(folders[0].name, 'From the file');
});

test('a failure in one change does not block the next', async () => {
  const store = await load();
  await assert.rejects(store.update(() => { throw new Error('x'); }));
  await store.update((draft) => { draft.share = true; });
  assert.equal(store.state().share, true);
});

test('counts approvals by day', async () => {
  const store = await load({ 'musePro.activity': { day: '2000-01-01', approved: 9, entries: [] }, museGroupsApprovals_v1: { recent: [] } });
  assert.equal(store.approvedToday(), 0);
  await store.logActivity({ title: 'x', outcome: 'approved', reason: 'ok' });
  await store.logActivity({ title: 'y', outcome: 'held', reason: 'money', hit: 'pay' });
  assert.equal(store.approvedToday(), 1);
  assert.deepEqual(store.activity().entries.map((entry) => entry.title), ['y', 'x']);
  await store.clearActivity();
  assert.equal(store.activity().entries.length, 0);
  assert.equal(store.approvedToday(), 1, 'clearing the list keeps the count');
  assert.equal('museGroupsApprovals_v1' in chrome.data, false, 'the list of version 2 goes too');
});

test('removes the account data of version 2 and keeps the rest', async () => {
  const store = await load({ museGroupsState_v1: { groups: [{ id: 'g', name: 'Work' }], assignments: {} }, museGroupsAuth_v1: { token: 'x' } });
  assert.equal(store.state().folders[0].name, 'Work');
  assert.deepEqual(store.meta(), { cameFrom: 2 });
  assert.equal('museGroupsAuth_v1' in chrome.data, false);
  assert.equal('museGroupsState_v1' in chrome.data, true);
});

test('stops quietly when the extension was updated', async () => {
  const store = await load();
  chrome.runtime = {};
  assert.equal(store.alive(), false);
  assert.equal(await store.update(() => assert.fail()), undefined);
});
