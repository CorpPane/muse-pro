import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { eventually, open, sidebar } from './harness.mjs';
import { chatKey, sampleState } from './sample.mjs';

let world;
let page;

before(async () => {
  world = await open();
  page = world.page;
});
after(() => world.close());

/** What version 2 left in storage. */
const V2 = {
  museGroupsState_v1: {
    enabled: true,
    groups: [
      { id: 'g1', name: 'Work', color: '#3b82f6', collapsed: false, threadOrder: [chatKey(4), chatKey(1)] },
      { id: 'g2', name: 'Study', color: '#22c55e', collapsed: true, threadOrder: [] },
    ],
    assignments: { [chatKey(1)]: 'g1', [chatKey(4)]: 'g1', 'title:physics exam notes': 'g2', 'title:gone': 'missing' },
    showAllTimestamps: true,
    tintedGroups: false,
    channelsAtBottom: true,
    ungroupedCollapsed: false,
    soundEnabled: true,
    soundMode: 'all',
    customColors: ['#123456'],
    snippets: [{ id: 'a', trigger: '/hello', text: 'Hello there', hotkey: 'Alt+1' }],
    corppaneBridgeEnabled: true,
    autoApprove: { enabled: true, mode: 'everything', preferAlwaysAllow: true, soundEnabled: false },
  },
  museGroupsQuota_v1: { percentUsed: 21, unlimited: false, resetAt: Date.now() + 86_400_000, plan: 'Muse Plus', capturedAt: Date.now() },
  museGroupsApprovals_v1: { recent: [{ at: Date.now(), title: 'Read the calendar' }] },
  museGroupsAuth_v1: { email: 'someone@example.com', token: 'secret' },
};

test('keeps everything a person had in version 2', async () => {
  await world.reset(V2);
  await page.waitForSelector('.mp-folder');
  await eventually(async () => (await sidebar(page)).slice(0, 5),
    ['[Work 2]', 'Weekly report', 'Launch plan for the spring collection', '[Study 1]', '[- 7]']);
  const state = await world.saved();
  assert.deepEqual(state.folders.map(({ name, color, collapsed, sort }) => [name, color, collapsed, sort]),
    [['Work', '#3b82f6', false, 'manual'], ['Study', '#22c55e', true, 'recent']]);
  assert.deepEqual(state.view, { times: true, tint: false, channelsLast: true, unfiledCollapsed: false });
  assert.equal(state.sound.scope, 'always');
  assert.deepEqual(state.colors, ['#123456']);
  assert.deepEqual(state.snippets.map(({ trigger, text, hotkey }) => [trigger, text, hotkey]), [['hello', 'Hello there', 'Alt+1']]);
  assert.equal(state.share, true);
  assert.equal(state.approvals.enabled, true);
  assert.equal(state.approvals.mode, 'all');
  assert.equal(state.approvals.always, false, '"Always allow" has to be chosen again');
  assert.equal(state.chats[chatKey(6)], 'g2', 'a chat known only by its title is now known by its id');
  assert.equal((await world.saved('musePro.quota')).percentUsed, 21);
  assert.equal((await world.saved('musePro.activity')).approved, 1);
});

test('deletes the account data that version 2 kept, and leaves the rest as a safety copy', async () => {
  const keys = await world.worker.evaluate(() => chrome.storage.local.get(null).then((all) => Object.keys(all).filter((key) => key.startsWith('museGroups')).sort()));
  assert.deepEqual(keys, ['museGroupsApprovals_v1', 'museGroupsQuota_v1', 'museGroupsState_v1']);
});

test('does not convert twice', async () => {
  await world.worker.evaluate((state) => chrome.storage.local.set({ 'musePro.state': state }), sampleState());
  await page.reload();
  await page.waitForSelector('.mp-folder[data-mp-folder="clients"]');
  assert.equal((await world.saved()).folders.length, 3);
});

test('broken data does not break the page', async () => {
  await world.reset({ 'musePro.state': { folders: [{ id: '__proto__', name: 5 }, null, { id: 'ok', name: '<img src=x onerror=alert(1)>', color: 'javascript:1' }], chats: [], snippets: 'x', view: 7 } });
  await page.waitForSelector('.mp-folder');
  assert.equal(await page.locator('.mp-folder').count(), 1);
  assert.equal(await page.locator('.mp-folder-name').textContent(), '<img src=x onerror=alert(1)>');
  assert.deepEqual(world.errors, []);
});

test('few chats, or none, still show the folders', async () => {
  await world.reset({ 'musePro.state': sampleState() });
  await page.waitForSelector('.mp-folder');
  await page.evaluate(() => window.site.set((state) => ({ chats: state.chats.slice(0, 1) })));
  await eventually(() => sidebar(page), ['[Work 1]', 'Launch plan for the spring collection', '[Clients 0]', '[Study 0]', '[- 0]']);
  await page.evaluate(() => window.site.set({ chats: [] }));
  await eventually(() => sidebar(page), ['[Work 0]', '[Clients 0]', '[Study 0]', '[- 0]']);
  await page.evaluate(() => window.site.add('Weekly report'));
  await page.evaluate(() => window.site.add('Invoice 77'));
  await eventually(() => sidebar(page), ['[Work 1]', 'Invoice 77', '[Clients 0]', '[Study 0]', '[- 1]', 'Weekly report']);
  assert.deepEqual(world.errors, []);
});

test('when the page rebuilds the sidebar, the folders come back', async () => {
  await world.reset({ 'musePro.state': sampleState() });
  await page.waitForSelector('.mp-folder');
  await page.evaluate(() => {
    const nav = document.querySelector('nav');
    const copy = nav.cloneNode(false);
    nav.replaceWith(copy);
    copy.append(...nav.childNodes);
    document.querySelector('.mp-bar').remove();
    document.querySelectorAll('.mp-folder').forEach((node) => node.remove());
  });
  await page.waitForSelector('.mp-folder');
  await eventually(async () => (await sidebar(page))[0], '[Work 3]');
  assert.equal(await page.locator('#mg-groups-root').count(), 1);
});

test('a slow connection is not taken for a page that is ready', async () => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/slow.png', async (route) => {
    await held;
    await route.abort();
  });
  world.inline = '<img src="/slow.png" alt="">';
  await page.goto('https://muse.ai/?server=1', { waitUntil: 'commit' });
  await page.waitForSelector('[data-testid="hatch-thread-row"]');
  await page.waitForTimeout(9000);
  world.inline = '';
  assert.equal(await page.locator('[data-mp]').count(), 0, 'still the HTML from the server');
  await page.evaluate(() => window.site.takeOver());
  await page.waitForSelector('.mp-folder');
  release();
  // Any earlier, the request would go on to the real site, and its error to the next test.
  await eventually(() => world.errors.some((text) => text.includes('ERR_FAILED')), true);
  await page.unroute('**/slow.png');
});

test('waits for the page to come alive before touching it', async () => {
  await world.reset({ 'musePro.state': sampleState() }, '?server=1');
  await page.waitForTimeout(1200);
  assert.equal(await page.locator('[data-mp]').count(), 0, 'the HTML from the server is left alone');
  await page.evaluate(() => window.site.takeOver());
  await page.waitForSelector('.mp-folder');
  await eventually(async () => (await sidebar(page))[0], '[Work 3]');
  await page.evaluate(() => window.site.add('Invoice 99'));
  await eventually(async () => (await sidebar(page)).slice(0, 2), ['[Work 4]', 'Invoice 99']);
  assert.deepEqual(world.errors, [], 'React found the page as it expected');
});
