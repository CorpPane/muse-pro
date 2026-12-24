// Data used by the tests and by the images. Every name is invented.
/** The id of the nth chat of the stand-in site. */
export const chatKey = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export function sampleState(patch = {}) {
  return {
    schema: 3,
    enabled: true,
    view: { times: true, tint: true, channelsLast: true, unfiledCollapsed: false },
    sound: { done: true, scope: 'away', waiting: true, volume: 0.6 },
    approvals: { enabled: false, mode: 'read', always: false, queue: true, sound: false, until: 0, never: [] },
    folders: [
      { id: 'work', name: 'Work', color: '#7c5cff', collapsed: false, sort: 'recent', order: [], rules: ['invoice'] },
      { id: 'clients', name: 'Clients', color: '#14b8a6', collapsed: false, sort: 'recent', order: [], rules: ['acme'] },
      { id: 'study', name: 'Study', color: '#f59e0b', collapsed: true, sort: 'recent', order: [], rules: [] },
    ],
    chats: { [chatKey(1)]: 'work', [chatKey(4)]: 'work', [chatKey(6)]: 'study', [chatKey(10)]: 'study' },
    colors: [],
    snippets: [
      { id: 's1', trigger: 'summary', text: 'Summarize this in 5 bullet points, most important first.', hotkey: '' },
      { id: 's2', trigger: 'reply', text: 'Write a short, friendly reply to {{name}} about {{subject}}.', hotkey: '' },
      { id: 's3', trigger: 'today', text: 'Today is {{weekday}}, {{date}}. Plan my day around: {{cursor}}', hotkey: 'Alt+Shift+T' },
    ],
    share: false,
    ...patch,
  };
}

const DAY = 24 * 3600 * 1000;
export function sampleQuota(now = Date.now(), percentUsed = 62) {
  const resetAt = now + 3 * DAY;
  const start = resetAt - 7 * DAY;
  const steps = [[0.1, 3], [0.6, 9], [1.1, 17], [1.7, 24], [2.2, 33], [2.8, 41], [3.3, 52], [3.9, percentUsed]];
  return {
    percentUsed, unlimited: false, resetAt, plan: 'Muse Plus', topupBalance: 0, statusSubtitle: '',
    capturedAt: now - 4 * 60 * 1000,
    history: steps.map(([days, pct]) => ({ t: Math.round(start + days * DAY), pct })),
  };
}
