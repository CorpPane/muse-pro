import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MP } from './core.mjs';

const Q = MP.quota;
const S = MP.snippets;
const HOUR = 3_600_000;
const now = Date.UTC(2026, 11, 24, 12);

const body = (subscription) => `0:{"a":"$@1"}\n1:${JSON.stringify({ x: [{ subscription }] })}\n`;
const usage = (patch = {}) => ({ percentUsed: 40, resetsAt: (now + 3 * 24 * HOUR) / 1000, state: 'ACTIVE', ...patch });

test('reads the usage from the lines the page receives', () => {
  const reading = Q.parse(body({ tier: { name: 'Muse Plus' }, usage: usage(), topupBalance: 0 }), now);
  assert.equal(reading.percentUsed, 40);
  assert.equal(reading.plan, 'Muse Plus');
  assert.equal(reading.resetAt, now + 3 * 24 * HOUR);
  assert.equal(Q.parse(JSON.stringify({ subscription: { usage: usage({ percentUsed: 150 }) } }), now).percentUsed, 100);
  assert.equal(Q.parse(body({ usage: { state: 'UNLIMITED' } }), now).unlimited, true);
});

test('ignores everything else', () => {
  for (const text of ['', 'usage', '"usage"', '1:{"usage":', body({ usage: {} }), body({ usage: { percentUsed: '40' } }), 5, null]) {
    assert.equal(Q.parse(text, now), null);
  }
});

test('keeps a short history', () => {
  let stored = null;
  for (const [hours, percentUsed] of [[0, 1], [0.1, 1], [0.2, 2], [2, 2]]) {
    stored = Q.record(stored, { percentUsed, resetAt: now + 100 * HOUR, plan: 'Plus' }, now + hours * HOUR);
  }
  assert.deepEqual(stored.history.map((point) => point.pct), [1, 2, 2]);
  const later = Q.record(stored, { percentUsed: 3, resetAt: null, plan: '' }, now + 3 * HOUR);
  assert.equal(later.resetAt, now + 100 * HOUR, 'a reading without a date keeps the known one');
  assert.equal(later.plan, 'Plus');
});

test('says whether it lasts until the reset', () => {
  const at = (percentUsed, daysLeft) => Q.outlook({ percentUsed, resetAt: now + daysLeft * 24 * HOUR }, now);
  assert.equal(at(40, 3).state, 'ok');
  assert.equal(at(80, 3).state, 'short');
  assert.ok(at(80, 3).runsOutAt > now && at(80, 3).runsOutAt < now + 3 * 24 * HOUR);
  assert.equal(at(100, 3).state, 'full');
  assert.equal(at(40, -1).state, 'reset');
  assert.equal(at(5, 6.9).state, 'none', 'too early to say');
  assert.equal(Q.outlook({ percentUsed: 0, unlimited: true }, now).state, 'unlimited');
  assert.equal(Q.outlook(null, now).state, 'none');
  assert.deepEqual([20, 75, 90].map((percentUsed) => Q.level({ percentUsed })), ['calm', 'warning', 'critical']);
});

test('finds the /name being typed', () => {
  assert.deepEqual(S.typedTrigger('/su'), { query: 'su', length: 3 });
  assert.deepEqual(S.typedTrigger('hello /'), { query: '', length: 1 });
  for (const text of ['and/or', 'https://a', '/a b', 'x', '', null]) assert.equal(S.typedTrigger(text), null);
});

test('looks for shortcuts by name first, then by text', () => {
  const list = [{ trigger: 'reply', text: 'summary' }, { trigger: 'my-summary', text: '' }, { trigger: 'summary', text: '' }, { trigger: 'x', text: '' }];
  assert.deepEqual(S.search(list, 'sum').map((item) => item.trigger), ['summary', 'my-summary', 'reply']);
  assert.equal(S.search(list, '').length, 4);
});

test('fills blanks', () => {
  const text = 'Hi {{name}}, {{ topic }}! {{date}} {{cursor}}- {{name}} {{ }} {x}';
  assert.deepEqual(S.blanks(text), ['name', 'topic']);
  const filled = S.fill(text, { name: 'Ana', topic: '$& {{date}}' }, { now, language: 'en-US' });
  assert.equal(filled.text, 'Hi Ana, $& {{date}}! 12/24/2026 - Ana {{ }} {x}');
  assert.equal(filled.text.slice(filled.caret), '- Ana {{ }} {x}');
  assert.equal(S.fill('plain').caret, -1);
});

test('names key combinations by the physical key', () => {
  const press = (patch) => S.combo({ code: '', key: '', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...patch });
  assert.equal(press({ code: 'Digit1', key: '¡', altKey: true }), 'Alt+1', 'Option+1 on a Mac');
  assert.equal(press({ code: 'KeyK', key: 'k', ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+K');
  assert.equal(press({ key: 'Shift', shiftKey: true }), '');
  assert.equal(S.isUsableCombo('Shift+K'), false);
  assert.equal(S.isUsableCombo('Alt+Shift+K'), true);
  assert.equal(S.isUsableCombo('Alt+'), false);
  assert.equal(S.byCombo([{ hotkey: 'Alt+1' }], 'alt+1').hotkey, 'Alt+1');
  assert.equal(S.byCombo([{ hotkey: '' }], ''), null);
});

test('still knows the combinations saved by version 2, which kept the character', () => {
  const press = (patch) => S.typedCombo({ code: 'Digit1', key: '', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...patch });
  assert.equal(press({ key: '\u00A1', altKey: true }), 'Alt+\u00A1', 'Option+1 on a Mac');
  assert.equal(press({ key: '!', altKey: true, shiftKey: true }), 'Alt+Shift+!');
  assert.equal(press({ key: 'Shift', shiftKey: true }), '');
});

test('small helpers', () => {
  const { fold, line, hex, dayKey, titleKey } = MP.base;
  assert.equal(fold('  Ação\u200B  RÁPIDA '), 'acao rapida');
  assert.equal(line('a\n b', 3), 'a b');
  assert.deepEqual([hex('ABC'), hex('#123456'), hex('red'), hex(null)], ['#aabbcc', '#123456', null, null]);
  assert.match(dayKey(now), /^2026-12-2[45]$/);
  assert.equal(titleKey('  Minha  Conversa '), 'title:minha conversa');
});
