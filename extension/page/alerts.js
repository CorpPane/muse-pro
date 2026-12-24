/*
 * Muse PRO: a soft sound when an answer is ready or a decision is needed.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});

  let answering = false;
  let unread = null;
  let badge = -1;

  const away = () => document.hidden || !document.hasFocus();
  const send = (message) => {
    if (MP.store.alive()) chrome.runtime.sendMessage(message).catch(() => {});
  };

  /** @param kind 'done' | 'waiting' | 'approved' */
  function play(kind) {
    const { volume } = MP.store.state().sound;
    if (volume > 0) send({ type: 'muse-pro:sound', kind, volume });
  }

  function done(elsewhere) {
    const { sound, enabled } = MP.store.state();
    if (enabled && sound.done && (elsewhere || sound.scope === 'always' || away())) play('done');
  }

  function waiting() {
    const { sound, enabled } = MP.store.state();
    if (enabled && sound.waiting && (sound.scope === 'always' || away())) play('waiting');
  }

  /** The open chat: was writing, now it is not. */
  function checkAnswer() {
    const now = MP.site.isAnswering();
    if (answering && !now) done(false);
    answering = now;
  }

  /** Other chats: a new unread mark showed up. */
  function checkUnread(chats) {
    const now = new Set(chats.filter((chat) => chat.unread).map((chat) => chat.key));
    if (unread && [...now].some((key) => !unread.has(key))) done(true);
    unread = now;
    showBadge(now.size);
  }

  function showBadge(count) {
    if (count === badge) return;
    badge = count;
    send({ type: 'muse-pro:badge', count });
  }

  function reset() {
    answering = false;
    unread = null;
    showBadge(0);
  }

  MP.alerts = Object.freeze({ play, waiting, checkAnswer, checkUnread, reset });
})(globalThis);
