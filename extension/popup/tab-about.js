/* Muse PRO, popup: what this is, who makes it and how to help. */
(function (root) {
  'use strict';

  const MP = root.MusePro;
  const { el, icon, t } = MP.dom;
  const { group, button, link, say, ask, LINKS } = MP.parts;

  /** Only counts and yes or no. No titles, no messages, no account. */
  async function copyDiagnostics() {
    const report = (await ask('diagnostics')) || {
      version: chrome.runtime.getManifest().version,
      browser: navigator.userAgent.match(/(?:Edg|OPR|Chrome)\/[\d.]+/g)?.at(-1) || '',
      language: MP.dom.language(),
      page: 'not reachable',
    };
    await navigator.clipboard.writeText(`\`\`\`json\n${JSON.stringify(report, null, 2)}\n\`\`\``);
    say(t('diagnosticsCopied'));
  }

  MP.tabs.about = {
    render: () => [
      el('section', { class: 'free' },
        icon('heart', 22),
        el('h2', {}, t('freeTitle')),
        el('p', {}, t('freeText')),
        el('a', { class: 'button primary', href: LINKS.source, target: '_blank', rel: 'noreferrer', id: 'source' }, t('seeSource'))),
      group(t('help'),
        el('nav', { class: 'links' },
          link(t('reportProblem'), LINKS.issues, 'bell'),
          link(t('allChanges'), LINKS.changes, 'bolt'),
          link(t('privacy'), LINKS.privacy, 'shield'),
          link(t('rate'), LINKS.store, 'heart')),
        el('div', { class: 'actions' }, button(t('copyDiagnostics'), copyDiagnostics, { name: 'copy', id: 'diagnostics' })),
        el('p', { class: 'muted' }, t('diagnosticsHelp'))),
      group('CorpPane',
        el('p', { class: 'muted' }, t('corppaneText')),
        el('nav', { class: 'links' }, link('corppane.com', LINKS.corppane, 'external'))),
      el('p', { class: 'legal' }, t('legal')),
    ],
  };
})(globalThis);
