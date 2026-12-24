/* Muse PRO: runs before the first paint so the popup opens in the right colors. */
'use strict';

(() => {
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const html = document.documentElement;
  const apply = () => html.setAttribute('data-mp-theme', dark.matches ? 'dark' : 'light');
  apply();
  dark.addEventListener('change', apply);
  html.lang = chrome.i18n.getUILanguage();
  html.toggleAttribute('data-page', new URLSearchParams(location.search).get('view') === 'page');
})();
