import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MP } from './core.mjs';

const { defaults, normalize, fromV2, toBackup, fromBackup, triggerName, MAX } = MP.state;

test('starts on, with auto-approve off', () => {
  const state = defaults();
  assert.equal(state.enabled, true);
  assert.equal(state.approvals.enabled, false);
  assert.equal(state.approvals.always, false);
  assert.equal(state.share, false);
  assert.deepEqual(normalize(undefined), state);
  assert.deepEqual(normalize(state), state, 'normalizing twice changes nothing');
});

test('strange data becomes a valid state', () => {
  for (const raw of [null, 5, 'x', [], { folders: 'no', chats: [], approvals: 1, view: null, snippets: {} }]) {
    assert.deepEqual(normalize(raw), defaults());
  }
  const state = normalize(JSON.parse(`{
    "folders": [{"id":"a","name":"  A   b ","color":"#ABC"}, {"id":"a","name":"repeated"}, {"id":"__proto__"}, {"id":""}, 7],
    "chats": {"x":"a","y":"missing","z":"-","__proto__":"a","constructor":"a"},
    "colors": ["#fff","red","#FFFFFF"],
    "approvals": {"enabled":"yes","mode":"everything","until":"soon","never":["a","a",3,""]},
    "sound": {"volume": 9},
    "snippets": [{"trigger":"/Hi There!","text":"x"},{"trigger":"","text":"x"},{"trigger":"ok","text":"  "}]
  }`));
  assert.deepEqual(state.folders, [{ id: 'a', name: 'A b', color: '#aabbcc', collapsed: false, sort: 'recent', order: [], rules: [] }]);
  assert.deepEqual(state.chats, { x: 'a', z: '-' });
  assert.deepEqual(state.colors, ['#ffffff']);
  assert.equal(state.approvals.enabled, false, 'only true turns it on');
  assert.equal(state.approvals.mode, 'read');
  assert.equal(state.approvals.until, 0);
  assert.deepEqual(state.approvals.never, ['a']);
  assert.equal(state.sound.volume, 1);
  assert.deepEqual(state.snippets.map(({ trigger }) => trigger), ['hi-there']);
  assert.equal({}.polluted, undefined);
});

test('respects the limits', () => {
  const state = normalize({
    folders: Array.from({ length: MAX.folders + 5 }, (_, i) => ({ id: `f${i}`, name: 'x' })),
    snippets: Array.from({ length: MAX.snippets + 5 }, (_, i) => ({ trigger: `t${i}`, text: 'x'.repeat(MAX.snippetText + 10) })),
  });
  assert.equal(state.folders.length, MAX.folders);
  assert.equal(state.snippets.length, MAX.snippets);
  assert.equal(state.snippets[0].text.length, MAX.snippetText);
});

const V2 = {
  enabled: true,
  groups: [{ id: 'g', name: 'Work', color: '#3b82f6', collapsed: true, threadOrder: ['k1', 'k2'] }, { id: 'h', name: 'Home' }],
  assignments: { k1: 'g', k2: 'g', k3: 'gone' },
  snippets: [{ id: 's', trigger: '/hi', text: 'Hello', hotkey: 'Alt+1' }],
  customColors: ['#123456'],
  showAllTimestamps: false,
  soundEnabled: true,
  corppaneBridgeEnabled: true,
  autoApprove: { enabled: true, mode: 'readonly', preferAlwaysAllow: true },
};

test('brings version 2 over, asking again for the permanent permission', () => {
  const state = fromV2(V2);
  assert.deepEqual(state.folders.map(({ id, sort, order, collapsed }) => [id, sort, order, collapsed]),
    [['g', 'manual', ['k1', 'k2'], true], ['h', 'recent', [], false]]);
  assert.deepEqual(state.chats, { k1: 'g', k2: 'g' });
  assert.deepEqual(state.snippets, [{ id: 's', trigger: 'hi', text: 'Hello', hotkey: 'Alt+1' }]);
  assert.equal(state.view.times, false);
  assert.equal(state.view.tint, true);
  assert.equal(state.share, true);
  assert.deepEqual([state.approvals.enabled, state.approvals.mode, state.approvals.always], [true, 'read', false]);
  assert.equal(fromV2({ autoApprove: { enabled: true } }).approvals.mode, 'all');
  assert.deepEqual(fromV2(null), defaults());
});

test('shortcuts named only with symbols get a name', () => {
  const snippets = ['/?', '/hi', '/\u{1F44D}', '/'].map((trigger, i) => ({ id: `s${i}`, trigger, text: `text ${i}` }));
  const state = fromV2({ snippets });
  assert.deepEqual(state.snippets.map(({ trigger }) => trigger), ['shortcut-1', 'hi', 'shortcut-3', 'shortcut-4']);
  assert.deepEqual(normalize(state).snippets, state.snippets, 'and keep it');
});

test('a backup goes out and comes back the same', () => {
  const state = { ...fromV2(V2), view: { times: false, tint: false, channelsLast: false, unfiledCollapsed: true } };
  state.folders[0].rules = ['invoice'];
  const file = JSON.parse(JSON.stringify(toBackup(state, 0)));
  const back = fromBackup(file, defaults());
  for (const part of ['folders', 'chats', 'snippets', 'colors', 'view', 'sound']) assert.deepEqual(back[part], state[part], part);
  assert.deepEqual(Object.keys(file).sort(), ['app', 'assignments', 'customColors', 'exportedAt', 'groups', 'settings', 'snippets', 'version']);
});

test('a backup never changes what can approve, share or be off', () => {
  const current = normalize({ enabled: false, share: false, approvals: { enabled: false, never: ['boss'] } });
  const next = fromBackup({ ...V2, approvals: { enabled: true, mode: 'all', always: true }, enabled: true, share: true }, current);
  assert.deepEqual(next.approvals, current.approvals);
  assert.equal(next.enabled, false);
  assert.equal(next.share, false);
});

test('refuses files that are not a backup', () => {
  for (const raw of [null, [], {}, { hello: 1 }, 'text', { groups: {} }]) assert.equal(fromBackup(raw, defaults()), null);
});

test('shortcut names', () => {
  assert.equal(triggerName('/Weekly  Report!'), 'weekly-report');
  assert.equal(triggerName('  //reunião_2 '), 'reunião_2');
  assert.equal(triggerName('///'), '');
  assert.equal(triggerName('a'.repeat(50)).length, 32);
});
