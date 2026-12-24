/*
 * Muse PRO: saves the open chat as a Markdown file on this computer.
 */
(function (root) {
  'use strict';

  const MP = (root.MusePro = root.MusePro || {});
  const { t, plural, language, download } = MP.dom;

  function build() {
    const title = MP.site.openTitle() || t('untitledChat');
    const names = { you: t('authorYou'), muse: MP.site.agentName() || t('authorMuse'), '': t('authorUnknown') };
    const { text, count } = MP.markdown.toMarkdown(
      MP.site.messages().map(({ author, element, raw }) => ({
        author: names[author], element, text: raw, isMarkdown: author === 'muse',
      })),
      { title, facts: [`${t('exportedAt')} ${new Date().toLocaleString(language())}`] },
    );
    return { title, text, count };
  }

  function save() {
    const { title, text, count } = build();
    if (!count) return MP.overlay.toast(t('nothingToExport'));
    download(MP.markdown.fileName(title, MP.base.dayKey(Date.now())), text, 'text/markdown');
    MP.overlay.toast(plural('exported', count), { time: 6000 });
  }

  async function copy() {
    const { text, count } = build();
    if (!count) return MP.overlay.toast(t('nothingToExport'));
    try {
      await navigator.clipboard.writeText(text);
      MP.overlay.toast(plural('copied', count), { time: 6000 });
    } catch {
      MP.overlay.toast(t('copyFailed'), { tone: 'warn' });
    }
  }

  MP.exporter = Object.freeze({ save, copy });
})(globalThis);
