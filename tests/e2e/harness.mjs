// Opens a real Chromium with the extension loaded and the stand-in site at https://muse.ai/.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { chromium } from 'playwright';
import { sampleState } from './sample.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
export const EXTENSION = `${root}extension`;

const FILES = {
  '/test/react.js': [`${root}node_modules/react/umd/react.development.js`, 'text/javascript'],
  '/test/react-dom.js': [`${root}node_modules/react-dom/umd/react-dom.development.js`, 'text/javascript'],
  '/test/react-dom-server.js': [`${root}node_modules/react-dom/umd/react-dom-server-legacy.browser.development.js`, 'text/javascript'],
  '/test/site.js': [`${root}tests/site/site.js`, 'text/javascript'],
  '/test/site.css': [`${root}tests/site/site.css`, 'text/css'],
};

// Lexical is the editor Meta makes, and it treats inserted text in its own way.
// Its modules are served as they are, with an import map instead of a bundler.
const MODULES = '/test/modules/';

function moduleEntries(name) {
  const { exports } = JSON.parse(readFileSync(`${root}node_modules/${name}/package.json`, 'utf8'));
  return Object.entries(exports).flatMap(([path, target]) => {
    const file = target.production || target.browser || target.import || target.default;
    return typeof file === 'string' ? [[`${name}${path.slice(1)}`, `${MODULES}${name}${file.slice(1)}`]] : [];
  });
}

const importMap = JSON.stringify({
  imports: Object.fromEntries([
    'lexical', '@preact/signals-core', ...readdirSync(`${root}node_modules/@lexical`).map((name) => `@lexical/${name}`),
  ].flatMap(moduleEntries)),
});

const DAY = 24 * 3600;

/** What the server action answers: one JSON value per numbered line. */
export function usageBody(percentUsed, { resetsInDays = 3, plan = 'Muse Plus' } = {}) {
  const subscription = {
    tier: { name: plan },
    usage: { percentUsed, resetsAt: Math.round(Date.now() / 1000 + resetsInDays * DAY), state: 'ACTIVE' },
    topupBalance: 0,
    statusSubtitle: 'Resets weekly',
  };
  return `0:{"a":"$@1","f":"","b":"build"}\n1:${JSON.stringify({ subscription })}\n`;
}

/**
 * @param options.lang     browser language, which decides the texts
 * @param options.usage    percentage answered by the site
 * @param options.path     query of the stand-in site, such as "?composer=rich"
 * @param options.storage  data already saved before the site opens
 */
export async function open({ lang = 'en-US', usage = 62, path = '', storage = null, viewport = { width: 1280, height: 800 }, scale = 1, env = {} } = {}) {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport,
    deviceScaleFactor: scale,
    locale: lang,
    acceptDownloads: true,
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, `--lang=${lang}`],
    env: { ...process.env, LANGUAGE: lang.replace('-', '_'), ...env },
  });
  // Generous, because it only matters when something fails or the computer is busy.
  context.setDefaultTimeout(60_000);
  const requests = [];
  /** `answer` receives a request and may answer it in place of the usage. */
  const world = { context, requests, usage, answer: null, inline: '', errors: [] };

  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.protocol === 'chrome-extension:') return route.continue();
    requests.push({ method: request.method(), url: request.url() });
    if (url.origin !== 'https://muse.ai') return route.abort();
    if (request.method() === 'POST') {
      return route.fulfill({ contentType: 'text/x-component', body: world.answer?.(request) || usageBody(world.usage) });
    }
    if (url.pathname.startsWith(MODULES)) {
      return route.fulfill({ contentType: 'text/javascript', body: readFileSync(`${root}node_modules/${url.pathname.slice(MODULES.length)}`, 'utf8') });
    }
    const [file, contentType] = FILES[url.pathname] || [`${root}tests/site/index.html`, 'text/html'];
    if (!existsSync(file)) return route.abort();
    return route.fulfill({ contentType, body: readFileSync(file, 'utf8').replace('/* import map */', importMap).replace('<!-- inline -->', () => world.inline) });
  });

  world.worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  world.extensionId = new URL(world.worker.url()).host;
  if (storage) await world.worker.evaluate((data) => chrome.storage.local.set(data), storage);

  world.page = context.pages()[0] || await context.newPage();
  world.page.on('pageerror', (error) => world.errors.push(String(error)));
  world.page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) world.errors.push(message.text());
  });
  await world.page.goto(`https://muse.ai/${path}`);
  await world.page.waitForSelector('[data-testid="hatch-thread-row"]');

  world.saved = (key = 'musePro.state') => world.worker.evaluate((name) => chrome.storage.local.get(name).then((all) => all[name]), key);
  world.popup = async (hash = '') => {
    const popup = await context.newPage();
    popup.on('pageerror', (error) => world.errors.push(`popup: ${error}`));
    await popup.goto(`chrome-extension://${world.extensionId}/popup/popup.html${hash}`);
    await popup.waitForSelector('#panel > *');
    return popup;
  };
  world.stored = (key) => world.worker.evaluate((name) => chrome.storage.local.get(name).then((all) => all), key);

  /** Starts the page over with other data, which is faster than another browser. */
  world.reset = async (data = {}, query = path) => {
    world.errors.length = 0;
    await world.worker.evaluate(async (next) => {
      await chrome.storage.local.clear();
      await chrome.storage.local.set(next);
    }, data);
    await world.page.goto(`https://muse.ai/${query}`);
    await world.page.waitForSelector('[data-testid="hatch-thread-row"]');
  };
  world.close = () => context.close();
  return world;
}

