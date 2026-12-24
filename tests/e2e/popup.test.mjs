import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, afterEach, before, test } from 'node:test';
import { eventually, open } from './harness.mjs';
import { chatKey, sampleQuota, sampleState } from './sample.mjs';

let world;
let page;
let popup;

before(async () => {
  world = await open();
  page = world.page;
});
after(() => world.close());
afterEach(async () => { if (popup && !popup.isClosed()) await popup.close(); });

const start = async (hash = '', data = { 'musePro.state': sampleState(), 'musePro.quota': sampleQuota() }) => {
  await world.reset(data);
  await page.waitForSelector('#mg-groups-root');
  popup = await world.popup(hash);
};
const html = (name) => page.evaluate((attribute) => document.documentElement.hasAttribute(attribute), name);

test('says that it is free and open source, and links to the code', async () => {
  await start();
  assert.equal(await popup.locator('.brand span').textContent(), 'Free and open source');
  await popup.click('#tab-about');
  assert.equal(await popup.locator('.free h2').textContent(), '100% free and open source');
  assert.equal(await popup.getAttribute('#source', 'href'), 'https://github.com/CorpPane/muse-pro');
  assert.match(await popup.locator('.legal').textContent(), /not affiliated with, sponsored or endorsed by Meta/);
  assert.deepEqual(world.errors, []);
});

test('tabs work with the mouse and with the arrows', async () => {
  await start();
  await popup.click('#tab-approvals');
  assert.equal(await popup.getAttribute('#tab-approvals', 'aria-selected'), 'true');
  await popup.keyboard.press('ArrowRight');
  assert.equal(await popup.evaluate(() => document.activeElement.id), 'tab-shortcuts');
  await popup.keyboard.press('ArrowLeft');
  await popup.keyboard.press('ArrowLeft');
  assert.equal(await popup.evaluate(() => document.activeElement.id), 'tab-home');
});

test('the switch at the top turns everything off and on', async () => {
  await start();
  await page.waitForSelector('.mp-folder');
  await popup.click('#power');
  await page.waitForSelector('.mp-folder', { state: 'detached' });
  assert.equal(await page.locator('#mg-groups-root').count(), 0);
  await popup.click('#power');
  await page.waitForSelector('.mp-folder');
});

test('home shows the usage, the numbers and starts a folder on the page', async () => {
  await start();
  assert.match(await popup.locator('.mp-usage-value').textContent(), /62% used/);
  assert.equal(await popup.locator('.mp-chart').count(), 1);
  await popup.locator('.mp-chart-box').focus();
  await popup.keyboard.press('End');
  assert.match(await popup.locator('.mp-chart-tip').textContent(), /62%/);
  await popup.getByRole('button', { name: 'New folder' }).click();
  await page.waitForSelector('.mp-dialog');
  await eventually(async () => popup.isClosed(), true, { message: 'the popup gets out of the way' });
});

test('says what to do when muse.ai is not open', async () => {
  await start();
  await page.goto('about:blank');
  await popup.reload();
  await popup.locator('#open-muse').waitFor();
});

test('auto-approve: turns on, changes mode, sets a limit and words', async () => {
  await start('#approvals');
  await popup.click('#approvals-on');
  await eventually(async () => (await world.saved()).approvals.enabled, true);
  await popup.locator('#mode-all').check();
  await eventually(async () => (await world.saved()).approvals.mode, 'all');
  await popup.locator('#length').selectOption('hour');
  await eventually(async () => (await world.saved()).approvals.until > Date.now() + 3_500_000, true);
  await popup.fill('#never', 'boss, production, boss');
  await popup.keyboard.press('Tab');
  await eventually(async () => (await world.saved()).approvals.never, ['boss', 'production']);
  await popup.click('#approvals-on');
  await eventually(async () => {
    const { enabled, until, mode } = (await world.saved()).approvals;
    return { enabled, until, mode };
  }, { enabled: false, until: 0, mode: 'all' });
});

test('the words to never approve are saved as they are typed', async () => {
  await start('#approvals');
  await popup.click('#never');
  await popup.keyboard.type('boss, prod');
  await popup.close();
  await eventually(async () => (await world.saved()).approvals.never, ['boss', 'prod']);
});

test('shortcuts: creates, refuses repeats, edits and deletes', async () => {
  await start('#shortcuts');
  await popup.click('#shortcut-save');
  assert.equal(await popup.locator('.problem').textContent(), 'Give it a name.');
  await popup.fill('#shortcut-name', '/Summary');
  await popup.fill('#shortcut-text', 'Hello');
  await popup.click('#shortcut-save');
  assert.match(await popup.locator('.problem').textContent(), /\/summary/);

  await popup.fill('#shortcut-name', 'Weekly Report');
  await popup.click('#shortcut-keys');
  await popup.keyboard.press('k');
  assert.equal(await popup.inputValue('#shortcut-keys'), '', 'a plain letter would fire while typing');
  await popup.keyboard.press('Alt+Shift+KeyT');
  assert.equal(await popup.inputValue('#shortcut-keys'), 'Alt+Shift+T');
  await popup.click('#shortcut-save');
  assert.match(await popup.locator('.problem').textContent(), /\/today/, 'the keys are taken');
  await popup.click('#shortcut-keys');
  await popup.keyboard.press('Alt+KeyW');
  await popup.click('#shortcut-save');
  await eventually(async () => {
    const { trigger, text, hotkey } = (await world.saved()).snippets.at(-1);
    return [trigger, text, hotkey];
  }, ['weekly-report', 'Hello', 'Alt+W']);

  await popup.getByRole('button', { name: 'Edit /weekly-report' }).click();
  await popup.fill('#shortcut-text', 'Hello again');
  await popup.click('#shortcut-save');
  await eventually(async () => (await world.saved()).snippets.map((item) => item.text).at(-1), 'Hello again');
  assert.equal((await world.saved()).snippets.length, 4);
  await popup.getByRole('button', { name: 'Delete /weekly-report' }).click();
  await eventually(async () => (await world.saved()).snippets.length, 3);
});

