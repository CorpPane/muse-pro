import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { drag, eventually, folder, open, row, sidebar } from './harness.mjs';
import { chatKey, sampleState } from './sample.mjs';

let world;
let page;
const shows = (expected, message) => eventually(() => sidebar(page), expected, { message });
const site = (job, ...args) => page.evaluate(job, ...args);

before(async () => {
  world = await open();
  page = world.page;
});
after(() => world.close());
beforeEach(async () => {
  await world.reset({ 'musePro.state': sampleState() });
  await page.waitForSelector('.mp-folder');
});

const START = [
  '[Work 3]', 'Launch plan for the spring collection', 'Invoice template for Acme', 'Weekly report',
  '[Clients 1]', 'Contract review with Acme',
  '[Study 2]',
  '[- 4]', 'Trip to Lisbon', 'Homepage copy', 'Bug in the checkout page', 'Birthday gift ideas',
];

test('chats show up in their folders, by choice or by rule', async () => {
  await shows(START);
  assert.deepEqual(world.errors, []);
});

test('creates a folder, with a color and rules, and refuses an empty name', async () => {
  await world.reset();
  await page.waitForSelector('#mg-groups-root');
  assert.equal(await page.locator('.mp-loose').count(), 0, 'without folders there is no "No folder" title');

  await page.click('.mp-bar-add');
  await page.click('.mp-dialog button[type="submit"]');
  assert.equal(await page.locator('.mp-dialog').count(), 1, 'an empty name keeps the dialog open');

  await page.fill('.mp-dialog input[name="name"]', 'Travel');
  await page.locator('.mp-dialog input[type="radio"][value="#22c55e"]').check({ force: true });
  await page.fill('.mp-dialog input[name="rules"]', 'trip, gift');
  await page.keyboard.press('Enter');
  await shows([
    '[Travel 2]', 'Trip to Lisbon', 'Birthday gift ideas',
    '[- 8]', 'Launch plan for the spring collection', 'Invoice template for Acme', 'Weekly report', 'Contract review with Acme',
    'Physics exam notes', 'Homepage copy', 'Bug in the checkout page', 'Study group schedule',
  ]);
  const { folders } = await world.saved();
  assert.deepEqual([folders[0].name, folders[0].color, folders[0].rules], ['Travel', '#22c55e', ['trip', 'gift']]);
});

test('moves a chat with the button on its row, and takes it back', async () => {
  await page.hover(row('Trip to Lisbon'));
  await page.click(`${row('Trip to Lisbon')} .mp-move`);
  await page.getByRole('menuitemradio', { name: 'Clients' }).click();
  await eventually(async () => (await sidebar(page)).slice(4, 7), ['[Clients 2]', 'Trip to Lisbon', 'Contract review with Acme']);
  assert.equal((await world.saved()).chats[chatKey(3)], 'clients');
  assert.deepEqual(await site(() => window.site.state.log), [], 'the click did not open the chat');

  await page.click('.mp-toast button');
  await shows(START);
  assert.equal((await world.saved()).chats[chatKey(3)], undefined);
});

test('"Undo" goes away when something else changes, so it cannot take that back too', async () => {
  const move = async (title, name) => {
    await page.hover(row(title));
    await page.click(`${row(title)} .mp-move`);
    await page.getByRole('menuitemradio', { name }).click();
  };
  await move('Trip to Lisbon', 'Clients');
  await page.locator('.mp-toast button').waitFor();
  await page.click(`${folder('study')} .mp-folder-toggle`);
  await eventually(async () => (await world.saved()).folders[2].collapsed, false);
  assert.equal(await page.locator('.mp-toast button').count(), 1, 'opening a folder is not a change');

  await world.worker.evaluate(async () => {
    const { 'musePro.state': state } = await chrome.storage.local.get('musePro.state');
    state.folders.push({ id: 'other', name: 'Made in another tab' });
    await chrome.storage.local.set({ 'musePro.state': state });
  });
  await eventually(() => page.locator('.mp-toast button').count(), 0);
  assert.equal((await world.saved()).folders.length, 4);
});

test('taking a chat out of a folder it fell into by rule is remembered', async () => {
  await page.hover(row('Contract review with Acme'));
  await page.click(`${row('Contract review with Acme')} .mp-move`);
  await page.getByRole('menuitemradio', { name: 'No folder' }).click();
  await eventually(async () => (await sidebar(page)).slice(4, 8), ['[Clients 0]', '[Study 2]', '[- 5]', 'Trip to Lisbon']);
  assert.equal((await world.saved()).chats[chatKey(5)], '-');
});

