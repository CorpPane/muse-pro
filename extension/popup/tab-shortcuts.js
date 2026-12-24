/* Muse PRO, popup: saved prompts. */
(function (root) {
  'use strict';

  const MP = root.MusePro;
  const { el, icon, t } = MP.dom;
  const { group, button, say } = MP.parts;

  const DRAFT = 'musePro.shortcutDraft';
  const blank = () => ({ id: '', trigger: '', text: '', hotkey: '' });
  let draft = blank();
  let problem = '';

  /** Popups close when the person clicks elsewhere. What was typed is kept for this session. */
  const keep = () => chrome.storage.session.set({ [DRAFT]: draft });

  function set(patch) {
    draft = { ...draft, ...patch };
    keep();
  }

  function clear() {
    draft = blank();
    problem = '';
    keep();
    MP.app.paint();
  }

  function check(trigger, state) {
    if (!trigger) return t('shortcutNeedsName');
    if (!draft.text.trim()) return t('shortcutNeedsText');
    if (state.snippets.some((item) => item.trigger === trigger && item.id !== draft.id)) return t('shortcutNameTaken', `/${trigger}`);
    const same = draft.hotkey && MP.snippets.byCombo(state.snippets.filter((item) => item.id !== draft.id), draft.hotkey);
    return same ? t('shortcutKeysTaken', draft.hotkey, `/${same.trigger}`) : '';
  }

  async function save(event) {
    event.preventDefault();
    const trigger = MP.state.triggerName(draft.trigger);
    problem = check(trigger, MP.store.state());
    document.activeElement?.blur();
    if (problem) return MP.app.paint();
    const entry = { ...draft, trigger, id: draft.id || MP.base.uid('s') };
    await MP.store.update((state) => {
      const index = state.snippets.findIndex((item) => item.id === entry.id);
      if (index < 0) state.snippets.push(entry);
      else state.snippets[index] = entry;
    });
    clear();
    say(t('saved'));
  }

  function remove(snippet) {
    MP.store.update((state) => { state.snippets = state.snippets.filter((item) => item.id !== snippet.id); });
    if (draft.id === snippet.id) clear();
    say(t('shortcutDeleted', `/${snippet.trigger}`));
  }

  function keysField() {
    const field = el('input', {
      type: 'text', id: 'shortcut-keys', class: 'keys', readonly: true, value: draft.hotkey, placeholder: t('shortcutKeysHint'),
      on: {
        keydown: (event) => {
          if (event.key === 'Tab') return;
          event.preventDefault();
          if (event.key === 'Backspace' || event.key === 'Delete' || event.key === 'Escape') {
            field.value = '';
          } else {
            const combo = MP.snippets.combo(event);
            if (!MP.snippets.isUsableCombo(combo)) return;
            field.value = combo;
          }
          set({ hotkey: field.value });
        },
      },
    });
    return field;
  }

  function form() {
    return el('form', { class: 'group form', on: { submit: save } },
      el('h2', {}, t(draft.id ? 'editShortcut' : 'newShortcut')),
      el('div', { class: 'pair' },
        el('label', { class: 'field', for: 'shortcut-name' }, el('span', {}, t('shortcutName')),
          el('span', { class: 'slash' }, el('input', {
            type: 'text', id: 'shortcut-name', value: draft.trigger, maxlength: 32, placeholder: t('shortcutNameHint'), autocomplete: 'off', spellcheck: 'false',
            on: { input: (event) => set({ trigger: event.target.value }) },
          }))),
        el('label', { class: 'field', for: 'shortcut-keys' }, el('span', {}, t('shortcutKeys')), keysField())),
      el('label', { class: 'field', for: 'shortcut-text' }, el('span', {}, t('shortcutText')),
        el('textarea', {
          id: 'shortcut-text', rows: 4, maxlength: MP.state.MAX.snippetText, value: draft.text, placeholder: t('shortcutTextHint'),
          on: { input: (event) => set({ text: event.target.value }) },
        }),
        el('small', {}, t('shortcutBlanks'))),
      problem && el('p', { class: 'problem', role: 'alert' }, problem),
      el('div', { class: 'actions' },
        el('button', { type: 'submit', class: 'button primary', id: 'shortcut-save' }, t('save')),
        draft.id && button(t('cancel'), clear, { id: 'shortcut-cancel' })));
  }

  function item(snippet) {
    return el('li', {},
      el('button', {
        type: 'button', class: 'shortcut', id: `edit-${snippet.id}`, 'aria-label': t('editNamed', `/${snippet.trigger}`),
        on: {
          click: () => {
            problem = '';
            set({ ...snippet });
            MP.app.paint();
            document.getElementById('shortcut-text')?.focus();
          },
        },
      },
      el('span', { class: 'shortcut-top' }, el('strong', {}, `/${snippet.trigger}`), snippet.hotkey && el('kbd', {}, snippet.hotkey)),
      el('span', { class: 'shortcut-text' }, MP.base.line(snippet.text, 160))),
      el('button', { type: 'button', class: 'mp-icon-button', 'aria-label': t('deleteNamed', `/${snippet.trigger}`), title: t('delete'), on: { click: () => remove(snippet) } },
        icon('trash', 15)));
  }

  MP.tabs.shortcuts = {
    async start(paint) {
      const stored = await chrome.storage.session.get(DRAFT);
      if (stored[DRAFT]?.text || stored[DRAFT]?.trigger) {
        draft = { ...blank(), ...stored[DRAFT] };
        paint();
      }
    },
    render() {
      const { snippets } = MP.store.state();
      return [
        el('p', { class: 'intro' }, t('shortcutsIntro')),
        snippets.length > 0 && el('ul', { class: 'shortcuts' }, snippets.map(item)),
        form(),
      ];
    },
  };
})(globalThis);