test('a shortcut being written survives the popup closing', async () => {
  await start('#shortcuts');
  await popup.fill('#shortcut-text', 'Half of a thought');
  await popup.close();
  popup = await world.popup('#shortcuts');
  await eventually(() => popup.inputValue('#shortcut-text'), 'Half of a thought');
});

test('settings change the page at once', async () => {
  await start('#settings');
  assert.deepEqual([await html('data-mp-times'), await html('data-mp-tint')], [true, true]);
  await popup.click('#view-times');
  await popup.click('#view-tint');
  await popup.click('#view-channelsLast');
  await eventually(async () => [await html('data-mp-times'), await html('data-mp-tint')], [false, false]);
  await eventually(() => page.evaluate(() => {
    const [channels, chats] = document.querySelectorAll('nav section');
    return channels.getBoundingClientRect().top < chats.getBoundingClientRect().top;
  }), true);
});

test('exports a backup and brings it back in another browser', async () => {
  await start('#settings');
  const [file] = await Promise.all([popup.waitForEvent('download'), popup.click('#backup-export')]);
  assert.match(file.suggestedFilename(), /^muse-pro \d{4}-\d\d-\d\d\.json$/);
  const path = await file.path();
  const backup = JSON.parse(await readFile(path, 'utf8'));
  assert.deepEqual(backup.groups.map((group) => group.name), ['Work', 'Clients', 'Study']);
  assert.ok(!('approvals' in backup) && !('approvals' in backup.settings));

  await popup.close();
  await world.reset({ 'musePro.state': sampleState({ folders: [], chats: {}, snippets: [] }) });
  popup = await world.popup('?view=page#settings');
  assert.equal(await popup.evaluate(() => document.documentElement.hasAttribute('data-page')), true);
  const choose = async (content) => {
    const [chooser] = await Promise.all([popup.waitForEvent('filechooser'), popup.click('#backup-import')]);
    await chooser.setFiles(content);
  };
  await choose({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello": 1}') });
  await eventually(() => popup.locator('#said').textContent(), 'This file is not a Muse PRO backup.');

  const forged = { ...backup, approvals: { enabled: true, mode: 'all' }, autoApprove: { enabled: true, mode: 'everything' } };
  await choose({ name: 'y.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(forged)) });
  await popup.click('#backup-apply');
  await eventually(async () => (await world.saved()).folders.length, 3);
  const state = await world.saved();
  assert.equal(state.chats[chatKey(1)], 'work');
  assert.equal(state.snippets.length, 3);
  assert.equal(state.approvals.enabled, false, 'a file cannot turn auto-approve on');

  await popup.click('#backup-undo');
  await eventually(async () => (await world.saved()).folders.length, 0);

  await choose({ name: 'z.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await popup.click('#backup-apply');
  await popup.locator('#backup-undo').waitFor();
  await world.worker.evaluate(async () => {
    const { 'musePro.state': saved } = await chrome.storage.local.get('musePro.state');
    saved.folders.push({ id: 'new', name: 'Made after the import' });
    await chrome.storage.local.set({ 'musePro.state': saved });
  });
  await eventually(() => popup.locator('#backup-undo').count(), 0, { message: 'too late to go back without losing the new folder' });
});

test('the settings page opens from the browser menu too', async () => {
  await start();
  const [opened] = await Promise.all([
    world.context.waitForEvent('page'),
    world.worker.evaluate(() => chrome.runtime.openOptionsPage()),
  ]);
  await opened.waitForSelector('#panel > *');
  assert.equal(await opened.evaluate(() => document.documentElement.hasAttribute('data-page')), true);
  await opened.close();
});

test('after an update from version 2, it tells what changed, once', async () => {
  await start('', { museGroupsState_v1: { enabled: true, groups: [{ id: 'a', name: 'Work', color: '#3b82f6' }], assignments: {} } });
  await popup.locator('.news').waitFor();
  await popup.click('#got-it');
  await eventually(() => popup.locator('.news').count(), 0);
  await popup.reload();
  await popup.waitForSelector('#panel > *');
  assert.equal(await popup.locator('.news').count(), 0);
});

test('plays a sound and shows the unread count on the icon', async () => {
  await start();
  await eventually(() => world.worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'https://muse.ai/*' });
    return chrome.action.getBadgeText({ tabId: tab.id });
  }), '2');
  const sounds = () => world.worker.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length);
  const answer = async () => {
    await page.evaluate(() => window.site.set({ answering: true }));
    await page.waitForTimeout(500);
    await page.evaluate(() => window.site.set({ answering: false }));
  };
  await answer();
  await page.waitForTimeout(600);
  assert.equal(await sounds(), 0, 'the person is looking at the page, so it stays quiet');

  await popup.click('#tab-settings');
  await popup.locator('#sound-scope').selectOption('always');
  await eventually(async () => (await world.saved()).sound.scope, 'always');
  await answer();
  await eventually(sounds, 1);
  assert.deepEqual(world.errors, []);
});
