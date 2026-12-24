/*
 * Muse PRO: the background part. It does three small things: plays a sound,
 * shows the unread count on the toolbar icon and opens the settings.
 */
'use strict';

const SOUND_PAGE = 'offscreen/sound.html';
const KINDS = new Set(['done', 'waiting', 'approved']);

let opening = null;
const lastPlayed = new Map();

async function ensureSoundPage() {
  const existing = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (existing.length) return;
  opening ??= chrome.offscreen.createDocument({
    url: SOUND_PAGE,
    reasons: ['AUDIO_PLAYBACK'],
    justification: 'Plays a short sound when an answer is ready.',
  }).finally(() => { opening = null; });
  await opening;
}

async function play({ kind, volume }) {
  if (!KINDS.has(kind)) return;
  // Several muse.ai tabs may notice the same thing.
  const now = Date.now();
  if (now - (lastPlayed.get(kind) || 0) < 1500) return;
  lastPlayed.set(kind, now);
  await ensureSoundPage();
  await chrome.runtime.sendMessage({ type: 'muse-pro:play', kind, volume: Math.min(1, Math.max(0, Number(volume) || 0)) });
}

async function showBadge(tabId, count) {
  const text = count > 99 ? '99+' : count > 0 ? String(count) : '';
  await chrome.action.setBadgeBackgroundColor({ color: '#b45309', tabId });
  await chrome.action.setBadgeTextColor({ color: '#ffffff', tabId });
  await chrome.action.setBadgeText({ text, tabId });
}

async function openSettings(tab) {
  const name = /^[a-z]{1,20}$/.test(tab || '') ? tab : '';
  await chrome.tabs.create({ url: chrome.runtime.getURL(`popup/popup.html?view=page${name ? `#${name}` : ''}`) });
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (sender.id !== chrome.runtime.id) return;
  const quiet = (work) => work.catch(() => {});
  if (message?.type === 'muse-pro:sound') quiet(play(message));
  if (message?.type === 'muse-pro:badge' && sender.tab?.id !== undefined) quiet(showBadge(sender.tab.id, Number(message.count) || 0));
  if (message?.type === 'muse-pro:settings') quiet(openSettings(message.tab));
});