test('drags a chat onto a folder title', async () => {
  await drag(page, row('Homepage copy'), folder('clients'));
  await eventually(async () => (await sidebar(page)).slice(4, 7), ['[Clients 2]', 'Contract review with Acme', 'Homepage copy']);
  const { folders, chats } = await world.saved();
  assert.equal(chats[chatKey(7)], 'clients');
  assert.equal(folders[1].sort, 'recent', 'dropping on the title does not fix the order');
});

test('drags a chat to a place inside a folder, which fixes the order', async () => {
  await drag(page, row('Homepage copy'), row('Weekly report'), { at: 0.2 });
  await eventually(async () => (await sidebar(page)).slice(0, 5),
    ['[Work 4]', 'Launch plan for the spring collection', 'Invoice template for Acme', 'Homepage copy', 'Weekly report']);
  assert.equal((await world.saved()).folders[0].sort, 'manual');

  // The page reorders its own list when a message arrives. The fixed order stays.
  await site(() => window.site.toTop('Weekly report'));
  await page.waitForTimeout(400);
  assert.deepEqual((await sidebar(page)).slice(0, 5),
    ['[Work 4]', 'Launch plan for the spring collection', 'Invoice template for Acme', 'Homepage copy', 'Weekly report']);
});

test('drags a chat out of its folder', async () => {
  await drag(page, row('Weekly report'), row('Bug in the checkout page'));
  await eventually(async () => (await sidebar(page))[0], '[Work 2]');
  assert.equal((await world.saved()).chats[chatKey(4)], undefined);
});

test('drags folders to change their order', async () => {
  await drag(page, folder('study'), folder('work'), { at: 0.2 });
  await eventually(async () => (await sidebar(page)).filter((text) => text.startsWith('[')), ['[Study 2]', '[Work 3]', '[Clients 1]', '[- 4]']);
  assert.deepEqual((await world.saved()).folders.map((item) => item.id), ['study', 'work', 'clients']);
});

test('waiting over a closed folder opens it', async () => {
  await drag(page, row('Homepage copy'), folder('study'), { hold: 900, drop: false });
  await eventually(async () => (await sidebar(page)).includes('Physics exam notes'), true);
  await page.mouse.up();
  await eventually(async () => (await world.saved()).chats[chatKey(7)], 'study');
});

test('edits, sorts, moves and deletes from the folder menu', async () => {
  const pick = async (id, name) => {
    await page.hover(folder(id));
    await page.click(`${folder(id)} .mp-folder-more`);
    await page.getByRole('menuitem', { name }).click();
  };
  await pick('work', 'Edit folder');
  assert.equal(await page.inputValue('.mp-dialog input[name="name"]'), 'Work');
  await page.fill('.mp-dialog input[name="name"]', 'Office');
  await page.click('.mp-dialog button[type="submit"]');
  await eventually(async () => (await sidebar(page))[0], '[Office 3]');

  await pick('work', 'Move down');
  await eventually(async () => (await world.saved()).folders.map((item) => item.id), ['clients', 'work', 'study']);

  await pick('work', 'Delete folder');
  await page.click('.mp-dialog button[type="submit"]');
  await eventually(async () => (await world.saved()).folders.map((item) => item.id), ['clients', 'study']);
  assert.ok((await sidebar(page)).includes('Weekly report'), 'its chats are still there');
  await page.click('.mp-toast button');
  await eventually(async () => (await world.saved()).folders.map((item) => item.id), ['clients', 'work', 'study']);
  assert.equal((await world.saved()).chats[chatKey(4)], 'work');
});

test('chooses many chats at once', async () => {
  await page.click(folder('study'), { button: 'right' });
  await page.getByRole('menuitem', { name: 'Choose chats' }).click();
  await page.fill('.mp-dialog input[type="search"]', 'trip');
  assert.equal(await page.locator('.mp-check:visible').count(), 1);
  await page.locator('.mp-check:visible').click();
  await page.fill('.mp-dialog input[type="search"]', 'physics');
  await page.locator('.mp-check:visible').click();
  await page.click('.mp-dialog button[type="submit"]');
  await eventually(async () => {
    const { chats } = await world.saved();
    return [chats[chatKey(3)], chats[chatKey(6)], chats[chatKey(10)]];
  }, ['study', undefined, 'study']);
});
