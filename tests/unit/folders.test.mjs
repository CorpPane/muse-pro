import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { MP } from './core.mjs';

const F = MP.folders;
const chat = (n, title, extra = {}) => ({ key: `id${n}`, uuid: `id${n}`, titleKey: MP.base.titleKey(title), title, unread: false, active: false, ...extra });
let state;
let work;
let study;

beforeEach(() => {
  state = MP.state.defaults();
  work = F.create(state, { name: 'Work', color: '#3b82f6', rules: ['invoice', 'nota fiscal'] });
  study = F.create(state, { name: 'Study' });
});

test('rules match the start of words, without accents or case', () => {
  const inWork = (title) => F.folderOf(state, chat(1, title)) === work.id;
  assert.ok(inWork('Invoices 2026'));
  assert.ok(inWork('Re: INVOICE'));
  assert.ok(inWork('Nota  Fiscal de março'));
  assert.ok(!inWork('Reinvoice'));
  assert.ok(!inWork('Nota de fiscal'));
  assert.deepEqual(F.parseRules('a, A;  b\n\n, à'), ['a', 'b']);
});

test('what the person chose wins over the rules', () => {
  const invoice = chat(1, 'Invoice 1');
  F.file(state, [invoice], study.id);
  assert.equal(F.folderOf(state, invoice), study.id);
  F.file(state, [invoice], '');
  assert.equal(F.folderOf(state, invoice), '');
  assert.equal(state.chats.id1, F.NONE, 'remembered, or the rule would bring it back');
  const plain = chat(2, 'Trip');
  F.file(state, [plain], study.id);
  F.file(state, [plain], '');
  assert.equal('id2' in state.chats, false, 'nothing to remember without a rule');
});

test('dropping at a spot fixes the order, dropping on the folder does not', () => {
  const chats = [chat(1, 'a'), chat(2, 'b'), chat(3, 'c')];
  F.file(state, chats.slice(0, 2), study.id);
  assert.equal(study.sort, 'recent');
  F.file(state, [chats[2]], study.id, { key: 'id2', side: 'before', visible: ['id1', 'id2'] });
  assert.equal(study.sort, 'manual');
  const order = () => F.arrange(state, chats).folders[1].chats.map((item) => item.key);
  assert.deepEqual(order(), ['id1', 'id3', 'id2']);
  F.file(state, [chats[0]], study.id, { key: 'id2', side: 'after', visible: order() });
  assert.deepEqual(order(), ['id3', 'id2', 'id1']);
  F.file(state, [chats[1]], work.id);
  assert.deepEqual(study.order, ['id3', 'id1'], 'a chat that left is not in the order anymore');
  const fresh = chat(4, 'new');
  F.file(state, [fresh], study.id);
  assert.equal(study.order[0], 'id4', 'a new one goes on top');
});

test('chats that are not on screen keep their place in the order', () => {
  const chats = [1, 2, 3, 4, 5].map((n) => chat(n, `chat ${n}`));
  F.file(state, chats.slice(0, 4), study.id);
  F.update(state, study.id, { sort: 'manual', order: ['id1', 'id2', 'id3'] });
  // The page is being searched, and shows only two of them.
  F.file(state, [chats[4]], study.id, { key: 'id2', side: 'after', visible: ['id2', 'id4'] });
  assert.deepEqual(study.order, ['id1', 'id2', 'id5', 'id3', 'id4']);
});

test('deleting a folder keeps its chats', () => {
  F.file(state, [chat(1, 'a')], study.id);
  F.remove(state, study.id);
  assert.deepEqual(state.chats, {});
  assert.equal(F.folderOf(state, chat(1, 'a')), '');
});

test('reorders folders', () => {
  const third = F.create(state, { name: 'Third' });
  const names = () => state.folders.map((item) => item.name);
  F.reorder(state, third.id, work.id, 'before');
  assert.deepEqual(names(), ['Third', 'Work', 'Study']);
  F.reorder(state, third.id, work.id, 'after');
  assert.deepEqual(names(), ['Work', 'Third', 'Study']);
  F.nudge(state, study.id, -1);
  assert.deepEqual(names(), ['Work', 'Study', 'Third']);
  F.nudge(state, work.id, -1);
  assert.deepEqual(names(), ['Work', 'Study', 'Third']);
});

test('decides what is on screen', () => {
  const chats = [chat(1, 'Invoice', { unread: true, active: true }), chat(2, 'Trip'), chat(3, 'Exam', { unread: true })];
  F.file(state, [chats[2]], study.id);
  study.collapsed = true;
  let plan = F.arrange(state, chats);
  assert.deepEqual(plan.folders.map(({ open, count, unread, active, chats: list }) => [open, count, unread, active, list.length]),
    [[true, 1, 1, true, 1], [false, 1, 1, false, 0]]);
  assert.deepEqual([plan.unfiled.count, plan.unfiled.headed, plan.unread], [1, true, 2]);

  plan = F.arrange(state, chats, { unreadOnly: true });
  assert.deepEqual(plan.folders.map(({ hidden, chats: list }) => [hidden, list.length]), [[false, 1], [false, 1]]);
  assert.equal(plan.unfiled.headed, false);
  plan = F.arrange(state, [chats[1]], { unreadOnly: true });
  assert.equal(plan.empty, true);
  plan = F.arrange(MP.state.defaults(), chats);
  assert.equal(plan.unfiled.headed, false, 'no folders, no title');
});

test('chats known by title move to their id, unless two share the title', () => {
  const a = chat(1, 'Trip');
  state.chats[a.titleKey] = study.id;
  study.order = [a.titleKey];
  F.adopt(state, F.adoptable(state, [a]));
  assert.deepEqual(state.chats, { id1: study.id });
  assert.deepEqual(study.order, ['id1']);

  state.chats = { [a.titleKey]: study.id };
  assert.deepEqual(F.adoptable(state, [a, chat(2, 'Trip')]), []);
  assert.deepEqual(F.adoptable(state, [{ ...a, uuid: '' }]), []);
});
