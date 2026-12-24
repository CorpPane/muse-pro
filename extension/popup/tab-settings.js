/* Muse PRO, popup: the sidebar, sounds and backup. */
(function (root) {
  'use strict';

  const MP = root.MusePro;
  const { el, t, download } = MP.dom;
  const { group, row, toggle, button, say, isPage, openPage } = MP.parts;

  /** A backup read from a file, waiting for the person to confirm. */
  let waiting = null;
  /** { state, after }: what the backup replaced. Any other change makes it too late to go back. */
  let undo = null;

  const picture = () => MP.state.picture(MP.store.state());

  const view = (name) => toggle(`view-${name}`, MP.store.state().view[name], (value) => MP.store.update((draft) => { draft.view[name] = value; }));
  const sound = (name) => toggle(`sound-${name}`, MP.store.state().sound[name], (value) => MP.store.update((draft) => { draft.sound[name] = value; }));

  const play = (kind) => chrome.runtime.sendMessage({ type: 'muse-pro:sound', kind, volume: MP.store.state().sound.volume }).catch(() => {});

  function soundGroup() {
    const { scope, volume } = MP.store.state().sound;
    const when = el('select', { id: 'sound-scope', on: { change: (event) => MP.store.update((draft) => { draft.sound.scope = event.target.value; }) } },
      ['away', 'always'].map((value) => el('option', { value, selected: value === scope }, t(`scope_${value}`))));
    const level = el('input', {
      type: 'range', id: 'sound-volume', min: 0, max: 1, step: 0.05, value: volume,
      on: {
        change: async (event) => {
          await MP.store.update((draft) => { draft.sound.volume = Number(event.target.value); });
          play('done');
        },
      },
    });
    return group(t('sounds'),
      row(t('soundDone'), sound('done')),
      row(t('soundWaiting'), sound('waiting'), t('soundWaitingHelp')),
      row(t('soundScope'), when),
      row(t('volume'), level));
  }

  function exportBackup() {
    const now = Date.now();
    download(`muse-pro ${MP.base.dayKey(now)}.json`, JSON.stringify(MP.state.toBackup(MP.store.state(), now), null, 2), 'application/json');
    say(t('backupSaved'));
  }

  async function readFile(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    let data = null;
    try {
      if (file.size < 8_000_000) data = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
    } catch {
      // Not JSON. Falls through to the same message.
    }
    waiting = MP.state.fromBackup(data, MP.store.state());
    if (!waiting) say(t('backupInvalid'));
    MP.app.paint();
  }

  async function applyBackup() {
    const state = await MP.store.replaceState(waiting);
    undo = { state, after: picture() };
    waiting = null;
    say(t('backupApplied'));
    MP.app.paint();
  }

  function backupGroup() {
    if (waiting) {
      return group(t('backup'),
        el('p', { class: 'note' }, t('backupConfirm', waiting.folders.length, waiting.snippets.length)),
        el('div', { class: 'actions' },
          button(t('replace'), applyBackup, { kind: 'primary', id: 'backup-apply' }),
          button(t('cancel'), () => { waiting = null; MP.app.paint(); }, { id: 'backup-cancel' })));
    }
    if (undo && undo.after !== picture()) undo = null;
    const picker = el('input', { type: 'file', accept: '.json,application/json', hidden: true, on: { change: readFile } });
    // A file window closes the popup on some systems, so importing happens in a tab.
    const choose = () => (isPage ? picker.click() : openPage('settings'));
    return group(t('backup'),
      el('p', { class: 'muted' }, t('backupHelp')),
      el('div', { class: 'actions' },
        button(t('exportBackup'), exportBackup, { name: 'download', id: 'backup-export' }),
        button(t('importBackup'), choose, { name: 'upload', id: 'backup-import' }),
        undo && button(t('undoImport'), async () => {
          await MP.store.replaceState(undo.state);
          undo = null;
          say(t('importUndone'));
          MP.app.paint();
        }, { id: 'backup-undo' }),
        picker));
  }

  MP.tabs.settings = {
    render: () => [
      group(t('sidebar'),
        row(t('viewTimes'), view('times')),
        row(t('viewTint'), view('tint')),
        row(t('viewChannels'), view('channelsLast'))),
      soundGroup(),
      backupGroup(),
      group('CorpPane',
        row(t('share'), toggle('share', MP.store.state().share, (value) => MP.store.update((draft) => { draft.share = value; })), t('shareHelp'))),
    ],
  };
})(globalThis);
