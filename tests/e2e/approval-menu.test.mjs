import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { approvalTools, eventually, open } from './harness.mjs';

let world;
let page;
let start;
let card;
let log;
let settle;

before(async () => {
  world = await open();
  page = world.page;
  ({ start, card, log, settle } = approvalTools(world));
});
after(() => world.close());
beforeEach(() => start({ mode: 'all', always: true }));

const box = 'form textarea';
const more = (name) => `[data-testid="hatch-inline-approval-card"]:has-text("${name}") [aria-haspopup="menu"]`;

test('"Always allow" is only chosen when asked for, and only for reading', async () => {
  await card({ ask: 'read the inbox' });
  await eventually(log, ['always read the inbox']);
  await card({ ask: 'send the summary to Ana' });
  await eventually(log, ['always read the inbox', 'approved send the summary to Ana']);

  await start({ mode: 'all', always: false });
  await card({ ask: 'read the inbox' });
  await eventually(log, ['approved read the inbox']);
});

test('without that item in the menu, it presses the normal button', async () => {
  await card({ ask: 'read the inbox', menu: 'Edit request' });
  await eventually(log, ['approved read the inbox']);
  assert.equal(await page.locator('[role="menu"]').count(), 0, 'and closes the menu');
});

test('never touches a menu the person opened on another card', async () => {
  await card({ ask: 'send the contract to the client', disabled: true });
  await page.dispatchEvent(more('send the contract'), 'pointerdown');
  await page.waitForSelector('[role="menu"]');
  await card({ ask: 'read the inbox' });
  await eventually(log, ['approved read the inbox']);
  await settle();
  assert.deepEqual(await log(), ['approved read the inbox']);
  assert.equal(await page.locator('[role="menu"]').count(), 1, 'the menu is still open');
});

test('what is being typed is not lost, and the message box keeps the focus', async () => {
  await page.click(box);
  await page.keyboard.type('Tell ');
  await card({ ask: 'read the inbox' });
  await page.keyboard.type('Ana that the plan is ready', { delay: 70 });
  await eventually(log, ['approved read the inbox']);
  assert.equal(await page.inputValue(box), 'Tell Ana that the plan is ready');

  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(3100);
  await card({ ask: 'read the calendar' });
  await eventually(log, ['approved read the inbox', 'always read the calendar'], { message: 'nobody is typing now' });
  await page.waitForTimeout(500);
  await page.keyboard.type('!');
  assert.equal(await page.inputValue(box), 'Tell Ana that the plan is read!y', 'the caret is where it was');
});
