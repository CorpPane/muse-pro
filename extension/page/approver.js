/*
 * Muse PRO: answers approval cards when the person has asked for it.
 *
 * What may be approved is decided in core/approvals.js. This file makes sure
 * that the card being clicked is the card that was judged:
 *   - the text has to stay the same for a moment before anything happens;
 *   - it is read and judged again, with the settings of that instant,
 *     immediately before the click;
 *   - a limit per minute stops a loop.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { site, store } = MP;
  const { t } = MP.dom;

  const SETTLE = 700;
  const RETRY = 4000;
  const MAX_TRIES = 2;

  /** card element -> { signature, since, tries, clickedAt, told } */
  const known = new WeakMap();
  const opened = new WeakMap();
  let times = [];
  let busy = false;
  let timer = 0;
  let expiry = 0;

  let typedAt = 0;
  document.addEventListener('keydown', () => { typedAt = Date.now(); }, true);
  /** A menu that opened now would swallow what is being typed. */
  const isTyping = () => Date.now() - typedAt < 3000;

  function again(ms) {
    clearTimeout(timer);
    timer = setTimeout(scan, ms);
  }

  /** A card that we failed to read is one more card for the person, and does not stop the others. */
  function judge(facts, now) {
    try {
      return MP.approvals.decide(facts, settings(), now);
    } catch (error) {
      MP.main.report('approvals', error);
      return { approve: false, reason: 'unknown', hit: '', kind: 'unknown' };
    }
  }

  const settings = () => store.state().approvals;
  const isOn = () => store.alive() && store.state().enabled && MP.approvals.isActive(settings(), Date.now());

  /** Reads the card and says whether it has been still for long enough. */
  function look(card, now) {
    const facts = site.readCard(card);
    const signature = MP.approvals.signature(facts);
    let entry = known.get(card);
    if (!entry || entry.signature !== signature) {
      entry = { signature, since: now, tries: 0, clickedAt: 0, told: '' };
      known.set(card, entry);
    }
    return { facts, entry, steady: now - entry.since >= SETTLE };
  }

  function hold(entry, facts, decision) {
    if (entry.told === decision.reason) return;
    entry.told = decision.reason;
    MP.alerts.waiting();
    if (decision.reason === 'off') return;
    store.logActivity({ title: facts.title, outcome: 'held', reason: decision.reason, hit: decision.hit });
    MP.overlay.toast(t(`held_${decision.reason}`, decision.hit));
  }

  async function approve(card, entry) {
    entry.tries += 1;
    entry.clickedAt = Date.now();

    let button = null;
    let always = false;
    if (settings().always && !isTyping() && judge(site.readCard(card), Date.now()).kind === 'read') {
      const goBack = site.keepPlace(card);
      button = await site.alwaysAllowItem(card);
      always = Boolean(button);
      goBack();
    }

    // Everything is checked again here. Opening the menu took time.
    const facts = site.readCard(card);
    const decision = judge(facts, Date.now());
    const same = card.isConnected && MP.approvals.signature(facts) === entry.signature;
    if (!button) button = facts.yes;
    if (!isOn() || !same || !decision.approve || !button || !site.canPress(button)) {
      if (always) site.closeNativeMenu();
      return;
    }

    times = [...times.filter((time) => Date.now() - time < 60_000), Date.now()];
    button.click();
    await store.logActivity({ title: facts.title, outcome: 'approved', reason: 'ok', hit: decision.hit, always });
    if (settings().sound) MP.alerts.play('approved');
    MP.overlay.toast(t('approvedToast', facts.title));
  }

  /** Too many approvals in the last minute, counting every muse.ai tab. */
  function isTooMany(now) {
    const everywhere = store.activity().entries.filter(({ outcome }) => outcome === 'approved').map(({ at }) => at);
    return [times, everywhere].some((list) => MP.approvals.overLimit(list, now));
  }

  async function pauseForSafety() {
    await store.update((draft) => {
      draft.approvals.enabled = false;
      draft.approvals.until = 0;
    });
    MP.overlay.toast(t('pausedForSafety'), { time: 12_000, tone: 'warn' });
    MP.alerts.waiting();
  }

  /** Opens the next collapsed request of the pending list, when allowed to. */
  function openQueued() {
    for (const { button, action, agent } of site.queuedCards()) {
      const last = opened.get(button) || { tries: 0, at: 0 };
      if (last.tries >= MAX_TRIES || Date.now() - last.at < RETRY) continue;
      if (!judge({ action, agent }, Date.now()).approve) continue;
      opened.set(button, { tries: last.tries + 1, at: Date.now() });
      button.click();
      return true;
    }
    return false;
  }

  async function scan() {
    if (busy || !store.alive() || !store.state().enabled) return;
    busy = true;
    try {
      let wait = Infinity;
      for (const card of site.cards()) {
        const now = Date.now();
        const { facts, entry, steady } = look(card, now);
        if (!facts.yes) continue;
        if (!steady) {
          wait = Math.min(wait, SETTLE - (now - entry.since) + 20);
          continue;
        }
        const decision = judge(facts, now);
        if (!decision.approve) {
          hold(entry, facts, decision);
          continue;
        }
        if (entry.clickedAt && now - entry.clickedAt < RETRY) {
          wait = Math.min(wait, RETRY);
          continue;
        }
        if (entry.tries >= MAX_TRIES || !site.canPress(facts.yes)) continue;
        if (isTooMany(now)) {
          await pauseForSafety();
          return;
        }
        await approve(card, entry);
        wait = Math.min(wait, 400);
        break;
      }
      if (wait === Infinity && isOn() && settings().queue && openQueued()) wait = 500;
      if (wait !== Infinity) again(wait);
    } finally {
      busy = false;
    }
  }

  /** When a time limit was chosen, repaint at the moment it ends. */
  function watchExpiry() {
    clearTimeout(expiry);
    const { enabled, until } = settings();
    const left = until - Date.now();
    if (enabled && until && left > 0 && left < 2 ** 31) expiry = setTimeout(() => MP.sidebar.refresh(), left + 50);
  }

  MP.approver = Object.freeze({ scan, watchExpiry });
})(globalThis);
