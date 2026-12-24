/*
 * Muse PRO: shared namespace and small helpers.
 *
 * Every file in this extension is a classic script that attaches itself to
 * globalThis.MusePro. There is no bundler and no build step, so the code you
 * read in the repository is exactly the code the browser runs.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});

  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  /** Characters that draw nothing. They could hide a word from a comparison. */
  const INVISIBLE = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;
  /** The ones to drop from text that will be shown. Emoji such as a family need their joiners. */
  const UNSEEN = /[\u00AD\u061C\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;

  const visible = (text) => String(text ?? '').replace(INVISIBLE, '');

  /** No accents, no invisible characters, single spaces. */
  function bare(text) {
    return visible(text)
      .normalize('NFKD')
      .replace(/\p{M}+/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** The same, in lowercase. Two texts that look the same become the same. */
  const fold = (text) => bare(text).toLowerCase();

  /** One line of text, cut at `max` characters. */
  function line(text, max = 200) {
    // The cut may fall in the middle of an emoji. Half of one is dropped.
    return String(text ?? '').replace(UNSEEN, '').replace(/\s+/g, ' ').trim().slice(0, max).replace(/[\uD800-\uDBFF]$/, '');
  }

  function clamp(value, min, max) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  }

  function uid(prefix) {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    return `${prefix}_${Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('')}`;
  }

  function isObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  function isUuid(value) {
    return typeof value === 'string' && UUID.test(value);
  }

  /** Object keys that could reach the prototype never enter our maps. */
  function isSafeKey(key) {
    return typeof key === 'string' && key !== '' && !['__proto__', 'constructor', 'prototype'].includes(key);
  }

  /** "#abc", "abc" and "#AABBCC" all become "#aabbcc". Anything else is null. */
  function hex(value) {
    const raw = String(value ?? '').trim().replace(/^#/, '').toLowerCase();
    if (/^[0-9a-f]{3}$/.test(raw)) return `#${raw.replace(/./g, '$&$&')}`;
    return /^[0-9a-f]{6}$/.test(raw) ? `#${raw}` : null;
  }

  /** The person's own calendar day, not the UTC one. */
  function dayKey(time) {
    const d = new Date(time);
    const two = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  }

  /**
   * Fallback identity for a chat whose id is not known yet. The format is kept
   * from version 2 so that folders made there still match.
   */
  function titleKey(title) {
    return `title:${String(title ?? '').trim().toLowerCase().replace(/\s+/g, ' ')}`;
  }

  MP.base = Object.freeze({ visible, bare, fold, line, clamp, uid, isObject, isUuid, isSafeKey, hex, dayKey, titleKey });
})(globalThis);
