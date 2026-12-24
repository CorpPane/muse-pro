import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { eventually, open, usageBody } from './harness.mjs';
import { sampleQuota, sampleState } from './sample.mjs';

let world;
let page;

before(async () => {
  world = await open();
  page = world.page;
});
after(() => world.close());

let since = 0;
const start = async (data = { 'musePro.state': sampleState() }) => {
  since = world.requests.length;
  await world.reset(data);
  await page.waitForSelector('#mg-groups-root');
};
const posts = () => world.requests.slice(since).filter((request) => request.method === 'POST').length;

test('reads the usage when the page asks for it, without asking by itself', async () => {
  await start();
  await page.waitForTimeout(500);
  assert.equal(posts(), 0, 'the extension makes no request on its own');
  assert.equal(await world.saved('musePro.quota'), undefined);

  world.usage = 37;
  const answer = await page.evaluate(() => window.site.usage());
  assert.ok(answer.includes('"percentUsed":37'), 'the page still receives its answer');
  await eventually(async () => (await world.saved('musePro.quota'))?.percentUsed, 37);
  const quota = await world.saved('musePro.quota');
  assert.equal(quota.plan, 'Muse Plus');
  assert.equal(quota.unlimited, false);
  assert.ok(quota.resetAt > Date.now());
  assert.match(await page.getAttribute('.mp-bar-more', 'aria-label'), /37%/);
});

test('reads the usage that comes inside the page itself', async () => {
  const push = (text) => `<script>self.__next_f.push(${JSON.stringify([1, text])})</script>`;
  const body = usageBody(48);
  world.inline = [
    '<script>(self.__next_f=self.__next_f||[]).push([0])</script>',
    push(body.slice(0, 90)), push(body.slice(90)),
    '<script>self.__next_f.length = 0</script>',
  ].join('');
  await start();
  world.inline = '';
  await eventually(async () => (await world.saved('musePro.quota'))?.percentUsed, 48);
  assert.equal(posts(), 0);
});

test('"read again" repeats the request the page made, and only that one', async () => {
  await start();
  await page.click('.mp-bar-more');
  assert.match(await page.locator('.mp-usage').textContent(), /Nothing read yet/);
  await page.click('.mp-bar-more');
  await eventually(() => page.locator('.mp-pop').count(), 0, { message: 'pressing the button again closes the menu' });

  world.usage = 40;
  await page.evaluate(() => window.site.usage());
  await eventually(async () => (await world.saved('musePro.quota'))?.percentUsed, 40);
  const before = world.requests.length;
  world.usage = 55;
  await page.click('.mp-bar-more');
  await page.locator('.mp-usage .mp-icon-button').click();
  await eventually(async () => (await world.saved('musePro.quota'))?.percentUsed, 55);
  assert.deepEqual(world.requests.slice(before), [{ method: 'POST', url: 'https://muse.ai/' }]);
});

test('"read again" never repeats a request that was about something else', async () => {
  await start();
  world.usage = 40;
  await page.evaluate(() => window.site.usage());
  await eventually(async () => (await world.saved('musePro.quota'))?.percentUsed, 40);
  const bodies = [];
  world.answer = (request) => {
    bodies.push(request.postData());
    return request.postData().includes('acceptTerms') ? '0:{"accepted":true}\n' : null;
  };
  await page.evaluate(() => fetch('/', {
    method: 'POST', headers: { 'next-action': 'def456' }, body: '[{"includeAgreement":true,"acceptTerms":true}]',
  }).then((response) => response.text()));
  await page.click('.mp-bar-more');
  world.usage = 41;
  await page.locator('.mp-usage .mp-icon-button').click();
  await eventually(async () => (await world.saved('musePro.quota'))?.percentUsed, 41);
  world.answer = null;
  assert.deepEqual(bodies, ['[{"includeAgreement":true,"acceptTerms":true}]', '[{"includeAgreement":false}]']);
});

