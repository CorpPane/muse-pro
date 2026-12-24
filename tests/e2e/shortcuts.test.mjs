import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { eventually, open } from './harness.mjs';
import { sampleState } from './sample.mjs';

let world;
let page;
const FIELD = { textarea: 'form textarea', rich: 'form [contenteditable]', lexical: 'form [data-lexical-editor]' };
const textOf = (kind) => page.evaluate((selector) => {
  if (window.site.lexicalText) return window.site.lexicalText();
  const box = document.querySelector(selector);
  return (box.value ?? box.innerText).replace(/\u00a0/g, ' ');
}, FIELD[kind]);
const log = () => page.evaluate(() => window.site.state.log);
const list = () => page.locator('.mp-snippets .mp-snippet-name').allTextContents();

before(async () => {
  world = await open();
  page = world.page;
});
after(() => world.close());

for (const kind of ['textarea', 'rich', 'lexical']) {
  const start = async () => {
    await world.reset({ 'musePro.state': sampleState() }, `?composer=${kind}`);
    await page.waitForSelector('.mp-folder');
    await page.click(FIELD[kind]);
  };

  test(`${kind}: /name opens the list, narrows it and inserts without sending`, async () => {
    await start();
    await page.keyboard.type('Hello ');
    await page.keyboard.type('/');
    await eventually(list, ['/summary', '/reply', '/today']);
    await page.keyboard.type('sum');
    await eventually(list, ['/summary']);
    await page.keyboard.press('Enter');
    await eventually(() => textOf(kind), 'Hello Summarize this in 5 bullet points, most important first.');
    await page.waitForTimeout(250);
    assert.equal(await textOf(kind), 'Hello Summarize this in 5 bullet points, most important first.', 'inserted once');
    assert.deepEqual(await log(), [], 'Enter chose the shortcut and did not send the message');
    assert.equal(await page.locator('.mp-snippets').count(), 0);
    await page.keyboard.type(' Thanks');
    await eventually(() => textOf(kind), 'Hello Summarize this in 5 bullet points, most important first. Thanks');
  });

  test(`${kind}: asks for the blanks`, async () => {
    await start();
    await page.keyboard.type('/reply');
    await page.keyboard.press('Tab');
    await page.fill('.mp-dialog input[name="name"]', 'Ana');
    await page.fill('.mp-dialog input[name="subject"]', 'the invoice');
    await page.keyboard.press('Enter');
    await eventually(() => textOf(kind), 'Write a short, friendly reply to Ana about the invoice.');
  });

  test(`${kind}: giving up the blanks leaves the text as it was`, async () => {
    await start();
    await page.keyboard.type('Note /reply');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.mp-dialog');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.mp-dialog', { state: 'detached' });
    assert.equal(await textOf(kind), 'Note /reply');
    await page.keyboard.type('!');
    assert.equal(await textOf(kind), 'Note /reply!', 'the caret is still there');
  });

  test(`${kind}: a key combination inserts, fills the date and places the caret`, async () => {
    await start();
    await page.keyboard.press('Alt+Shift+KeyT');
    const now = new Date();
    const text = `Today is ${now.toLocaleDateString('en-US', { weekday: 'long' })}, ${now.toLocaleDateString('en-US')}. Plan my day around: `;
    await eventually(async () => (await textOf(kind)).trim(), text.trim());
    await page.waitForTimeout(200);
    await page.keyboard.type('gym');
    await eventually(() => textOf(kind), `${text}gym`);
  });

  test(`${kind}: keeps the line breaks`, async () => {
    const lines = { id: 's9', trigger: 'lines', text: 'One\nTwo\n\nFour', hotkey: '' };
    const state = sampleState();
    await world.reset({ 'musePro.state': { ...state, snippets: [...state.snippets, lines] } }, `?composer=${kind}`);
    await page.waitForSelector('.mp-folder');
    await page.click(FIELD[kind]);
    await page.keyboard.type('/lines');
    await page.keyboard.press('Enter');
    await eventually(async () => (await textOf(kind)).split('\n').filter(Boolean), ['One', 'Two', 'Four']);
  });

  test(`${kind}: Escape and clicking work like in any list`, async () => {
    await start();
    await page.keyboard.type('/');
    await eventually(async () => (await list()).length, 3);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.mp-snippets').count(), 0);
    assert.equal(await textOf(kind), '/');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('/');
    await page.getByRole('option', { name: '/summary' }).click();
    await eventually(() => textOf(kind), 'Summarize this in 5 bullet points, most important first.');
  });
}

test('a script on the page cannot read the saved prompts', async () => {
  await world.reset({ 'musePro.state': sampleState() });
  await page.waitForSelector('.mp-folder');
  await page.click(FIELD.textarea);
  const typeByScript = (text) => page.evaluate((value) => {
    const box = document.querySelector('form textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, value);
    box.dispatchEvent(new InputEvent('input', { bubbles: true }));
    box.dispatchEvent(new KeyboardEvent('keyup', { key: '/', bubbles: true }));
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'T', code: 'KeyT', altKey: true, shiftKey: true, bubbles: true }));
  }, text);
  await typeByScript('/');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.mp-snippets').count(), 0);
  assert.equal(await textOf('textarea'), '/');

  await page.keyboard.type('sum');
  await eventually(list, ['/summary']);
  await page.evaluate(() => document.querySelector('.mp-snippets .mp-menu-item').click());
  await page.waitForTimeout(200);
  assert.equal(await textOf('textarea'), '/sum');
});

test('a combination saved by version 2 still works', async () => {
  const state = sampleState();
  state.snippets[0].hotkey = 'Alt+Shift+!';
  await world.reset({ 'musePro.state': state });
  await page.waitForSelector('.mp-folder');
  await page.keyboard.press('Alt+Shift+!');
  await eventually(() => textOf('textarea'), state.snippets[0].text);
});

test('a slash in the middle of a word is just a slash', async () => {
  await world.reset({ 'musePro.state': sampleState() });
  await page.waitForSelector('.mp-folder');
  await page.click(FIELD.textarea);
  await page.keyboard.type('and/or https://example.com/sum');
  assert.equal(await page.locator('.mp-snippets').count(), 0);
  await page.keyboard.press('Enter');
  assert.deepEqual(await log(), ['sent and/or https://example.com/sum'], 'and Enter still sends');
});

test('typing in our own dialogs does not reach the page', async () => {
  await world.reset({ 'musePro.state': sampleState() });
  await page.waitForSelector('.mp-folder');
  await page.evaluate(() => {
    window.leaked = [];
    for (const type of ['keydown', 'keypress', 'input']) document.addEventListener(type, (event) => window.leaked.push(event.type));
  });
  await page.click('.mp-bar-add');
  await page.keyboard.type('/sum');
  assert.equal(await page.locator('.mp-snippets').count(), 0);
  assert.deepEqual(await page.evaluate(() => window.leaked), []);
});
