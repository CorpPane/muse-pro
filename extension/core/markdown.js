/*
 * Muse PRO: a chat on the page becomes a Markdown file.
 *
 * toMarkdown() reads the elements already on screen. It only looks at them:
 * no HTML string is ever built or parsed.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});

  const SKIP = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'BUTTON', 'INPUT', 'TEXTAREA', 'SELECT', 'AUDIO', 'VIDEO',
  ]);
  const BLOCK = new Set([
    'P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'FIGURE', 'FIGCAPTION', 'DETAILS',
    'SUMMARY', 'DL', 'DT', 'DD', 'ADDRESS',
  ]);

  const isElement = (node) => node.nodeType === 1;
  /** What a person typed keeps its line breaks on the page, without any tag for them. */
  const keepsLines = (element) => /^(?:pre|break-spaces)/.test(getComputedStyle(element).whiteSpace);
  /** encodeURIComponent leaves parentheses alone, and they would end the link. */
  const percent = (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`;
  const escapeText = (text) => text.replace(/([\\`*_[\]<>])/g, '\\$1');

  function hidden(element) {
    return element.hidden || element.getAttribute('aria-hidden') === 'true'
      || element.classList.contains('sr-only') || element.hasAttribute('data-mp');
  }

  function wrap(text, mark) {
    const inner = text.trim();
    if (!inner) return text;
    const start = text.slice(0, text.length - text.trimStart().length);
    const end = text.slice(text.trimEnd().length);
    return `${start}${mark}${inner}${mark}${end}`;
  }

  /** A fence longer than any run of backticks inside the code. */
  function fence(code) {
    const longest = Math.max(2, ...(code.match(/`+/g) || []).map((run) => run.length));
    return '`'.repeat(longest + 1);
  }

  function inline(node) {
    if (node.nodeType === 3) return escapeText(node.data.replace(keepsLines(node.parentElement) ? /[^\S\n]+/g : /\s+/g, ' '));
    if (!isElement(node)) return '';
    const tag = node.tagName.toUpperCase();
    if (tag === 'BR') return '\n';
    if (SKIP.has(tag) || hidden(node)) return '';
    if (tag === 'IMG') return node.alt ? `![${escapeText(node.alt)}]` : '';
    if (tag === 'CODE' || tag === 'KBD' || tag === 'SAMP') {
      const code = node.textContent;
      if (!code) return '';
      const mark = code.includes('`') ? '``' : '`';
      const pad = mark.length > 1 ? ' ' : '';
      return `${mark}${pad}${code}${pad}${mark}`;
    }
    const text = Array.from(node.childNodes, inline).join('');
    if (tag === 'STRONG' || tag === 'B') return wrap(text, '**');
    if (tag === 'EM' || tag === 'I') return wrap(text, '*');
    if (tag === 'DEL' || tag === 'S') return wrap(text, '~~');
    if (tag === 'A') {
      const href = node.getAttribute('href') || '';
      const label = text.trim();
      if (!label) return '';
      return /^(?:https?:|mailto:)/i.test(href) ? `[${label}](${href.replace(/[()\s]/g, percent)})` : label;
    }
    return text;
  }

  const tidy = (text) => text.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').trim();

  function listLines(element, depth) {
    const ordered = element.tagName.toUpperCase() === 'OL';
    let number = Number(element.getAttribute('start')) || 1;
    const lines = [];
    for (const item of element.children) {
      if (item.tagName.toUpperCase() !== 'LI' || hidden(item)) continue;
      const mark = ordered ? `${number}. ` : '- ';
      const pad = ' '.repeat(mark.length);
      const parts = blocks(item, depth + 1);
      const body = parts.join('\n').split('\n').map((row, i) => (i ? (row ? pad + row : row) : mark + row));
      lines.push(...(parts.length ? body : [mark.trimEnd()]));
      number += 1;
    }
    return lines.join('\n');
  }

  function table(element) {
    const rows = Array.from(element.querySelectorAll('tr'), (row) =>
      Array.from(row.children, (cell) => tidy(inline(cell)).replace(/\n+/g, ' ').replace(/\|/g, '\\|')));
    const width = Math.max(0, ...rows.map((row) => row.length));
    if (!width) return '';
    const text = (row) => `| ${Array.from({ length: width }, (_, i) => row[i] || '').join(' | ')} |`;
    return [text(rows[0]), `|${' --- |'.repeat(width)}`, ...rows.slice(1).map(text)].join('\n');
  }

  function codeBlock(element) {
    const code = (element.querySelector('code') || element).textContent.replace(/\n+$/, '');
    const source = `${element.className} ${element.querySelector('code')?.className || ''}`;
    const language = /language-([\w+#-]+)/.exec(source)?.[1] || '';
    const mark = fence(code);
    return `${mark}${language}\n${code}\n${mark}`;
  }

  /** @returns block-level pieces of Markdown, in order. */
  function blocks(element, depth = 0) {
    const pieces = [];
    let run = '';
    const flush = () => {
      const text = tidy(run);
      if (text) pieces.push(text);
      run = '';
    };
    for (const node of element.childNodes) {
      const tag = isElement(node) ? node.tagName.toUpperCase() : '';
      if (!tag || !(BLOCK.has(tag) || /^(?:H[1-6]|UL|OL|PRE|BLOCKQUOTE|TABLE|HR)$/.test(tag))) {
        // An inline element may still wrap blocks, as in <span><p>...</p></span>.
        const wraps = tag && !SKIP.has(tag) && !hidden(node) && node.querySelector('p, pre, ul, ol, table, blockquote');
        if (!wraps) {
          run += inline(node);
          continue;
        }
      }
      if (hidden(node)) continue;
      flush();
      if (/^H[1-6]$/.test(tag)) {
        // The two first levels belong to the document itself.
        const text = tidy(inline(node)).replace(/\n+/g, ' ');
        if (text) pieces.push(`${'#'.repeat(Math.min(6, Number(tag[1]) + 2))} ${text}`);
      } else if (tag === 'UL' || tag === 'OL') {
        const text = listLines(node, depth);
        if (text) pieces.push(text);
      } else if (tag === 'PRE') {
        pieces.push(codeBlock(node));
      } else if (tag === 'BLOCKQUOTE') {
        const text = blocks(node, depth).join('\n\n');
        if (text) pieces.push(text.split('\n').map((row) => `> ${row}`.trimEnd()).join('\n'));
      } else if (tag === 'TABLE') {
        const text = table(node);
        if (text) pieces.push(text);
      } else if (tag === 'HR') {
        pieces.push('---');
      } else {
        pieces.push(...blocks(node, depth));
      }
    }
    flush();
    return pieces;
  }

  /** The two first levels of title belong to the document. A "#" inside code is not a title. */
  function lowerTitles(source) {
    let open = '';
    return source.split('\n').map((row) => {
      const mark = /^\s*(`{3,}|~{3,})/.exec(row)?.[1] || '';
      if (open) {
        if (mark.startsWith(open) && row.trim() === mark) open = '';
        return row;
      }
      open = mark;
      return row.replace(/^#{1,6}(?=\s)/, (level) => '#'.repeat(Math.min(6, level.length + 2)));
    }).join('\n');
  }

  /**
   * @param messages [{ author, element, text, isMarkdown }]
   *   text: what the page left in the place of a message it emptied
   * @param meta     { title, facts: [string] }
   */
  function toMarkdown(messages, { title, facts = [] }) {
    const parts = [`# ${escapeText(title)}`];
    if (facts.length) parts.push(facts.map((fact) => `- ${fact}`).join('\n'));
    let previous = null;
    let written = 0;
    for (const { author, element, text = '', isMarkdown = false } of messages) {
      const body = blocks(element).join('\n\n') || (isMarkdown ? lowerTitles(text) : escapeText(text));
      if (!body) continue;
      if (author !== previous) parts.push(`## ${author}`);
      previous = author;
      parts.push(body);
      written += 1;
    }
    return { text: `${parts.join('\n\n')}\n`, count: written };
  }

  /** A name every file system accepts. */
  function fileName(title, day) {
    const name = String(title ?? '')
      .replace(/[\\/:*?"<>|\u0000-\u001F]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[. ]+|[. ]+$/g, '')
      .slice(0, 80);
    return `${name || 'muse-chat'} ${day}.md`;
  }

  MP.markdown = Object.freeze({ toMarkdown, blocks, fileName });
})(globalThis);