test('CorpPane Chrome keeps receiving what version 2 offered', async () => {
  await start({ 'musePro.state': sampleState({ share: true }) });
  await page.evaluate(() => {
    window.heard = [];
    window.addEventListener('muse-groups:quota-data', (event) => window.heard.push(event.detail?.percentUsed));
  });
  world.usage = 12;
  await page.evaluate(() => window.site.usage());
  await eventually(() => page.evaluate(() => window.heard), [12]);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('muse-groups:request-cached-quota')));
  await eventually(() => page.evaluate(() => window.heard), [12, 12]);

  const facts = await page.evaluate(() => {
    const row = document.querySelector('[data-testid="hatch-thread-row"]:has(span[title="Weekly report"])');
    return { bridge: window.__museGroupsBridgeLoaded, bar: Boolean(document.getElementById('mg-groups-root')), ...row.dataset };
  });
  assert.equal(facts.bridge, true);
  assert.equal(facts.bar, true);
  assert.equal(facts.corppaneFolder, 'Work');
  assert.equal(facts.corppaneFolderId, 'work');
  assert.equal(facts.museThreadId, '00000000-0000-4000-8000-000000000004');
});

test('folder names are not written on the page unless allowed', async () => {
  await start();
  await page.waitForSelector('.mp-folder');
  assert.equal(await page.locator('[data-corppane-folder], [data-corppane-folder-id]').count(), 0);
});

test('saves the open chat as Markdown', async () => {
  await start();
  await page.click('.mp-bar-more');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Save this chat' }).click(),
  ]);
  assert.match(file.suggestedFilename(), /^Launch plan for the spring collection \d{4}-\d\d-\d\d\.md$/);
  const text = await readFile(await file.path(), 'utf8');
  assert.match(text, /^# Launch plan for the spring collection\n/);
  assert.match(text, /\n## You\n\nCompare the two launch dates[^#]+\n## Nova\n/);
  assert.match(text, /The \*\*second week of March\*\* is safer\. See \[the calendar\]\(https:\/\/example\.com\/calendar\)\./);
  assert.match(text, /- Suppliers confirm by (?:\*|_)Feb 20(?:\*|_)\n {2,4}- One is still pending\n- No holiday in the period/);
  assert.match(text, /```js\nconst start = "2027-03-08";\n```/);
  assert.match(text, /\| Date \| Risk \|\n\| --- \| --- \|\n\| Mar 1 \| High \|/);
});

test('saves the main chat too, with the messages the page emptied', async () => {
  await start();
  await page.click('[data-testid="hatch-thread-row"]:has(span[title="Main chat"])');
  await page.evaluate(() => window.site.set({
    messages: [
      { id: 'a', role: 'user', text: 'First line\nSecond *line*', far: true },
      { id: 'b', role: 'assistant', html: '<p>x</p>', source: '# Plan\n\nDo **this**:\n\n```sh\n# a comment\nls\n```', far: true },
      { id: 'c', role: 'user', text: 'One\nTwo\n\nThree' },
    ],
  }));
  await page.click('.mp-bar-more');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Save this chat' }).click()]);
  assert.match(file.suggestedFilename(), /^Main chat /);
  const text = await readFile(await file.path(), 'utf8');
  assert.equal(text.slice(text.indexOf('## You')), [
    '## You', '', 'First line\nSecond \\*line\\*', '',
    '## Nova', '', '### Plan', '', 'Do **this**:', '', '```sh', '# a comment', 'ls', '```', '',
    '## You', '', 'One\nTwo\n\nThree', '',
  ].join('\n'));
});

test('the diagnostics carry counts, never titles or messages', async () => {
  await start({ 'musePro.state': sampleState(), 'musePro.quota': sampleQuota() });
  await page.waitForSelector('.mp-folder');
  const facts = await world.worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'https://muse.ai/*' });
    return chrome.tabs.sendMessage(tab.id, { command: 'diagnostics' });
  });
  const { rows, rowsWithId, rowsWithTitle, rowsWithMenu, header, composer, messages, messagesWithAuthor, channels, failures } = facts;
  assert.deepEqual(
    { rows, rowsWithId, rowsWithTitle, rowsWithMenu, header, composer, messages, messagesWithAuthor, channels, failures },
    { rows: 10, rowsWithId: 10, rowsWithTitle: 10, rowsWithMenu: 10, header: true, composer: 'textarea', messages: 2, messagesWithAuthor: 2, channels: 1, failures: {} },
  );
  assert.ok(!/Launch|Acme|Lisbon|supplier/i.test(JSON.stringify(facts)));
});

test('in all of the above, nothing left for any other address', () => {
  assert.ok(world.requests.length > 20);
  assert.deepEqual(world.requests.filter((request) => new URL(request.url).origin !== 'https://muse.ai'), []);
});
