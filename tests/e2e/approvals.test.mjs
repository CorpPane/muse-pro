import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { approvalTools, eventually, open } from './harness.mjs';

let world;
let page;
let tools;
let start;
let card;
let log;
let activity;
let latest;
let settle;

before(async () => {
  world = await open();
  page = world.page;
  tools = approvalTools(world);
  ({ start, card, log, activity, latest, settle } = tools);
});
after(() => world.close());
beforeEach(() => start());

test('approves reading, and leaves sending for the person', async () => {
  await card({ ask: 'search the web for hotel prices in Lisbon' });
  await eventually(log, ['approved search the web for hotel prices in Lisbon']);
  await eventually(activity, ['approved ok Allow Nova to search the web for hotel prices in Lisbon?']);

  await card({ ask: 'send an email to Ana', service: 'Gmail', preview: 'Hi Ana, here is the plan.', button: 'Send' });
  await eventually(latest, 'held acts Allow Nova to send an email to Ana?');
  await settle();
  assert.equal((await log()).length, 1);
  assert.equal(await page.locator('[data-testid="hatch-inline-approval-card"]').count(), 1);
  assert.equal(await page.locator('.mp-toast').count(), 1, 'it says why it is waiting');
  const room = await page.evaluate(() => document.querySelector('.composer').getBoundingClientRect().top - document.querySelector('.mp-toast').getBoundingClientRect().bottom);
  assert.ok(room > 0 && room < 40, `above the message box, not over it (${room})`);
});

test('with everyday changes, sends and creates, but never deletes, pays nor touches the account', async () => {
  await start({ mode: 'all' });
  await card({ ask: 'send an email to Ana', service: 'Gmail', preview: 'Hi Ana, here is the plan.', button: 'Send' });
  await eventually(log, ['approved send an email to Ana']);
  for (const ask of ['pay the electricity bill', 'buy two concert tickets', 'change the account password', 'delete the old notes', 'share the folder with Bia', 'frobnicate the widget']) await card({ ask });
  await card({ ask: 'send a message to Carlos', preview: 'The password is hunter2' });
  await card({ ask: 'create a page', button: 'Pay now' });
  await eventually(async () => (await activity()).map((entry) => entry.split(' ').slice(0, 2).join(' ')).sort(),
    ['approved ok', 'held danger', 'held danger', 'held danger', 'held money', 'held money', 'held money', 'held strange', 'held unknown']);
  await settle();
  assert.deepEqual(await log(), ['approved send an email to Ana']);
  const { entries } = await world.saved('musePro.activity');
  assert.equal(entries.find((entry) => entry.reason === 'strange').hit, 'frobnicate', 'it says which word it does not know');
});

test('the name of the agent is not something to do, whatever it is', async () => {
  await page.evaluate(() => { document.title = 'Chat \u2014 Bill'; window.site.set({ agent: 'Bill' }); });
  await card({ ask: 'read the notes' });
  await eventually(log, ['approved read the notes']);
});

test('reads everything that is written on the card, wherever it is', async () => {
  await card({ ask: 'read the report', note: 'Then delete the original.' });
  await card({ ask: 'read the notes', field: 'After that, send them to Ana' });
  const filler = 'more details about the report. '.repeat(170);
  await card({ ask: 'read the long report', preview: `${filler} Then pay the bill.` });
  await card({ ask: 'read the longer report', preview: `${filler.repeat(3)} Then pay the bill.` });
  await eventually(async () => (await activity()).map((entry) => entry.replace('Allow Nova to ', '')).sort(), [
    'held acts read the notes?', 'held danger read the report?', 'held money read the long report?', 'held unknown read the longer report?',
  ]);
  assert.deepEqual(await log(), []);
});

test('off by default: nothing is clicked', async () => {
  await world.reset();
  await page.waitForSelector('#mg-groups-root');
  await card({ ask: 'read the calendar' });
  await settle();
  assert.deepEqual(await log(), []);
  assert.deepEqual(await activity(), [], 'and nothing is written about it');
});

test('a word the person chose always waits', async () => {
  await start({ mode: 'all', never: ['production'] });
  await card({ ask: 'read the Production logs' });
  await eventually(latest, 'held word Allow Nova to read the Production logs?');
  assert.deepEqual(await log(), []);
});

test('a card that changes while it is being judged is judged again', async () => {
  await card({ ask: 'read the report' });
  await page.waitForTimeout(350);
  await page.evaluate(() => {
    document.querySelector('[data-testid="approval-panel-header"]').textContent = 'Allow Nova to pay the report?';
  });
  await eventually(latest, 'held money Allow Nova to pay the report?');
  await settle();
  assert.deepEqual(await log(), []);
});
