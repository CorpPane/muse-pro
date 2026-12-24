/*
 * Muse PRO: starts everything on muse.ai and keeps it in step with the page.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { store } = MP;

  const EVERY = 250;
  const failures = new Map();
  let observer = null;
  let last = 0;
  let timer = 0;

  /** Errors are counted for the diagnostics the person can copy. */
  function report(name, error) {
    const entry = failures.get(name) || { count: 0, message: '' };
    failures.set(name, { count: entry.count + 1, message: String(error?.message || error).slice(0, 160) });
    if (entry.count === 0) console.warn(`[Muse PRO] ${name}:`, error);
  }

  /**
   * The page changes without notice. One feature failing must not take the
   * others down, so each runs on its own.
   */
  function attempt(name, job) {
    try {
      job();
    } catch (error) {
      report(name, error);
    }
  }

  function tick() {
    last = Date.now();
    timer = 0;
    if (!store.alive()) return stop();
    if (!store.state().enabled) return;
    attempt('sidebar', MP.sidebar.check);
    attempt('answer', MP.alerts.checkAnswer);
    MP.approver.scan().catch((error) => report('approvals', error));
  }

  /** At most one pass every 250 ms, however busy the page is. */
  function soon() {
    if (timer) return;
    timer = setTimeout(tick, Math.max(0, EVERY - (Date.now() - last)));
  }

  function theme() {
    document.documentElement.setAttribute('data-mp-theme', MP.site.isDark() ? 'dark' : 'light');
  }

  function applyState() {
    const { enabled, view } = store.state();
    const html = document.documentElement;
    html.toggleAttribute('data-mp-on', enabled);
    html.toggleAttribute('data-mp-times', enabled && view.times);
    html.toggleAttribute('data-mp-tint', enabled && view.tint);
    if (!enabled) {
      MP.overlay.closeAll();
      MP.composer.close();
      MP.alerts.reset();
    }
    MP.approver.watchExpiry();
    MP.sidebar.refresh();
    soon();
  }

  /** The extension was updated or removed. Leave the page as it was found. */
  function stop() {
    observer?.disconnect();
    clearTimeout(timer);
    MP.composer.close();
    MP.overlay.closeAll();
    MP.sidebar.release();
    for (const name of ['data-mp-on', 'data-mp-times', 'data-mp-tint', 'data-mp-theme']) document.documentElement.removeAttribute(name);
  }

  function openSettings(tab = '') {
    chrome.runtime.sendMessage({ type: 'muse-pro:settings', tab }).catch(() => {});
  }

  function diagnostics() {
    return {
      version: chrome.runtime.getManifest().version,
      browser: navigator.userAgent.match(/(?:Edg|OPR|Chrome)\/[\d.]+/g)?.at(-1) || '',
      language: MP.dom.language(),
      usage: Boolean(store.quota()),
      ...MP.site.inspect(),
      failures: Object.fromEntries(failures),
    };
  }

  const COMMANDS = {
    status: () => ({
      ready: true,
      inFolders: MP.sidebar.chats().filter((chat) => MP.folders.folderOf(store.state(), chat)).length,
    }),
    'new-folder': () => { MP.folderForms.folderDialog(); },
    export: () => { MP.exporter.save(); },
    'refresh-usage': () => { MP.usage.refresh(); },
    diagnostics,
  };

  async function start() {
    await store.ready();
    if (!store.alive()) return;
    theme();
    MP.composer.start();
    MP.usage.start();
    MP.sidebar.onRender((chats) => MP.alerts.checkUnread(chats));
    store.onChange((names) => {
      if (names.includes('state')) applyState();
      else MP.sidebar.refresh();
    });
    applyState();

    observer = new MutationObserver(soon);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-label', 'data-testid', 'disabled', 'aria-disabled', 'aria-expanded'],
    });
    new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    document.addEventListener('input', (event) => {
      if (event.target instanceof Element && event.target.matches(MP.site.S.search)) MP.sidebar.refresh();
    }, true);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });

    chrome.runtime.onMessage.addListener((message, sender, reply) => {
      const command = sender.id === chrome.runtime.id && COMMANDS[message?.command];
      if (command) reply(command() ?? { ok: true });
    });
  }

  MP.main = Object.freeze({ openSettings, diagnostics, report });
  start();
})(globalThis);
