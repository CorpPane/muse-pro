/*
 * Muse PRO: saved prompts, called by /name or by a key combination.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { fold } = MP.base;

  /** Filled in by us. Any other {{name}} is asked before inserting. */
  const AUTOMATIC = Object.freeze(['date', 'time', 'weekday', 'chat', 'folder', 'cursor']);
  const FIELD = /\{\{\s*([^\s{}][^{}\n]{0,39}?)\s*\}\}/g;

  /** Is the person typing a /name right before the caret? */
  function typedTrigger(textBeforeCaret) {
    const match = String(textBeforeCaret ?? '').match(/(?:^|[\s\u00A0])\/([\p{L}\p{N}_-]{0,32})$/u);
    return match ? { query: match[1], length: match[1].length + 1 } : null;
  }

  /** Names that start with the query first, then names and texts that contain it. */
  function search(snippets, query) {
    const wanted = fold(query);
    if (!wanted) return [...snippets];
    const score = (snippet) => {
      const name = fold(snippet.trigger);
      if (name.startsWith(wanted)) return 0;
      if (name.includes(wanted)) return 1;
      return fold(snippet.text).includes(wanted) ? 2 : 3;
    };
    return snippets
      .map((snippet, index) => ({ snippet, index, score: score(snippet) }))
      .filter((entry) => entry.score < 3)
      .sort((a, b) => a.score - b.score || a.index - b.index)
      .map((entry) => entry.snippet);
  }

  /** Names of the blanks the person still has to fill in. */
  function blanks(text) {
    const names = [];
    for (const [, name] of String(text).matchAll(FIELD)) {
      if (!AUTOMATIC.includes(name.toLowerCase()) && !names.includes(name)) names.push(name);
    }
    return names;
  }

  /**
   * @param values   answers for the blanks, by name
   * @param context  { now, language, chat, folder }
   * @returns {{text: string, caret: number}} caret is -1 when it goes to the end
   */
  function fill(text, values = {}, context = {}) {
    const now = new Date(context.now ?? Date.now());
    const lang = context.language || 'en';
    const automatic = {
      date: () => now.toLocaleDateString(lang),
      time: () => now.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }),
      weekday: () => now.toLocaleDateString(lang, { weekday: 'long' }),
      chat: () => context.chat || '',
      folder: () => context.folder || '',
    };
    let output = '';
    let caret = -1;
    let from = 0;
    for (const match of String(text).matchAll(FIELD)) {
      const name = match[1];
      const known = name.toLowerCase();
      output += text.slice(from, match.index);
      if (known === 'cursor') caret = caret < 0 ? output.length : caret;
      else output += automatic[known] ? automatic[known]() : String(values[name] ?? '');
      from = match.index + match[0].length;
    }
    return { text: output + text.slice(from), caret };
  }

  const NAMED = { ' ': 'Space', '+': 'Plus' };

  /** "Ctrl+Shift+K". Uses the physical key, so Alt+1 is Alt+1 on a Mac too. */
  function combo(event) {
    const { code = '', key = '' } = event;
    if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'Dead', 'Process', ''].includes(key) && !/^(?:Digit|Key)/.test(code)) {
      return '';
    }
    const physical = /^(?:Digit|Key)(.)$/.exec(code);
    const name = physical ? physical[1] : NAMED[key] || (key.length === 1 ? key.toUpperCase() : key);
    const parts = [];
    if (event.ctrlKey) parts.push('Ctrl');
    if (event.metaKey) parts.push('Cmd');
    if (event.altKey) parts.push('Alt');
    if (event.shiftKey) parts.push('Shift');
    return [...parts, name].join('+');
  }

  /** The same press, the way version 2 saved it: by the character it writes. */
  function typedCombo({ ctrlKey, metaKey, altKey, shiftKey, key }) {
    return combo({ ctrlKey, metaKey, altKey, shiftKey, key });
  }

  /** A shortcut needs Ctrl, Cmd or Alt, otherwise it would fire while typing. */
  function isUsableCombo(text) {
    return /^(?:(?:Ctrl|Cmd|Alt|Shift)\+)+[^+]+$/.test(text) && /(?:Ctrl|Cmd|Alt)\+/.test(text);
  }

  function byCombo(snippets, text) {
    if (!text) return null;
    return snippets.find((snippet) => snippet.hotkey && snippet.hotkey.toLowerCase() === text.toLowerCase()) || null;
  }

  MP.snippets = Object.freeze({ AUTOMATIC, typedTrigger, search, blanks, fill, combo, typedCombo, isUsableCombo, byCombo });
})(globalThis);