/** Repeats a reading until it is what we expect, or fails showing the difference. */
export async function eventually(read, expected, { time = 12_000, message = '' } = {}) {
  const end = Date.now() + time;
  let last;
  for (;;) {
    last = await read();
    if (isDeepStrictEqual(last, expected)) return;
    if (Date.now() > end) break;
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  assert.deepEqual(last, expected, message || undefined);
}

/** What the tests about approval cards have in common. */
export function approvalTools(world) {
  const { page } = world;
  /** What the extension wrote about each request, the last one first. */
  const activity = async () => (await world.saved('musePro.activity'))?.entries.map((entry) => `${entry.outcome} ${entry.reason} ${entry.title}`) || [];
  return {
    activity,
    latest: async () => (await activity())[0],
    async start(patch = {}, storage = {}) {
      const approvals = { enabled: true, mode: 'read', always: false, queue: false, sound: false, until: 0, never: [], ...patch };
      await world.reset({ 'musePro.state': sampleState({ approvals }), ...storage });
      await page.waitForSelector('#mg-groups-root');
    },
    /** { ask } is shown as "Allow Nova to ask?". See Card, in tests/site/site.js. */
    card: (value) => page.evaluate((next) => window.site.card(next), value),
    log: () => page.evaluate(() => window.site.state.log),
    /** Long enough for a card to be judged, clicked and judged again. */
    settle: () => page.waitForTimeout(1500),
  };
}

export const row = (title) => `[data-testid="hatch-thread-row"]:has(span[title="${title}"])`;
export const folder = (id) => `.mp-folder[data-mp-folder="${id}"]`;

/** Drags with the real mouse, so the browser fires its own drag events. */
export async function drag(page, from, to, { at = 0.5, hold = 0, drop = true } = {}) {
  const start = await page.locator(from).boundingBox();
  const end = await page.locator(to).boundingBox();
  const x = end.x + Math.min(60, end.width / 2);
  const y = end.y + end.height * at;
  await page.mouse.move(start.x + 50, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + 56, start.y + start.height / 2 + 6, { steps: 3 });
  await page.mouse.move(x, y, { steps: 8 });
  if (hold) await page.waitForTimeout(hold);
  await page.mouse.move(x + 1, y);
  if (drop) await page.mouse.up();
}

/** The sidebar as a person sees it, from top to bottom. */
export function sidebar(page) {
  return page.evaluate(() => {
    const list = document.querySelector('[data-mp-list]');
    if (!list) return null;
    const seen = [];
    for (const node of list.querySelectorAll('.mp-folder, .mp-loose, .mp-empty, .date, [data-testid="hatch-thread-row"]')) {
      if (!node.getClientRects().length) continue;
      const top = node.getBoundingClientRect().top;
      let text = node.querySelector('span[title]')?.textContent ?? node.querySelector('input')?.value ?? node.textContent;
      if (node.matches('.mp-folder')) text = `[${node.querySelector('.mp-folder-name').textContent} ${node.querySelector('.mp-count').textContent}]`;
      if (node.matches('.mp-loose')) text = `[- ${node.querySelector('.mp-count').textContent}]`;
      if (node.matches('.date')) text = `(${node.textContent})`;
      seen.push({ top, text });
    }
    return seen.sort((a, b) => a.top - b.top).map((entry) => entry.text);
  });
}
