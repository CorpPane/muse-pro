import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { eventually, folder, open, row, sidebar } from './harness.mjs';
import { sampleState } from './sample.mjs';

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

test('opens and closes folders, and all of them at once', async () => {
  await page.click(`${folder('work')} .mp-folder-toggle`);
  await eventually(async () => (await sidebar(page)).slice(0, 2), ['[Work 3]', '[Clients 1]']);
  await page.click('.mp-loose');
  await shows(['[Work 3]', '[Clients 1]', 'Contract review with Acme', '[Study 2]', '[- 4]']);
  assert.equal(await page.getAttribute('.mp-loose', 'aria-expanded'), 'false');

  await page.click('.mp-bar-more');
  await page.getByRole('menuitem', { name: 'Close all folders' }).click();
  await eventually(async () => (await sidebar(page)).filter((text) => !text.startsWith('[')).length, 4);
  await page.click('.mp-bar-more');
  await page.getByRole('menuitem', { name: 'Open all folders' }).click();
  await eventually(async () => (await sidebar(page)).filter((text) => !text.startsWith('[')).length, 10);
});

test('our buttons stay in sight while the site hides its own', async () => {
  const bar = page.locator('.mp-bar-add');
  const native = page.locator('[data-testid="hatch-chat-compose"]');
  await page.mouse.move(900, 500);
  assert.equal(await native.isVisible(), false);
  assert.equal(await bar.isVisible(), true);
  await site(() => window.site.set({ tools: true }));
  await eventually(() => page.evaluate(() => document.querySelector('.mp-bar').parentElement.tagName), 'SPAN', { message: 'now inside the hidden part' });
  assert.equal(await native.isVisible(), false);
  assert.equal(await bar.isVisible(), true);
  await page.hover('.mp-bar-add');
  assert.equal(await native.isVisible(), true);
});

test('the native menu and renaming keep working inside a folder', async () => {
  const chat = row('Weekly report');
  await page.hover(chat);
  await page.click(`${chat} [data-slot="dropdown-menu-trigger"]`);
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  const box = page.locator('input.rename');
  await box.waitFor();
  assert.deepEqual((await sidebar(page)).slice(0, 4),
    ['[Work 3]', 'Launch plan for the spring collection', 'Invoice template for Acme', 'Weekly report'], 'the row being renamed stays in place');
  await box.fill('Weekly numbers');
  await box.press('Enter');
  await eventually(async () => (await sidebar(page)).slice(0, 4),
    ['[Work 3]', 'Launch plan for the spring collection', 'Invoice template for Acme', 'Weekly numbers']);

  await page.hover(row('Weekly numbers'));
  await page.click(`${row('Weekly numbers')} [data-slot="dropdown-menu-trigger"]`);
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await eventually(async () => (await sidebar(page)).slice(0, 4),
    ['[Work 2]', 'Launch plan for the spring collection', 'Invoice template for Acme', '[Clients 1]']);
  assert.deepEqual(world.errors, [], 'React did not complain about the rows');
});

test('a chat in a folder by rule stays there while it is renamed', async () => {
  const chat = row('Contract review with Acme');
  await page.hover(chat);
  await page.click(`${chat} [data-slot="dropdown-menu-trigger"]`);
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  const box = page.locator('input.rename');
  await box.waitFor();
  await box.fill('Agreement');
  await page.waitForTimeout(300);
  assert.deepEqual((await sidebar(page)).slice(4, 6), ['[Clients 1]', 'Agreement'], 'the new title only counts once it is saved');
  assert.equal(await site(() => document.querySelector('[data-testid="hatch-thread-row"]:has(input)').draggable), false, 'text can be selected with the mouse');
  await box.press('Escape');
  await shows(START);
  assert.equal(await page.getAttribute(chat, 'draggable'), 'true');
});

test('the main chat, which is not in the list, is left alone', async () => {
  const main = page.locator(row('Main chat'));
  assert.equal(await main.locator('.mp-move').count(), 0);
  assert.equal(await main.getAttribute('draggable'), 'false');
  await main.click();
  assert.deepEqual(await site(() => window.site.state.log), ['open Main chat']);
});

