/*
 * Muse PRO: saved prompts in the message box.
 *
 * Typing /name opens the list. A key combination inserts directly. Both have to
 * come from the person: keys and clicks made up by a script on the page are
 * ignored, or it could read every saved prompt.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { el, t, language } = MP.dom;

  /** { box, node, items, index, query, length } while the list is open */
  let open = null;

  const snippets = () => MP.store.state().snippets;
  const isOn = () => MP.store.alive() && MP.store.state().enabled && snippets().length > 0;
  const isTextarea = (box) => box instanceof HTMLTextAreaElement;

  /** The editable root when the event comes from somewhere inside it. */
  function boxOf(target) {
    if (!(target instanceof Element) || !MP.site.isEditable(target)) return null;
    if (isTextarea(target)) return target;
    let node = target;
    while (node.parentElement?.isContentEditable) node = node.parentElement;
    return node;
  }

  function textBeforeCaret(box) {
    if (isTextarea(box)) return box.value.slice(0, box.selectionStart);
    const selection = getSelection();
    if (!selection.rangeCount || !selection.isCollapsed || !box.contains(selection.anchorNode)) return '';
    const { anchorNode: node, anchorOffset: offset } = selection;
    return node.nodeType === Node.TEXT_NODE ? node.data.slice(0, offset) : '';
  }

  // -------------------------------------------------------------- inserting

  /** React only notices a value set through the native setter. */
  function setTextarea(box, value, caret) {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, value);
    box.setSelectionRange(caret, caret);
    box.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
  }

  function selectBackwards(length) {
    const selection = getSelection();
    const { anchorNode: node, anchorOffset: offset } = selection;
    if (node?.nodeType !== Node.TEXT_NODE || offset < length) return false;
    selection.setBaseAndExtent(node, offset - length, node, offset);
    return true;
  }

  function moveBack(count) {
    const selection = getSelection();
    for (let i = 0; i < count; i += 1) selection.modify('move', 'backward', 'character');
  }

  /** Offers the text to the editor as a paste. @returns whether the editor took it. */
  function paste(box, text) {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    return !box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }

  /**
   * Rich editors keep their own copy of the text and of the selection, and
   * learn about changes from events that arrive a moment later. That is why
   * there is a short wait after each step.
   */
  async function insertRich(box, { text, caret }, remove) {
    box.focus();
    if (remove) {
      if (!selectBackwards(remove)) return;
      await MP.site.pause(30);
      document.execCommand('delete');
      await MP.site.pause(30);
    }
    const before = box.textContent;
    // Typing several lines at once makes some editors join them. A paste does not.
    const pasted = text.includes('\n') && !box.matches('.ProseMirror') && paste(box, text);
    if (!pasted) document.execCommand('insertText', false, text);
    await MP.site.pause(80);
    if (!box.isConnected) return;
    if (!pasted && box.textContent === before) {
      paste(box, text);
      await MP.site.pause(40);
    }
    if (caret >= 0) moveBack(Array.from(text.slice(caret)).length);
  }

  /**
   * @param remove how many typed characters to replace (the "/name" itself)
   */
  function insert(box, filled, remove = 0) {
    if (!isTextarea(box)) return insertRich(box, filled, remove);
    const { text, caret } = filled;
    box.focus();
    const start = box.selectionStart - remove;
    const value = box.value.slice(0, start) + text + box.value.slice(box.selectionEnd);
    return setTextarea(box, value, start + (caret < 0 ? text.length : caret));
  }

  function context() {
    const state = MP.store.state();
    const chat = MP.sidebar.chats().find((item) => item.active);
    const folder = chat && MP.folders.find(state, MP.folders.folderOf(state, chat));
    return { now: Date.now(), language: language(), chat: MP.site.openTitle(), folder: folder?.name };
  }

  /** Asks for the {{blanks}}. @returns the answers, or null when the person gave up. */
  async function ask(snippet, names) {
    const fields = names.map((name, index) => el('input', { type: 'text', name, autocomplete: 'off', autofocus: index === 0 }));
    const outcome = await MP.overlay.dialog({
      title: `/${snippet.trigger}`,
      submit: t('insert'),
      body: names.map((name, index) => el('label', { class: 'mp-field' }, el('span', {}, name), fields[index])),
    });
    return outcome === 'submit' ? Object.fromEntries(names.map((name, index) => [name, fields[index].value])) : null;
  }

  async function use(snippet, box, remove) {
    close();
    const names = MP.snippets.blanks(snippet.text);
    let values = {};
    if (names.length) {
      const saved = MP.site.caretOf(box);
      values = await ask(snippet, names);
      if (!box.isConnected) return;
      MP.site.restoreCaret(box, saved);
      if (!values) return;
    }
    await insert(box, MP.snippets.fill(snippet.text, values, context()), remove);
  }

  // --------------------------------------------------------------- the list

  function close() {
    open?.node.remove();
    open = null;
  }

  function caretRect(box) {
    if (!isTextarea(box)) {
      const selection = getSelection();
      const rect = selection.rangeCount ? selection.getRangeAt(0).getClientRects()[0] : null;
      if (rect) return rect;
    }
    return box.getBoundingClientRect();
  }

  function show(box, items, { query, length }) {
    const index = open && open.box === box ? Math.min(open.index, items.length - 1) : 0;
    close();
    const node = el('div', { class: 'mp-pop mp-menu mp-snippets', popover: 'manual', role: 'listbox', 'aria-label': t('shortcuts'), 'data-mp': '' },
      items.map((snippet, i) => el('div', {
        class: 'mp-menu-item',
        role: 'option',
        'aria-selected': String(i === index),
        on: {
          // Keeps the focus in the message box.
          pointerdown: (event) => event.preventDefault(),
          mousedown: (event) => event.preventDefault(),
          click: (event) => event.isTrusted && use(snippet, box, length),
        },
      },
      el('span', { class: 'mp-snippet-name' }, `/${snippet.trigger}`),
      el('span', { class: 'mp-snippet-text' }, MP.base.line(snippet.text, 90)),
      snippet.hotkey && el('kbd', {}, snippet.hotkey))));
    document.body.append(node);
    node.showPopover();
    const rect = caretRect(box);
    const area = box.getBoundingClientRect();
    node.style.left = `${Math.round(Math.min(Math.max(8, isTextarea(box) ? area.left : rect.left), innerWidth - node.offsetWidth - 8))}px`;
    const above = Math.min(rect.top, isTextarea(box) ? area.top : rect.top) - node.offsetHeight - 8;
    node.style.top = `${Math.round(above >= 8 ? above : rect.bottom + 8)}px`;
    open = { box, node, items, index, query, length };
  }

  function move(step) {
    const count = open.items.length;
    open.index = (open.index + step + count) % count;
    Array.from(open.node.children).forEach((node, i) => {
      node.setAttribute('aria-selected', String(i === open.index));
      if (i === open.index) node.scrollIntoView({ block: 'nearest' });
    });
  }

  /** Opens, updates or closes the list, according to what is before the caret. */
  function look(target) {
    const box = isOn() ? boxOf(target) : null;
    const typed = box && MP.snippets.typedTrigger(textBeforeCaret(box));
    const items = typed ? MP.snippets.search(snippets(), typed.query).slice(0, 8) : [];
    if (!items.length) close();
    else if (!open || open.box !== box || open.query !== typed.query) show(box, items, typed);
  }

  /** Some editors write the text themselves, without an "input" event. The key tells us. */
  function onKeyUp(event) {
    if (!event.isTrusted) return;
    if (event.key?.length === 1 || event.key === 'Backspace' || event.key === 'Delete') look(event.target);
  }

  const claim = (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  function onKeyDown(event) {
    if (event.isComposing || !event.isTrusted) return;
    if (open) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) {
        claim(event);
        move(step);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        claim(event);
        use(open.items[open.index], open.box, open.length);
        return;
      }
      if (event.key === 'Escape') {
        claim(event);
        close();
        return;
      }
    }
    if (!isOn() || !(event.ctrlKey || event.metaKey || event.altKey)) return;
    if (event.target instanceof Element && MP.site.ours(event.target)) return;
    const { byCombo, combo, typedCombo } = MP.snippets;
    const snippet = byCombo(snippets(), combo(event)) || byCombo(snippets(), typedCombo(event));
    const box = snippet && MP.site.composer();
    if (!box) return;
    claim(event);
    box.focus();
    use(snippet, boxOf(box) || box, 0);
  }

  function start() {
    // Capture phase on window: the page must not see Enter while the list is open.
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('input', (event) => event.isTrusted && look(event.target), true);
    document.addEventListener('keyup', onKeyUp, true);
    document.addEventListener('focusout', (event) => { if (open?.box === event.target) close(); }, true);
    window.addEventListener('scroll', (event) => { if (open && !open.node.contains(event.target)) close(); }, true);
    window.addEventListener('resize', close);
  }

  MP.composer = Object.freeze({ start, close });
})(globalThis);
