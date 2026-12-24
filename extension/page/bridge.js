/*
 * Muse PRO: the only file that runs inside the page's own JavaScript world.
 *
 * It exists because two things cannot be seen from a normal content script:
 *   1. the id of each chat, which is only in React's memory;
 *   2. the weekly usage, which only passes through the page's own requests.
 *
 * It has no access to extension storage. It writes the id on the row as
 * data-muse-thread-id and announces the usage with a DOM event. The other side
 * treats both as untrusted text.
 *
 * Event and attribute names are shared with the CorpPane Chrome extension.
 */
(() => {
  'use strict';

  if (window.__museGroupsBridgeLoaded) return;
  window.__museGroupsBridgeLoaded = true;

  const ROW = '[data-testid="hatch-thread-row"]';
  const COMPOSE = '[data-testid="hatch-chat-compose"]';
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const ID_PROPS = ['threadId', 'chatId', 'conversationId', 'id'];
  const MAX_CLIMB = 28;
  const MAX_BODY = 400_000;

  // ---------------------------------------------------------------- chat ids

  function idOfFiber(fiber) {
    if (UUID.test(fiber.key ?? '')) return fiber.key;
    const props = fiber.memoizedProps;
    if (!props || typeof props !== 'object') return '';
    const named = ID_PROPS.map((name) => props[name]).find((value) => typeof value === 'string' && UUID.test(value));
    if (named) return named;
    const nested = props.thread?.id;
    return typeof nested === 'string' && UUID.test(nested) ? nested : '';
  }

  const fiberKey = (element) => Object.keys(element).find((name) => name.startsWith('__reactFiber'));

  function idOfRow(row) {
    const key = fiberKey(row);
    let fiber = key ? row[key] : null;
    for (let step = 0; fiber && step < MAX_CLIMB; step += 1) {
      const id = idOfFiber(fiber);
      if (id) return id;
      fiber = fiber.return;
    }
    return '';
  }

  /** React may reuse a row for another chat, so ids are read again every time. */
  function stamp() {
    const ids = new Map();
    for (const row of document.querySelectorAll(ROW)) ids.set(row, idOfRow(row));
    const seen = new Map();
    for (const id of ids.values()) if (id) seen.set(id, (seen.get(id) || 0) + 1);
    for (const [row, id] of ids) {
      // A chat may be listed twice, but an id repeated on many rows belongs to
      // something above the list, not to a chat.
      const own = id && (seen.get(id) === 1 || (seen.get(id) === 2 && ids.size > 2));
      if (own && row.dataset.museThreadId !== id) row.dataset.museThreadId = id;
      else if (!own && id && row.dataset.museThreadId) delete row.dataset.museThreadId;
    }
  }

  /** The server sends the page ready to be seen, and React takes it over a moment later. */
  function isTakenOver() {
    const elements = Array.from(document.querySelectorAll(`${ROW}, ${COMPOSE}`));
    return elements.length > 0 && elements.every(fiberKey);
  }

  window.addEventListener('muse-groups:stamp-ids', () => {
    stamp();
    if (isTakenOver()) window.dispatchEvent(new CustomEvent('muse-pro:page-ready'));
  });

  // ------------------------------------------------------------ weekly usage

  let lastBody = '';
  let request = null;

  /** @returns whether the text was about the usage. */
  function announce(text) {
    if (typeof text !== 'string' || text.length > MAX_BODY || !text.includes('"usage"')) return false;
    if (!/"percentUsed"|"quotaStatus"|"subscription"/.test(text)) return false;
    lastBody = text;
    window.dispatchEvent(new CustomEvent('muse-pro:usage-body', { detail: text }));
    return true;
  }

  window.addEventListener('muse-pro:usage-again', () => {
    if (lastBody) window.dispatchEvent(new CustomEvent('muse-pro:usage-body', { detail: lastBody }));
  });

  /** Reads a copy of the response, up to a limit, without holding the page's own. */
  async function readSome(response) {
    const reader = response.body?.getReader();
    if (!reader) return '';
    const decoder = new TextDecoder();
    let text = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      text += decoder.decode(value, { stream: true });
      if (text.length > MAX_BODY) {
        reader.cancel().catch(() => {});
        return '';
      }
    }
  }

  function headersOf(input, init) {
    try {
      return new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    } catch {
      return new Headers();
    }
  }

  function isOurs(input) {
    try {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      return url.origin === location.origin;
    } catch {
      return false;
    }
  }

  const nativeFetch = window.fetch;

  /**
   * The page asks for the usage with a Next.js server action.
   * @returns what is needed to repeat it, or null when this is another request.
   */
  function usageRequest(headers, init) {
    const body = typeof init?.body === 'string' ? init.body : '';
    if (!headers.has('next-action') || !/includeAgreement/i.test(body)) return null;
    const copy = {};
    for (const name of ['next-action', 'next-router-state-tree', 'x-deployment-id', 'accept', 'content-type']) {
      const value = headers.get(name);
      if (value) copy[name] = value;
    }
    return { headers: copy, body };
  }

  /**
   * Remembers the request once its answer turned out to be the usage, so the
   * person can press "refresh" and repeat exactly the same one, and no other.
   */
  function watch(input, init, pending) {
    if (!isOurs(input)) return;
    const headers = headersOf(input, init);
    const isAction = headers.has('next-action');
    const candidate = usageRequest(headers, init);
    pending.then(async (response) => {
      const type = response.headers.get('content-type') || '';
      const wanted = isAction ? type.includes('text/x-component') : /\/(?:usage|subscription|billing|quota)\b/i.test(response.url);
      if (!response.ok || !wanted) return;
      if (announce(await readSome(response.clone())) && candidate) request = candidate;
    }).catch(() => {});
  }

  if (typeof nativeFetch === 'function') {
    window.fetch = new Proxy(nativeFetch, {
      apply(target, self, args) {
        const pending = Reflect.apply(target, self, args);
        try {
          watch(args[0], args[1], pending);
        } catch {
          // The page's request goes on no matter what happens here.
        }
        return pending;
      },
    });
  }

  let refreshing = false;
  window.addEventListener('muse-pro:usage-refresh', async () => {
    if (!request || refreshing) return;
    refreshing = true;
    try {
      const response = await nativeFetch.call(window, '/', {
        method: 'POST',
        credentials: 'same-origin',
        headers: request.headers,
        body: request.body,
      });
      if (response.ok) announce(await readSome(response));
    } catch {
      // Offline or signed out. The last reading stays on screen.
    } finally {
      refreshing = false;
    }
  });

  /** What one inline script of the page adds to Next.js's queue. */
  function queuedBy(script) {
    const call = /^self\.__next_f\.push\((\[1,[\s\S]*\])\);?$/.exec(script.textContent.trim());
    try {
      return call ? String(JSON.parse(call[1])[1]) : '';
    } catch {
      return '';
    }
  }

  /**
   * The first page load may already carry the usage inside the HTML. Next.js
   * empties the queue as it starts, but the scripts that filled it stay there.
   */
  function readInitial() {
    const text = Array.from(document.scripts, queuedBy).join('');
    for (const line of text.split('\n')) announce(line);
  }

  function start() {
    stamp();
    readInitial();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
