/*
 * A stand-in for muse.ai, used by the browser tests and to draw the images.
 *
 * It is not a copy of the site. It is a small React app that reproduces the
 * parts of the page Muse PRO depends on (see docs/site.md): the test ids, the
 * nesting, ids that exist only in React's memory, a menu that opens on
 * pointerdown and takes the focus, a row that is replaced while renaming,
 * messages emptied when they are far from the screen, approval cards and the
 * server action that carries the weekly usage. All names are invented.
 *
 * Tests drive it through window.site.
 */
(() => {
  'use strict';

  const { createElement: h, useEffect, useId, useRef, useState, useSyncExternalStore } = React;
  const query = new URLSearchParams(location.search);

  const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const chat = (n, title, time, extra = {}) => ({ id: id(n), title, time, unread: false, recent: n < 4, ...extra });

  let state = {
    /** The name the person gave to the agent. It is in the tab and in every request. */
    agent: 'Nova',
    main: { id: id(500), title: 'Main chat', time: '1m', recent: true },
    chats: [
      chat(1, 'Launch plan for the spring collection', '2m'),
      chat(2, 'Invoice template for Acme', '18m', { unread: true }),
      chat(3, 'Trip to Lisbon', '1h'),
      chat(4, 'Weekly report', '3h'),
      chat(5, 'Contract review with Acme', '5h', { unread: true }),
      chat(6, 'Physics exam notes', 'Yesterday'),
      chat(7, 'Homepage copy', 'Yesterday'),
      chat(8, 'Bug in the checkout page', 'Tue'),
      chat(9, 'Birthday gift ideas', 'Mon'),
      chat(10, 'Study group schedule', 'Mon'),
    ],
    channels: [{ id: id(900), title: 'Family group' }, { id: id(901), title: 'Work group' }],
    active: id(1),
    renaming: null,
    menu: null,
    search: '',
    tools: false,
    answering: false,
    messages: [
      { id: 'm1', role: 'user', text: 'Compare the two launch dates and tell me which one is safer.' },
      {
        id: 'm2',
        role: 'assistant',
        html: '<h2>Short answer</h2><p>The <strong>second week of March</strong> is safer. See <a href="https://example.com/calendar">the calendar</a>.</p>'
          + '<ul><li>Suppliers confirm by <em>Feb 20</em><ul><li>One is still pending</li></ul></li><li>No holiday in the period</li></ul>'
          + '<pre><code class="language-js">const start = "2027-03-08";\n</code></pre>'
          + '<table><tr><th>Date</th><th>Risk</th></tr><tr><td>Mar 1</td><td>High</td></tr><tr><td>Mar 8</td><td>Low</td></tr></table>',
      },
    ],
    labels: { search: 'Search', chats: 'Chats', channels: 'Channels', ask: 'Message', service: 'Approval request for', request: 'Allow {agent} to {ask}?' },
    cards: [],
    pending: [],
    grouped: query.get('grouped') === '1',
    composer: query.get('composer') || 'textarea',
    log: [],
  };

  const listeners = new Set();
  const set = (patch) => {
    state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
    listeners.forEach((listener) => listener());
  };
  const useSite = () => useSyncExternalStore((listener) => (listeners.add(listener), () => listeners.delete(listener)), () => state, () => state);
  const log = (entry) => set((s) => ({ log: [...s.log, entry] }));

  /** The main chat is a row like the others, but it has no menu. */
  function Row({ thread, isMain = false }) {
    const { active, renaming, menu } = useSite();
    const isActive = active === thread.id;
    // As on the site: renaming mounts another row in place of this one.
    if (renaming === thread.id) return h(RenamingRow, { thread });
    return h('div', {
      'data-testid': 'hatch-thread-row',
      role: 'button',
      tabIndex: 0,
      draggable: 'false',
      className: `row group/row ${isActive ? 'bg-fill-secondary-elevated' : ''}`,
      'aria-current': isActive ? 'page' : undefined,
      onClick: () => { set((s) => ({ active: thread.id, chats: s.chats.map((c) => (c.id === thread.id ? { ...c, unread: false } : c)) })); log(`open ${thread.title}`); },
    },
    thread.unread && h('span', { 'data-testid': 'hatch-side-chat-unread-indicator', className: 'dot' }),
    h('div', { className: 'lead' }, h('div', {}, h('div', {}, h('span', { title: thread.title, className: 'title' }, thread.title)))),
    h('span', { className: `text-caption-1 ${thread.recent ? '' : 'hidden'}` }, thread.time),
    !isMain && h('div', { className: 'actions' },
      h('button', {
        type: 'button',
        'data-slot': 'dropdown-menu-trigger',
        'aria-haspopup': 'menu',
        'aria-label': 'More chat actions',
        'aria-expanded': menu === thread.id,
        onPointerDown: (event) => { event.preventDefault(); event.stopPropagation(); const r = event.currentTarget.getBoundingClientRect(); set({ menu: thread.id, menuAt: [r.left, r.bottom] }); },
        onClick: (event) => event.stopPropagation(),
      }, '\u2026')));
  }

  function RenamingRow({ thread }) {
    const box = useRef(null);
    useEffect(() => box.current.focus(), []);
    const finish = (save) => {
      const title = box.current.value;
      set((s) => ({ renaming: null, chats: save ? s.chats.map((c) => (c.id === thread.id ? { ...c, title } : c)) : s.chats }));
    };
    return h('div', { 'data-testid': 'hatch-thread-row', className: 'row', draggable: 'false' },
      h('input', { ref: box, className: 'rename', defaultValue: thread.title, onKeyDown: (e) => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); } }));
  }

  function RowMenu() {
    const { menu, menuAt } = useSite();
    if (!menu) return null;
    const run = (job) => () => { set({ menu: null }); job(); };
    return ReactDOM.createPortal(h('div', { role: 'menu', className: 'menu', style: { left: menuAt[0], top: menuAt[1] } },
      h('div', { role: 'menuitem', onClick: run(() => set({ renaming: menu })) }, 'Rename'),
      h('div', { role: 'menuitem', onClick: run(() => set((s) => ({ chats: s.chats.filter((c) => c.id !== menu) }))) }, 'Delete')), document.body);
  }

  function Sidebar() {
    const { main, chats, channels, search, grouped, labels, tools } = useSite();
    const shown = chats.filter((c) => c.title.toLowerCase().includes(search.toLowerCase()));
    const rows = (list) => list.map((thread) => h(Row, { key: thread.id, thread }));
    return h('nav', { className: 'side' },
      h('input', { type: 'search', placeholder: labels.search, value: search, onChange: (e) => set({ search: e.target.value }) }),
      h(Row, { thread: main, isMain: true }),
      h('div', { className: 'sections' },
        channels.length > 0 && h('section', {},
          h('div', { className: 'group/nav-section' }, h('h3', {}, labels.channels)),
          h('div', { className: 'overflow-hidden' }, channels.map((c) => h('div', { key: c.id, className: 'row' },
            h('span', { 'data-testid': 'hatch-thread-channel-leading-icon', className: 'channel' }), h('span', { title: c.title, className: 'title' }, c.title))))),
        h('section', {},
          h('div', { className: 'group/nav-section' },
            h('h3', {}, h('button', { type: 'button' }, labels.chats)),
            h('span', {}, tools && h('button', { type: 'button', 'aria-label': 'Filter' }, '\u2261'),
              h('button', { type: 'button', 'data-testid': 'hatch-chat-compose', 'aria-label': 'New chat', onClick: () => site.add('New chat') }, '+'))),
          h('div', { className: 'grid' }, h('div', { className: 'overflow-hidden' }, h('div', {},
            grouped
              ? h('div', { className: 'list' },
                h('div', { key: 'today', className: 'dates' }, h('p', { className: 'date' }, 'Today'), rows(shown.slice(0, 5))),
                h('div', { key: 'before', className: 'dates' }, h('p', { className: 'date' }, 'Before'), rows(shown.slice(5))))
              : h('div', { className: 'list' }, rows(shown))))))));
  }

  /**
   * "Allow Nova to search the web?", with the invisible marks the site puts
   * around the request. With `header`, the title is exactly that.
   */
  const headerOf = ({ header, ask }) => header || state.labels.request.replace('{agent}', state.agent).replace('{ask}', `\u2068${ask}\u2069`);
  const nameOf = ({ header, ask }) => header || ask;

  /** Like the real one, this menu takes the focus and gives it back to its button. */
  function CardMenu({ opener, onPick, onClose, label }) {
    const box = useRef(null);
    useEffect(() => box.current.focus(), []);
    return ReactDOM.createPortal(h('div', {
      ref: box, role: 'menu', tabIndex: -1, 'aria-labelledby': opener, className: 'menu', style: { left: 600, top: 300 },
      onKeyDown: (event) => { if (event.key === 'Escape') onClose(); },
    }, h('div', { role: 'menuitem', onClick: onPick }, label)), document.body);
  }

  function Card({ card }) {
    const { labels } = useSite();
    const [menu, setMenu] = useState(false);
    const opener = useRef(null);
    const openerId = useId();
    const answer = (how) => { log(`${how} ${nameOf(card)}`); set((s) => ({ cards: s.cards.filter((c) => c !== card) })); };
    const close = () => { setMenu(false); opener.current.focus(); };
    return h('div', { 'data-testid': 'hatch-inline-approval-card', 'aria-label': `${labels.service} ${card.service || 'Notes'}`, className: 'card' },
      h('div', { 'data-testid': 'approval-panel-header', className: 'card-title' }, headerOf(card)),
      card.note && h('p', {}, card.note),
      (card.preview || card.field) && h('div', { 'data-testid': 'hatch-approval-request-preview', className: 'card-preview' },
        card.preview, card.field && h('textarea', { className: 'card-field', defaultValue: card.field })),
      h('div', { className: 'card-actions' },
        h('button', { type: 'button', onClick: () => answer('denied') }, card.deny || 'Deny'),
        h('button', { ref: opener, id: openerId, type: 'button', 'aria-haspopup': 'menu', 'aria-label': 'More options', onPointerDown: () => setMenu(true) }, '\u25be'),
        h('button', { type: 'button', className: 'primary', 'data-hatch-approval-primary-action': 'true', disabled: card.disabled, onClick: () => answer('approved') }, card.button || 'Allow')),
      menu && h(CardMenu, { opener: openerId, onClose: close, onPick: () => answer('always'), label: card.menu || 'Always allow' }));
  }

  function Pending() {
    const { pending } = useSite();
    const open = (item) => set((s) => ({ pending: s.pending.filter((p) => p !== item), cards: [...s.cards, item] }));
    return h('section', { 'data-pel-impression': 'status_pending_approvals_impression', hidden: !pending.length, className: 'pending' },
      pending.map((item) => h('div', { key: nameOf(item), 'data-pel-impression': 'status_collapsed_approval_impression' },
        h('button', { type: 'button', 'data-pel-click': 'status_approval_expand_click', 'aria-expanded': 'false', onClick: () => open(item) }, h('span', { title: headerOf(item) }, headerOf(item))))));
  }

  /** A message far from the screen is emptied. Only a hidden text stays in its place. */
  function Message({ message: { id: key, role, text, html, source, far } }) {
    const who = role === 'user' ? 'Message from you' : 'Message from Assistant';
    return h('div', { 'data-message-id': key, 'data-message-role': role, className: `message ${role}` },
      far
        ? h('span', { className: 'sr-only' }, `${who}: ${source ?? text}`)
        : html
          ? h('div', { className: 'prose', dangerouslySetInnerHTML: { __html: html } })
          : h('div', { className: 'whitespace-pre-wrap' }, text));
  }

  /** The rich composer: plain contenteditable, or Lexical when asked for. */
  function RichBox({ lexical }) {
    const box = useRef(null);
    useEffect(() => { if (lexical) startLexical(box.current); }, []);
    return h('div', { ref: box, contentEditable: true, suppressContentEditableWarning: true, role: 'textbox', className: 'editable', 'aria-label': 'Message' });
  }

  async function startLexical(box) {
    const { createEditor, $getRoot, KEY_ENTER_COMMAND, COMMAND_PRIORITY_HIGH } = await import('lexical');
    const { registerPlainText } = await import('@lexical/plain-text');
    const { registerHistory, createEmptyHistoryState } = await import('@lexical/history');
    const editor = createEditor({ namespace: 'composer', onError: (error) => { throw error; } });
    const read = () => editor.getEditorState().read(() => $getRoot().getTextContent());
    editor.setRootElement(box);
    registerPlainText(editor);
    registerHistory(editor, createEmptyHistoryState(), 300);
    editor.registerCommand(KEY_ENTER_COMMAND, (event) => {
      if (event?.shiftKey) return false;
      event?.preventDefault();
      log(`sent ${read()}`);
      return true;
    }, COMMAND_PRIORITY_HIGH);
    window.site.lexicalText = read;
  }

  function Composer() {
    const { composer, answering, labels } = useSite();
    const [text, setText] = useState('');
    const submit = (event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); log(`sent ${text}`); setText(''); } };
    return h('form', { className: 'composer', onSubmit: (e) => e.preventDefault() },
      composer === 'textarea'
        ? h('textarea', { value: text, rows: 2, placeholder: labels.ask, 'aria-label': labels.ask, onChange: (e) => setText(e.target.value), onKeyDown: submit })
        : h(RichBox, { lexical: composer === 'lexical' }),
      answering
        ? h('button', { type: 'button', 'aria-label': 'Stop response', 'data-pel-click': 'composer_stop_click', className: 'send' }, '\u25a0')
        : h('button', { type: 'button', 'aria-label': 'Send', className: 'send' }, '\u2191'));
  }

  function App() {
    const { messages, cards } = useSite();
    return h('div', { className: 'app' },
      h(Sidebar),
      h('div', { className: 'page' },
        h('div', { className: 'thread' },
          h('div', { role: 'log', 'aria-live': 'polite' }, messages.map((message) => h(Message, { key: message.id, message }))),
          cards.map((card) => h(Card, { key: nameOf(card), card }))),
        h(Pending),
        h(Composer)),
      h(RowMenu));
  }

  window.site = {
    get state() { return state; },
    set,
    add: (title, extra = {}) => { const next = chat(state.chats.length + 100, title, 'now', { recent: true, ...extra }); set((s) => ({ chats: [next, ...s.chats] })); return next.id; },
    patch: (title, extra) => set((s) => ({ chats: s.chats.map((c) => (c.title === title ? { ...c, ...extra } : c)) })),
    remove: (title) => set((s) => ({ chats: s.chats.filter((c) => c.title !== title) })),
    toTop: (title) => set((s) => ({ chats: [...s.chats.filter((c) => c.title === title), ...s.chats.filter((c) => c.title !== title)] })),
    card: (card) => set((s) => ({ cards: [...s.cards, card] })),
    queue: (card) => set((s) => ({ pending: [...s.pending, card] })),
    /** The request muse.ai makes for the usage: a Next.js server action. */
    usage: () => fetch('/', {
      method: 'POST',
      headers: { accept: 'text/x-component', 'next-action': 'abc123', 'next-router-state-tree': '%5B%5D', 'content-type': 'text/plain;charset=UTF-8' },
      body: '[{"includeAgreement":false}]',
    }).then((response) => response.text()),
  };

  document.documentElement.classList.toggle('dark', query.get('theme') !== 'light');
  const root = document.getElementById('root');
  if (query.get('server') === '1') {
    // Like the real one: HTML from the server first, React later.
    root.innerHTML = ReactDOMServer.renderToString(h(App));
    window.site.takeOver = () => { ReactDOM.hydrateRoot(root, h(App), { onRecoverableError: (error) => console.error(`recovered: ${error.message}`) }); };
  } else {
    ReactDOM.createRoot(root).render(h(App));
  }
})();
