/*
 * Muse PRO: everything we know about the page at muse.ai.
 *
 * This is the only file with selectors. When the site changes, this is the
 * file to fix; docs/site.md explains each entry and how it was found.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { isUuid, line, titleKey } = MP.base;

  const PENDING = 'section[data-pel-impression="status_pending_approvals_impression"]';

  const S = Object.freeze({
    row: '[data-testid="hatch-thread-row"]',
    compose: '[data-testid="hatch-chat-compose"]',
    header: '.group\\/nav-section',
    listBox: '.overflow-hidden',
    unread: '[data-testid="hatch-side-chat-unread-indicator"]',
    channel: '[data-testid="hatch-thread-channel-leading-icon"]',
    rowMenu: 'button[data-slot="dropdown-menu-trigger"], button[aria-haspopup="menu"]',
    search: 'input[type="search"], input[placeholder="Pesquisar"], input[placeholder="Search"], input[placeholder="Buscar"]',

    card: '[data-testid="hatch-inline-approval-card"]:not([data-hatch-background-approval-surface="true"])',
    cardYes: '[data-hatch-approval-primary-action="true"]',
    cardHeader: '[data-testid="approval-panel-header"]',
    cardPreview: '[data-testid="hatch-approval-request-preview"]',
    queued: `${PENDING} [data-pel-impression="status_collapsed_approval_impression"] button[data-pel-click="status_approval_expand_click"][aria-expanded="false"]`,

    stop: 'button[data-pel-click$="stop_click"], button[data-testid*="stop" i], button[aria-label]',
    message: '[data-message-id]',
  });

  const STOP = /^(?:stop|parar|pare|interromper|detener|interrumpir)(?![\p{L}\p{N}])/iu;
  /** Buttons that say "stop" but are not about the answer being written. */
  const OTHER_STOP = /record|dictat|gravar|grava|ditar|ditado|dictar|grabar|shar|compart|voice|voz|audio|video/i;
  const ACTIVE = /(?:^|\s)bg-fill-secondary-elevated(?:\/|\s|$)/;
  const ALWAYS = /always allow|sempre permitir|permitir sempre|permitir siempre|siempre permitir/i;

  const EDITABLE = Object.freeze([
    'textarea:not([readonly])',
    '[contenteditable="true"][role="textbox"]',
    '[contenteditable="true"]',
  ]);

  const ours = (element) => Boolean(element.closest('[data-mp]'));
  const visible = (element) => Boolean(element?.isConnected) && element.getClientRects().length > 0;

  // ----------------------------------------------------------------- sidebar

  function chatSection() {
    return document.querySelector(S.compose)?.closest('section') || null;
  }

  function rows(section) {
    return Array.from(section.querySelectorAll(S.row));
  }

  function titleOf(row) {
    const label = row.querySelector('span[title]');
    return line(label?.getAttribute('title') || label?.textContent || row.textContent, 300);
  }

  function isActiveRow(row) {
    return row.getAttribute('aria-current') === 'page' || ACTIVE.test(row.getAttribute('class') || '');
  }

  const lastTitles = new Map();

  function readChat(row) {
    const id = row.dataset.museThreadId || '';
    const uuid = isUuid(id) ? id : '';
    // While a chat is being renamed there is only a field, with half of a title.
    const field = row.querySelector('input');
    const title = field ? lastTitles.get(uuid) || line(field.value, 300) : titleOf(row);
    if (uuid && !field) lastTitles.set(uuid, title);
    const byTitle = titleKey(title);
    return {
      row,
      key: uuid || byTitle,
      uuid,
      titleKey: byTitle,
      title,
      unread: Boolean(row.querySelector(S.unread)),
      active: isActiveRow(row),
      renaming: Boolean(field),
    };
  }

  /** Asks the bridge to write the id on every row. Runs before this returns. */
  function stampIds() {
    window.dispatchEvent(new CustomEvent('muse-groups:stamp-ids'));
  }

  let ready = false;
  let loadedAt = document.readyState === 'complete' ? Date.now() : Infinity;
  window.addEventListener('load', () => { loadedAt = Date.now(); });
  window.addEventListener('muse-pro:page-ready', () => { ready = true; });

  /**
   * False while the sidebar is only the HTML the server sent. Adding things to
   * it before React takes over would make React throw it away and start again.
   * If the sign never comes, 8 seconds after everything loaded is enough.
   */
  function isReady() {
    return ready || Date.now() - loadedAt > 8000;
  }

  /** The element whose children are the rows, or wrap one row each. */
  function listOf(section, rowList) {
    const box = section.querySelector(S.listBox);
    if (!rowList.length) return box;
    let parent = rowList[0].parentElement;
    while (parent && parent !== section && !rowList.every((row) => parent.contains(row))) parent = parent.parentElement;
    return parent || box;
  }

  /** The title of the open chat. The main one is a row too, outside the section. */
  function openTitle() {
    const row = Array.from(document.querySelectorAll(S.row)).find(isActiveRow);
    return row ? titleOf(row) : '';
  }

  /** The agent's name, which the person may have changed. The tab says "Chat — Nova". */
  function agentName() {
    const parts = document.title.split(' — ');
    return parts.length > 1 ? line(parts.at(-1), 60) : '';
  }

  /** Where our buttons go: right before the native "new chat" button. */
  function barSpot(section) {
    const compose = section.querySelector(S.compose);
    const header = compose?.closest(S.header);
    if (!header) return null;
    let before = compose;
    while (before.parentElement !== header && before.parentElement.children.length === 1) before = before.parentElement;
    return { parent: before.parentElement, before };
  }

  /** The sections with messaging channels, which some people want last. */
  function channelSections(section) {
    return Array.from(section.parentElement?.children || [])
      .filter((child) => child !== section && child.tagName === 'SECTION' && child.querySelector(S.channel));
  }

  /** Where our "move" button goes inside a row: before the native actions. */
  function rowActionSpot(row) {
    let spot = Array.from(row.querySelectorAll(S.rowMenu)).find((button) => !ours(button)) || null;
    while (spot && spot.parentElement !== row) spot = spot.parentElement;
    return spot;
  }

  function isSearching() {
    return Array.from(document.querySelectorAll(S.search)).some((input) => !ours(input) && input.value.trim() !== '');
  }

  // --------------------------------------------------------------- approvals

  function cards() {
    return Array.from(document.querySelectorAll(S.card)).filter(visible);
  }

  /** What is written in a field, which is not in the text of the page. */
  function valueOf(field) {
    if (field.matches('select')) return Array.from(field.selectedOptions, (option) => option.textContent).join(', ');
    if (field.type === 'password') return 'password';
    return /^(?:hidden|checkbox|radio|submit|button|reset|image)$/.test(field.type) ? '' : field.value;
  }

  /** All the text of an element, one line per block. `textContent` would glue "email" and "Delete" together. */
  function linesOf(element, skip = '') {
    let found = '';
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) found += node.data.replace(/\s+/g, ' ');
      if (node.nodeType !== Node.ELEMENT_NODE || (skip && node.matches(skip))) return;
      if (node.matches('input, textarea, select')) {
        found += `\n${valueOf(node)}\n`;
        return;
      }
      const edge = /^(?:inline|contents)$/.test(getComputedStyle(node).display) && node.tagName !== 'BR' ? '' : '\n';
      found += edge;
      node.childNodes.forEach(walk);
      found += edge;
    };
    if (element) walk(element);
    return found.split('\n').map((part) => part.trim()).filter(Boolean).join('\n');
  }

  /**
   * What approvals.js judges. Nothing is cut here: what could be hiding past
   * the cut is exactly what has to be seen.
   */
  function readCard(card) {
    const yes = card.querySelector(S.cardYes);
    const header = linesOf(card.querySelector(S.cardHeader));
    const rest = linesOf(card, `${header ? `${S.cardHeader}, ` : ''}${S.cardPreview}, button, [role="button"], [data-mp]`);
    const label = line(card.getAttribute('aria-label'), Infinity);
    return {
      label,
      action: header || rest,
      extra: header ? rest : '',
      details: Array.from(card.querySelectorAll(S.cardPreview), (part) => linesOf(part)).join('\n'),
      button: line(yes?.textContent || yes?.getAttribute('aria-label'), Infinity),
      agent: agentName(),
      title: line(header || rest || label, 160),
      yes,
    };
  }

  function canPress(button) {
    return visible(button) && !button.disabled && button.getAttribute('aria-disabled') !== 'true';
  }

  function queuedCards() {
    return Array.from(document.querySelectorAll(S.queued)).filter(canPress).map((button) => {
      const titled = button.querySelector('[title]');
      return { button, action: titled?.getAttribute('title') || linesOf(button), agent: agentName() };
    });
  }

  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function press(element) {
    const { left, top, width, height } = element.getBoundingClientRect();
    const at = { bubbles: true, cancelable: true, button: 0, clientX: left + width / 2, clientY: top + height / 2 };
    element.dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1, pointerType: 'mouse', isPrimary: true }));
    element.dispatchEvent(new PointerEvent('pointerup', { ...at, pointerType: 'mouse', isPrimary: true }));
  }

  const menus = () => Array.from(document.querySelectorAll('[role="menu"]'));

  /**
   * Opens the card's own menu and returns the "Always allow" item, or null.
   * The menu is closed again when the item is not there. An open menu is being
   * used by the person, and may belong to another card, so it is left alone.
   */
  async function alwaysAllowItem(card) {
    const trigger = card.querySelector('[aria-haspopup="menu"]');
    if (!trigger || !canPress(trigger) || menus().length) return null;
    press(trigger);
    for (let wait = 0; wait < 6; wait += 1) {
      await pause(50);
      if (wait === 1 && !menus().length) trigger.click();
      const own = menus().filter((menu) => {
        const opener = menu.getAttribute('aria-labelledby');
        return !ours(menu) && (!opener || opener === trigger.id);
      });
      const item = own.flatMap((menu) => Array.from(menu.querySelectorAll('[role="menuitem"]')))
        .find((entry) => visible(entry) && ALWAYS.test(entry.textContent));
      if (item) return item;
    }
    closeNativeMenu();
    return null;
  }

  function closeNativeMenu() {
    (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }

  // -------------------------------------------------------------------- chat

  function isAnswering() {
    return Array.from(document.querySelectorAll(S.stop)).some((button) => {
      const { testid = '', pelClick = '' } = button.dataset;
      const label = line(button.getAttribute('aria-label'), 100);
      return (STOP.test(label) || /stop/i.test(`${testid} ${pelClick}`))
        && !OTHER_STOP.test(`${label} ${testid} ${pelClick}`) && visible(button) && !ours(button);
    });
  }

  function isEditable(element) {
    return element instanceof Element && !ours(element)
      && (element.matches('textarea:not([readonly])') || element.isContentEditable);
  }

  function caretOf(box) {
    if (box.matches('textarea')) return [box.selectionStart, box.selectionEnd];
    const selection = getSelection();
    return selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
  }

  function restoreCaret(box, saved) {
    box.focus({ preventScroll: true });
    if (box.matches('textarea')) box.setSelectionRange(...saved);
    else if (saved?.startContainer.isConnected) {
      getSelection().removeAllRanges();
      getSelection().addRange(saved);
    }
  }

  /**
   * Opening the menu of a card takes the person out of the message box.
   * @returns a function that waits for the menu to close and puts them back.
   */
  function keepPlace(card) {
    const box = document.activeElement;
    if (!isEditable(box)) return async () => {};
    const caret = caretOf(box);
    return async () => {
      for (let wait = 0; wait < 20 && menus().length; wait += 1) await pause(50);
      await pause(50);
      const focused = document.activeElement;
      const isLost = !focused || focused === document.body || card.contains(focused);
      if (isLost && box.isConnected) restoreCaret(box, caret);
    };
  }

  /** The message box: the focused one, or the first on screen. */
  function composer() {
    const focused = document.activeElement;
    if (focused && isEditable(focused)) return focused;
    for (const selector of EDITABLE) {
      const found = Array.from(document.querySelectorAll(selector)).find((element) => visible(element) && !ours(element));
      if (found) return found;
    }
    return null;
  }

  /**
   * The messages the page holds, oldest first: [{ author, element, raw }].
   * The site empties the ones far from the screen and leaves only a hidden
   * text, "Message from Assistant: ...", in Markdown. That is `raw`.
   */
  function messages() {
    return Array.from(document.querySelectorAll(S.message)).filter((element) => !ours(element)).map((element) => {
      const role = element.dataset.messageRole || '';
      const hidden = element.querySelector(':scope > .sr-only')?.textContent || '';
      return {
        author: role === 'user' ? 'you' : role === 'assistant' ? 'muse' : '',
        element,
        raw: hidden.replace(/^[^:\n]{1,60}:\s*/, '').trim(),
      };
    });
  }

  function isDark() {
    const html = document.documentElement;
    if (html.classList.contains('dark') || html.dataset.theme === 'dark') return true;
    if (html.classList.contains('light') || html.dataset.theme === 'light') return false;
    const [r, g, b, a] = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    if (r === undefined || a === 0) return matchMedia('(prefers-color-scheme: dark)').matches;
    return 0.299 * r + 0.587 * g + 0.114 * b < 128;
  }

  /** What was found on the page. No titles and no text, so it can be shared. */
  function inspect() {
    const section = chatSection();
    const list = section ? rows(section) : [];
    const box = composer();
    return {
      section: Boolean(section),
      header: Boolean(section && barSpot(section)),
      rows: list.length,
      rowsWithId: list.filter((row) => isUuid(row.dataset.museThreadId)).length,
      rowsWithTitle: list.filter((row) => row.querySelector('span[title]')).length,
      rowsWithMenu: list.filter((row) => rowActionSpot(row)).length,
      listDepth: section && list.length ? depth(listOf(section, list), list[0]) : -1,
      channels: section ? channelSections(section).length : 0,
      composer: box ? (box.matches('textarea') ? 'textarea' : 'contenteditable') : 'none',
      cards: document.querySelectorAll(S.card).length,
      queued: document.querySelectorAll(S.queued).length,
      messages: messages().length,
      messagesWithAuthor: messages().filter((message) => message.author).length,
      answering: isAnswering(),
      dark: isDark(),
    };
  }

  function depth(list, row) {
    let steps = 0;
    for (let node = row; node && node !== list; node = node.parentElement) steps += 1;
    return steps;
  }

  MP.site = Object.freeze({
    S, ours, visible, pause,
    chatSection, rows, titleOf, readChat, stampIds, isReady, listOf, barSpot, channelSections, rowActionSpot, isSearching,
    cards, readCard, canPress, queuedCards, alwaysAllowItem, closeNativeMenu,
    isAnswering, isEditable, caretOf, restoreCaret, keepPlace, composer, messages, openTitle, agentName, isDark, inspect,
  });
})(globalThis);
