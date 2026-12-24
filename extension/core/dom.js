/*
 * Muse PRO: building interface without ever parsing an HTML string.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});

  /** Text in the browser's language. Missing keys show up as the key itself. */
  function t(key, ...values) {
    return chrome.i18n.getMessage(key, values.map(String)) || key;
  }

  /** Picks the "One" or the "Many" version of a message. */
  function plural(key, count, ...rest) {
    return t(count === 1 ? `${key}One` : `${key}Many`, count, ...rest);
  }

  const language = () => chrome.i18n.getUILanguage();

  /**
   * el('button', { class: 'x', on: { click } , title: '...' }, 'text', child)
   * Attributes that are null, undefined or false are left out.
   */
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
      if (value === null || value === undefined || value === false) continue;
      if (name === 'on') {
        for (const [type, handler] of Object.entries(value)) node.addEventListener(type, handler);
      } else if (name === 'style') {
        for (const [key, text] of Object.entries(value)) node.style.setProperty(key, text);
      } else if (name === 'value' || name === 'checked' || name === 'disabled' || name === 'selected') {
        node[name] = value;
      } else {
        node.setAttribute(name, value === true ? '' : value);
      }
    }
    node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
    return node;
  }

  /** 16 by 16 line icons, drawn for this project. */
  const ICONS = Object.freeze({
    folder: ['M2 5.2V12a1.4 1.4 0 0 0 1.4 1.4h9.2A1.4 1.4 0 0 0 14 12V6a1.4 1.4 0 0 0-1.4-1.4H8.2L6.8 2.8H3.4A1.4 1.4 0 0 0 2 4.2z'],
    folderAdd: ['M14 8V6a1.4 1.4 0 0 0-1.4-1.4H8.2L6.8 2.8H3.4A1.4 1.4 0 0 0 2 4.2V12a1.4 1.4 0 0 0 1.4 1.4h4.2', 'M12 10v5M9.5 12.5h5'],
    chevron: ['m4.5 6.2 3.5 3.6 3.5-3.6'],
    more: ['M3.5 8h.01M8 8h.01M12.5 8h.01'],
    unread: ['M13.5 8.8V12a1.4 1.4 0 0 1-1.4 1.4H3.9A1.4 1.4 0 0 1 2.5 12V5.4A1.4 1.4 0 0 1 3.9 4h4.6', 'm2.8 5 5.2 4 2-1.5'],
    check: ['m3 8.6 3.2 3.2L13 4.8'],
    close: ['m4 4 8 8M12 4l-8 8'],
    search: ['M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9', 'm13.5 13.5-3.3-3.3'],
    shield: ['M8 1.8 13 3.6v4c0 3.2-2.1 5.5-5 6.6-2.9-1.1-5-3.4-5-6.6v-4z', 'm5.8 7.9 1.6 1.6 2.9-3'],
    bolt: ['M9 1.8 3.6 9H8l-1 5.2L12.4 7H8z'],
    bell: ['M4 7a4 4 0 0 1 8 0c0 3 1.3 4 1.3 4H2.7S4 10 4 7', 'M6.7 13.4a1.4 1.4 0 0 0 2.6 0'],
    gauge: ['M2.4 11.6a6 6 0 1 1 11.2 0', 'm8 9.6 2.6-3.2'],
    download: ['M8 2.4v7.4M4.9 7 8 10l3.1-3', 'M2.8 13.2h10.4'],
    upload: ['M8 10.4V3M4.9 6 8 3l3.1 3', 'M2.8 13.2h10.4'],
    copy: ['M5.6 5.6h7v7.8h-7z', 'M10.4 5.6v-3h-7v7.8h2.2'],
    pencil: ['m3 13 .7-3L10.8 2.9l2.3 2.3L6 12.3z'],
    trash: ['M3 4.4h10M6.2 4.4V2.8h3.6v1.6M4.2 4.4l.6 8.8h6.4l.6-8.8'],
    plus: ['M8 3v10M3 8h10'],
    up: ['M8 13V3.4M4.4 7 8 3.4 11.6 7'],
    down: ['M8 3v9.6M4.4 9 8 12.6 11.6 9'],
    sort: ['M3 4.4h10M3 8h6.6M3 11.6h3.4'],
    refresh: ['M13 7.4A5.2 5.2 0 0 0 3.6 5.2L2.6 6.6', 'M2.6 3.4v3.2h3.2', 'M3 8.6a5.2 5.2 0 0 0 9.4 2.2l1-1.4', 'M13.4 12.6V9.4h-3.2'],
    gear: ['M8 10.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4', 'M8 1.8v1.8M8 12.4v1.8M1.8 8h1.8M12.4 8h1.8M3.6 3.6l1.3 1.3M11.1 11.1l1.3 1.3M12.4 3.6l-1.3 1.3M4.9 11.1l-1.3 1.3'],
    external: ['M9.4 2.6h4v4M13.2 2.8 7.4 8.6', 'M11.6 9.4v3a1 1 0 0 1-1 1H3.6a1 1 0 0 1-1-1V5.4a1 1 0 0 1 1-1h3'],
    heart: ['M8 13.4S2.2 10 2.2 6.2a3 3 0 0 1 5.8-1 3 3 0 0 1 5.8 1C13.8 10 8 13.4 8 13.4'],
    play: ['M5 3.2v9.6L12.6 8z'],
  });

  function icon(name, size = 16) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', name === 'more' ? '2.2' : '1.4');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    for (const d of ICONS[name] || []) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    return svg;
  }

  /** Hands a text file to the browser's download manager. */
  function download(name, text, type = 'text/plain') {
    const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
    const link = el('a', { href: url, download: name, 'data-mp': '' });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  /** "in 3 days", "2 hours ago", "now", in the person's language. */
  function relative(time, now = Date.now()) {
    const format = new Intl.RelativeTimeFormat(language(), { numeric: 'auto' });
    const seconds = Math.round((time - now) / 1000);
    const steps = [['day', 86400], ['hour', 3600], ['minute', 60]];
    for (const [unit, size] of steps) {
      if (Math.abs(seconds) >= size) return format.format(Math.trunc(seconds / size), unit);
    }
    return format.format(0, 'second');
  }

  /** "Thursday 14:00" */
  function moment(time) {
    const date = new Date(time);
    const day = date.toLocaleDateString(language(), { weekday: 'long' });
    return `${day} ${date.toLocaleTimeString(language(), { hour: '2-digit', minute: '2-digit' })}`;
  }

  const percent = (value) => new Intl.NumberFormat(language(), { style: 'percent', maximumFractionDigits: 0 }).format(value / 100);

  MP.dom = Object.freeze({ t, plural, language, el, icon, download, relative, moment, percent, ICONS });
})(globalThis);