test('opening a chat inside a folder is the page\'s own click', async () => {
  await page.click(row('Contract review with Acme'));
  assert.deepEqual(await site(() => window.site.state.log), ['open Contract review with Acme']);
  await eventually(() => page.locator(`${folder('clients')} .mp-badge`).textContent(), '', { message: 'reading it clears the unread count' });
});

test('new chats and new messages find their place while the page changes', async () => {
  await site(() => window.site.add('Invoice 2027 draft', { unread: true }));
  await eventually(async () => (await sidebar(page)).slice(0, 2), ['[Work 4]', 'Invoice 2027 draft']);
  await site(() => window.site.toTop('Weekly report'));
  await eventually(async () => (await sidebar(page)).slice(0, 3), ['[Work 4]', 'Weekly report', 'Invoice 2027 draft']);
  assert.deepEqual(world.errors, []);
});

test('shows only unread chats, and says so when there are none', async () => {
  await page.click('.mp-bar-unread');
  await shows(['[Work 3]', 'Invoice template for Acme', '[Clients 1]', 'Contract review with Acme']);
  assert.equal(await page.getAttribute('.mp-bar-unread', 'aria-pressed'), 'true');
  await site(() => { window.site.patch('Invoice template for Acme', { unread: false }); window.site.patch('Contract review with Acme', { unread: false }); });
  await page.locator('.mp-empty').waitFor();
  await page.click('.mp-empty button');
  await shows(START);
});

test('the search of the page opens the folders that have results', async () => {
  await page.fill('nav input[type="search"]', 'exam');
  await shows(['[Study 1]', 'Physics exam notes']);
  await page.fill('nav input[type="search"]', '');
  await shows(START);
});

test('works when the page groups the list by date', async () => {
  await world.reset({ 'musePro.state': sampleState() }, '?grouped=1');
  await eventually(async () => (await sidebar(page)).slice(0, 7),
    ['[Work 3]', 'Launch plan for the spring collection', 'Invoice template for Acme', 'Weekly report', '[Clients 1]', 'Contract review with Acme', '[Study 2]']);
  assert.deepEqual((await sidebar(page)).slice(7),
    ['[- 4]', '(Today)', 'Trip to Lisbon', '(Before)', 'Homepage copy', 'Bug in the checkout page', 'Birthday gift ideas']);
  await page.hover(row('Trip to Lisbon'));
  await page.click(`${row('Trip to Lisbon')} .mp-move`);
  await page.getByRole('menuitemradio', { name: 'Work' }).click();
  await eventually(async () => (await sidebar(page)).includes('(Today)'), false, { message: 'a date with no chats left is not shown' });
  assert.deepEqual(world.errors, []);
});

test('works with the keyboard alone', async () => {
  await page.focus(`${folder('work')} .mp-folder-toggle`);
  await page.keyboard.press('Enter');
  await eventually(async () => (await sidebar(page)).slice(0, 2), ['[Work 3]', '[Clients 1]']);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert.equal(await site(() => document.activeElement.textContent), 'Edit folder\u2026');
  await page.keyboard.press('ArrowDown');
  assert.equal(await site(() => document.activeElement.textContent), 'Choose chats\u2026');
  await page.keyboard.press('Escape');
  await eventually(() => page.locator('.mp-pop').count(), 0);
  assert.equal(await site(() => document.activeElement.className), 'mp-icon-button mp-folder-more', 'focus goes back to the button');
});

test('turning it off gives the page back as it was', async () => {
  const clean = () => site(() => {
    const nav = document.querySelector('nav').cloneNode(true);
    for (const node of nav.querySelectorAll('*')) node.removeAttribute('data-muse-thread-id');
    return nav.innerHTML.replace(/ style=""/g, '');
  });
  await world.reset({ 'musePro.state': sampleState({ enabled: false }) });
  await page.waitForTimeout(400);
  const untouched = await clean();
  assert.ok(!untouched.includes('data-mp'));

  await world.worker.evaluate((state) => chrome.storage.local.set({ 'musePro.state': state }), sampleState({ share: true }));
  await page.waitForSelector('.mp-folder');
  await world.worker.evaluate((state) => chrome.storage.local.set({ 'musePro.state': state }), sampleState({ enabled: false }));
  await page.waitForSelector('.mp-folder', { state: 'detached' });
  await eventually(clean, untouched);
});
