/*
 * Muse PRO: receives the usage the page bridge overheard and stores it.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));

  let latest = null;

  /** Same event and shape version 2 used. The CorpPane Chrome extension listens to it. */
  const share = () => latest && emit('muse-groups:quota-data', latest);

  function start() {
    window.addEventListener('muse-pro:usage-body', (event) => {
      const reading = MP.quota.parse(event.detail, Date.now());
      if (!reading) return;
      latest = reading;
      share();
      MP.store.saveQuota(reading);
    });
    window.addEventListener('muse-groups:request-cached-quota', share);
    // The bridge starts earlier than us and may already have something.
    emit('muse-pro:usage-again');
  }

  /** Repeats the page's own request for the usage. Needs the page to have made it once. */
  const refresh = () => emit('muse-pro:usage-refresh');

  MP.usage = Object.freeze({ start, refresh });
})(globalThis);
