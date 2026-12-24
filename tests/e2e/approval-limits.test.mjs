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
beforeEach(() => start());

test('waits for a disabled button and does not insist forever', async () => {
  await card({ ask: 'read the notes', disabled: true });
  await settle();
  assert.deepEqual(await log(), []);
  await page.evaluate(() => window.site.set((state) => ({ cards: state.cards.map((item) => ({ ...item, disabled: false })) })));
  await eventually(log, ['approved read the notes']);

  // A card that ignores the click is tried twice, not in a loop.
  await page.evaluate(() => {
    window.clicks = 0;
    document.addEventListener('click', (event) => {
      if (!event.target.closest('[data-hatch-approval-primary-action]')) return;
      window.clicks += 1;
      event.stopPropagation();
    }, true);
  });
  await card({ ask: 'read the agenda' });
  await page.waitForTimeout(6000);
  assert.ok(await page.evaluate(() => window.clicks) <= 2);
});

test('opens the requests that are waiting in the list, one by one', async () => {
  await start({ queue: true });
  await page.evaluate(() => {
    window.site.queue({ ask: 'read the invoices' });
    window.site.queue({ ask: 'delete the invoices' });
    window.site.queue({ ask: 'list the contacts' });
  });
  await eventually(log, ['approved read the invoices', 'approved list the contacts'], { time: 8000 });
  assert.equal(await page.locator('[data-pel-impression="status_collapsed_approval_impression"]').count(), 1, 'the one that deletes stays closed');
});

test('stops by itself when there are too many in one minute', async () => {
  await page.evaluate(() => {
    for (let i = 1; i <= 24; i += 1) window.site.card({ ask: `read page ${i}` });
  });
  await eventually(async () => (await world.saved()).approvals.enabled, false, { time: 25_000 });
  assert.equal((await log()).length, 20);
  await settle();
  assert.equal((await log()).length, 20);
});

test('the approvals of the other tabs count for that limit', async () => {
  const entries = Array.from({ length: 20 }, () => ({ at: Date.now(), title: 'In another tab', outcome: 'approved', reason: 'ok' }));
  await start({}, { 'musePro.activity': { day: '', approved: 20, entries } });
  await card({ ask: 'read the notes' });
  await eventually(async () => (await world.saved()).approvals.enabled, false);
  assert.deepEqual(await log(), []);
});

test('the shield shows that it is on, and turns it off', async () => {
  assert.equal(await page.locator('.mp-bar-guard').isVisible(), true);
  await page.click('.mp-bar-guard');
  await page.getByRole('menuitem', { name: 'Turn off' }).click();
  await eventually(async () => (await world.saved()).approvals.enabled, false);
  await eventually(() => page.locator('.mp-bar-guard').isVisible(), false);
  await card({ ask: 'read the calendar' });
  await settle();
  assert.deepEqual(await log(), []);
});

test('a time limit ends on its own', async () => {
  await start({ until: Date.now() + 3600_000 });
  await eventually(() => page.locator('.mp-bar-guard').isVisible(), true);
  // Shortened only now: on a busy computer the page could take longer to open than the limit.
  await world.worker.evaluate(async () => {
    const { 'musePro.state': state } = await chrome.storage.local.get('musePro.state');
    state.approvals.until = Date.now() + 1500;
    await chrome.storage.local.set({ 'musePro.state': state });
  });
  await eventually(() => page.locator('.mp-bar-guard').isVisible(), false);
  await card({ ask: 'read the calendar' });
  await settle();
  assert.deepEqual(await log(), []);
});
