/*
 * Muse PRO: menus, dialogs and notices shown on top of the page.
 *
 * Menus use the browser's popover and dialogs use <dialog>, so stacking,
 * Escape, focus and the backdrop are handled by the browser.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { el, icon, t } = MP.dom;

  /** Typing inside our boxes must not trigger the page's own shortcuts. */
  function keepKeysInside(node) {
    for (const type of ['keydown', 'keyup', 'keypress', 'input', 'paste']) {
      node.addEventListener(type, (event) => event.stopPropagation());
    }
  }

  // ------------------------------------------------------------------- menus

  let openMenu = null;
  /** The button that was pressed while its own menu was open. */
  let pressed = null;

  document.addEventListener('pointerdown', (event) => {
    const anchor = openMenu?.anchor;
    pressed = anchor?.contains(event.target) ? anchor : null;
  }, true);

  function closeMenu() {
    const current = openMenu;
    if (!current) return;
    openMenu = null;
    current.anchor?.removeAttribute('data-mp-open');
    if (current.node.matches(':popover-open')) current.node.hidePopover();
    current.node.remove();
  }

  /** Pressing the button of an open menu closes it. The click that follows must not reopen it. */
  function closedByThisClick(anchor) {
    const same = Boolean(anchor) && pressed === anchor;
    pressed = null;
    return same;
  }

  function place(node, rect) {
    const gap = 6;
    const { offsetWidth: width, offsetHeight: height } = node;
    const left = Math.min(Math.max(8, rect.left), innerWidth - width - 8);
    const below = rect.bottom + gap;
    const top = below + height <= innerHeight - 8 ? below : Math.max(8, rect.top - gap - height);
    node.style.left = `${Math.round(left)}px`;
    node.style.top = `${Math.round(top)}px`;
  }

  function showPopover(node, anchor, rect) {
    closeMenu();
    document.body.append(node);
    keepKeysInside(node);
    openMenu = { node, anchor };
    anchor?.setAttribute('data-mp-open', '');
    node.addEventListener('toggle', (event) => {
      if (event.newState !== 'closed' || openMenu?.node !== node) return;
      closeMenu();
      if (document.activeElement === document.body) anchor?.focus?.({ preventScroll: true });
    });
    node.showPopover();
    place(node, rect || anchor.getBoundingClientRect());
  }

  /**
   * @param items a list of:
   *   { label, icon?, color?, hint?, checked?, danger?, disabled?, run }
   *   { heading } | { separator: true } | { node }
   */
  function menu(anchor, items, { label, rect } = {}) {
    if (closedByThisClick(anchor)) return null;
    const node = el('div', { class: 'mp-pop mp-menu', popover: 'auto', role: 'menu', 'aria-label': label, 'data-mp': '' });
    for (const item of items) {
      if (!item) continue;
      if (item.separator) node.append(el('div', { class: 'mp-menu-line', role: 'separator' }));
      else if (item.heading) node.append(el('div', { class: 'mp-menu-heading' }, item.heading));
      else if (item.node) node.append(item.node);
      else node.append(menuItem(item));
    }
    node.addEventListener('keydown', onMenuKey);
    showPopover(node, anchor, rect);
    node.querySelector('.mp-menu-item:not(:disabled)')?.focus();
    return node;
  }

  function menuItem(item) {
    const chosen = item.checked !== undefined;
    return el('button', {
      type: 'button',
      class: `mp-menu-item${item.danger ? ' mp-danger' : ''}`,
      role: chosen ? 'menuitemradio' : 'menuitem',
      'aria-checked': chosen ? String(Boolean(item.checked)) : null,
      disabled: Boolean(item.disabled),
      tabindex: '-1',
      on: {
        click: () => {
          closeMenu();
          item.run();
        },
      },
    },
    item.color ? el('span', { class: 'mp-dot', style: { '--mp-c': item.color } }) : item.icon && icon(item.icon, 15),
    el('span', { class: 'mp-menu-text' }, item.label),
    item.hint && el('span', { class: 'mp-menu-hint' }, item.hint),
    item.checked && icon('check', 14));
  }

  function onMenuKey(event) {
    const items = Array.from(event.currentTarget.querySelectorAll('button:not(:disabled)'));
    const index = items.indexOf(document.activeElement);
    const to = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[event.key];
    if (to !== undefined) {
      event.preventDefault();
      items.at(to % items.length)?.focus();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      closeMenu();
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && event.key !== ' ') {
      const letter = MP.base.fold(event.key);
      const order = [...items.slice(index + 1), ...items.slice(0, index + 1)];
      order.find((item) => MP.base.fold(item.textContent).startsWith(letter))?.focus();
    }
  }

  // ----------------------------------------------------------------- dialogs

  /**
   * Opens a modal form.
   *
   * @param options.body    elements to show
   * @param options.submit  label of the main button
   * @param options.danger  paints the main button as destructive
   * @param options.extra   { label, value }: a secondary choice on the left
   * @param options.check   () => string: an error message that keeps it open
   * @returns a promise with 'submit', the extra value, or null when dismissed
   */
  function dialog({ title, body, submit, danger = false, extra = null, check = () => '', wide = false }) {
    closeMenu();
    return new Promise((resolve) => {
      let outcome = null;
      const heading = `mp-title-${MP.base.uid('d')}`;
      const error = el('p', { class: 'mp-error', role: 'alert', hidden: true });
      const node = el('dialog', { class: `mp-dialog${wide ? ' mp-wide' : ''}`, 'aria-labelledby': heading, 'data-mp': '' },
        el('form', {
          method: 'dialog',
          on: {
            submit: (event) => {
              event.preventDefault();
              const problem = check();
              error.hidden = !problem;
              error.textContent = problem;
              if (problem) return;
              outcome = 'submit';
              node.close();
            },
          },
        },
        el('header', {},
          el('h2', { id: heading }, title),
          el('button', { type: 'button', class: 'mp-icon-button', 'aria-label': t('close'), on: { click: () => node.close() } }, icon('close'))),
        el('div', { class: 'mp-dialog-body' }, body, error),
        el('footer', {},
          extra && el('button', {
            type: 'button',
            class: 'mp-button mp-quiet mp-start',
            on: { click: () => { outcome = extra.value; node.close(); } },
          }, extra.label),
          el('button', { type: 'button', class: 'mp-button mp-quiet', on: { click: () => node.close() } }, t('cancel')),
          el('button', { type: 'submit', class: `mp-button ${danger ? 'mp-danger-fill' : 'mp-primary'}` }, submit))));
      const from = document.activeElement;
      node.addEventListener('close', () => {
        node.remove();
        if (from?.isConnected) from.focus?.({ preventScroll: true });
        resolve(outcome);
      });
      // A click that starts and ends on the backdrop dismisses it. Selecting text outwards does not.
      let pressedOutside = false;
      node.addEventListener('pointerdown', (event) => { pressedOutside = event.target === node; });
      node.addEventListener('click', (event) => { if (pressedOutside && event.target === node) node.close(); });
      keepKeysInside(node);
      document.body.append(node);
      node.showModal();
      node.querySelector('[autofocus]')?.focus();
    });
  }

  function confirm({ title, text, submit, danger = true }) {
    return dialog({ title, submit, danger, body: el('p', { class: 'mp-text' }, text) }).then((outcome) => outcome === 'submit');
  }

  // ----------------------------------------------------------------- notices

  let notice = null;

  /** Right above the message box, never over what is being written. */
  function placeNotice(node) {
    const box = MP.site.composer()?.getBoundingClientRect();
    if (!box || box.top < innerHeight / 2) return;
    node.style.bottom = `${Math.round(innerHeight - box.top + 28)}px`;
    node.style.left = `${Math.round(box.left + box.width / 2)}px`;
  }

  /**
   * @param options.action { label, run }: usually "Undo"
   * @returns a function that takes the notice away
   */
  function toast(message, { action = null, time = 0, tone = '' } = {}) {
    notice?.dismiss();
    const node = el('div', { class: `mp-toast${tone ? ` mp-${tone}` : ''}`, role: 'status', popover: 'manual', 'data-mp': '' },
      el('span', {}, message),
      action && el('button', {
        type: 'button',
        on: {
          click: () => {
            dismiss();
            action.run();
          },
        },
      }, action.label));
    let timer = 0;
    function dismiss() {
      clearTimeout(timer);
      if (notice?.node === node) notice = null;
      node.remove();
    }
    const start = () => { timer = setTimeout(dismiss, time || (action ? 7000 : 3200)); };
    node.addEventListener('pointerenter', () => clearTimeout(timer));
    node.addEventListener('pointerleave', start);
    notice = { node, dismiss };
    placeNotice(node);
    document.body.append(node);
    node.showPopover();
    start();
    return dismiss;
  }

  function closeAll() {
    closeMenu();
    notice?.dismiss();
    document.querySelectorAll('dialog.mp-dialog[open]').forEach((node) => node.close());
  }

  MP.overlay = Object.freeze({ menu, dialog, confirm, toast, closeMenu, closeAll, keepKeysInside, place });
})(globalThis);
