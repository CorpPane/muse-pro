/*
 * Muse PRO: weekly usage.
 *
 * Muse already sends the usage to its own page. The page bridge reads it from
 * there and this module turns it into something we can show. Nothing here
 * talks to a server.
 *
 * Field names (percentUsed, resetAt...) are part of the contract with the
 * CorpPane Chrome extension, which listens to the same event.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { clamp, isObject, line } = MP.base;

  const HOUR = 3_600_000;
  const WEEK = 7 * 24 * HOUR;
  const MAX_POINTS = 240;
  const MAX_TEXT = 600_000;

  const finite = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

  /** Seconds, milliseconds or an ISO date, always returned in milliseconds. */
  function toTime(value) {
    if (typeof value === 'string' && value.trim() !== '') {
      const asNumber = Number(value);
      return Number.isFinite(asNumber) ? toTime(asNumber) : Date.parse(value) || null;
    }
    const n = finite(value);
    if (!n || n <= 0) return null;
    return Math.round(n > 1e12 ? n : n * 1000);
  }

  /** The `subscription` object of the page, or null when it is something else. */
  function fromSubscription(sub, now) {
    if (!isObject(sub) || !isObject(sub.usage)) return null;
    const { usage } = sub;
    const unlimited = /^(?:unlimited|unmetered)$/i.test(String(usage.state || usage.quotaStatus || ''));
    const percent = finite(usage.percentUsed);
    if (percent === null && !unlimited) return null;
    const tier = isObject(sub.tier) ? line(sub.tier.name, 60) : '';
    const label = line(sub.usageRowLabel, 60).replace(/\s+plan$/i, '');
    return normalize({
      percentUsed: unlimited ? 0 : percent,
      unlimited,
      resetAt: toTime(usage.resetsAt),
      plan: tier || label || (sub.subscriptionType === 'FREE' ? 'Muse Free' : ''),
      topupBalance: finite(sub.topupBalance),
      statusSubtitle: sub.statusSubtitle,
      capturedAt: now,
    });
  }

  /** Accepts only what we expect. The page could send anything through the event. */
  function normalize(raw) {
    if (!isObject(raw)) return null;
    const percent = finite(raw.percentUsed);
    if (percent === null && !raw.unlimited) return null;
    return {
      percentUsed: Math.round(clamp(percent ?? 0, 0, 100) * 10) / 10,
      unlimited: Boolean(raw.unlimited),
      resetAt: toTime(raw.resetAt),
      plan: line(raw.plan, 60),
      topupBalance: finite(raw.topupBalance),
      statusSubtitle: line(raw.statusSubtitle, 120),
      capturedAt: toTime(raw.capturedAt) || 0,
    };
  }

  function search(value, now, depth = 0) {
    if (depth > 12 || value === null || typeof value !== 'object') return null;
    if (!Array.isArray(value)) {
      const found = fromSubscription(isObject(value.subscription) ? value.subscription : value, now);
      if (found) return found;
    }
    for (const child of Object.values(value)) {
      const found = search(child, now, depth + 1);
      if (found) return found;
    }
    return null;
  }

  /** Reads a response body: plain JSON or the numbered lines Next.js streams. */
  function parse(text, now) {
    if (typeof text !== 'string' || text.length > MAX_TEXT || !text.includes('"usage"')) return null;
    for (const row of [text, ...text.split('\n')]) {
      if (!row.includes('"usage"')) continue;
      const start = row.search(/[[{]/);
      if (start < 0 || (start > 0 && !/^\s*[0-9a-f]+:[A-Z]?$/i.test(row.slice(0, start)))) continue;
      try {
        const found = search(JSON.parse(row.slice(start)), now);
        if (found) return found;
      } catch {
        // Not a complete JSON value on this line.
      }
    }
    return null;
  }

  /** Adds a reading to what is stored, keeping a short history for the chart. */
  function record(stored, reading, now) {
    const previous = isObject(stored) ? stored : {};
    const history = (Array.isArray(previous.history) ? previous.history : [])
      .filter((point) => isObject(point) && finite(point.t) && finite(point.pct) !== null && now - point.t < 2 * WEEK)
      .map(({ t, pct }) => ({ t, pct }));
    const last = history[history.length - 1];
    if (!last || last.pct !== reading.percentUsed || now - last.t >= HOUR) {
      history.push({ t: now, pct: reading.percentUsed });
    }
    return {
      ...reading,
      resetAt: reading.resetAt || (previous.resetAt > now ? previous.resetAt : null),
      plan: reading.plan || line(previous.plan, 60),
      capturedAt: now,
      history: history.slice(-MAX_POINTS),
    };
  }

  /** Points of the current week only, so the line starts at the last reset. */
  function currentWeek(stored) {
    const history = Array.isArray(stored?.history) ? stored.history : [];
    if (stored?.resetAt) return history.filter((point) => point.t >= stored.resetAt - WEEK);
    let start = 0;
    for (let i = 1; i < history.length; i += 1) {
      if (history[i].pct < history[i - 1].pct - 1) start = i;
    }
    return history.slice(start);
  }

  /**
   * Compares usage with the time already gone in the week.
   *
   * state: 'none'      nothing to say yet (no data, no reset date, too early)
   *        'unlimited'
   *        'reset'     the reading is older than the reset
   *        'full'      nothing left
   *        'ok'        lasts until the reset at the current pace
   *        'short'     runs out before the reset; runsOutAt says when
   */
  function outlook(stored, now) {
    if (!stored) return { state: 'none' };
    if (stored.unlimited) return { state: 'unlimited' };
    const { percentUsed, resetAt } = stored;
    if (resetAt && now >= resetAt) return { state: 'reset' };
    if (percentUsed >= 100) return { state: 'full' };
    if (!resetAt || resetAt - now > WEEK) return { state: 'none' };
    const start = resetAt - WEEK;
    const elapsed = now - start;
    const expected = (elapsed / WEEK) * 100;
    if (elapsed < 6 * HOUR || percentUsed < 3) return { state: 'none', expected };
    const projected = percentUsed / (elapsed / WEEK);
    if (projected <= 100) return { state: 'ok', expected, projected };
    return { state: 'short', expected, projected, runsOutAt: Math.round(start + (elapsed * 100) / percentUsed) };
  }

  /** How loud the meter should be. */
  function level(stored) {
    if (!stored || stored.unlimited) return 'calm';
    if (stored.percentUsed >= 90) return 'critical';
    return stored.percentUsed >= 75 ? 'warning' : 'calm';
  }

  MP.quota = Object.freeze({ WEEK, parse, normalize, record, currentWeek, outlook, level, toTime });
})(globalThis);
