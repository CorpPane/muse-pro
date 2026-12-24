/* Muse PRO, popup: what may be approved without asking. */
(function (root) {
  'use strict';

  const MP = root.MusePro;
  const { el, icon, t, plural, relative } = MP.dom;
  const { group, row, toggle, button, say } = MP.parts;

  const HOUR = 3_600_000;
  const save = (edit) => MP.store.update((draft) => edit(draft.approvals));

  function endOfDay() {
    const day = new Date();
    day.setHours(24, 0, 0, 0);
    return day.getTime();
  }

  const LENGTHS = { always: () => 0, hour: () => Date.now() + HOUR, hours: () => Date.now() + 4 * HOUR, day: endOfDay };

  function status(settings, now) {
    if (!MP.approvals.isActive(settings, now)) return t('approvalsOff');
    return settings.until ? t('approvalsUntil', MP.dom.moment(settings.until)) : t('approvalsOn');
  }

  function choice(value, settings) {
    return el('label', { class: 'choice' },
      el('input', { type: 'radio', name: 'mode', id: `mode-${value}`, value, checked: settings.mode === value, on: { change: () => save((a) => { a.mode = value; }) } }),
      el('span', {}, el('strong', {}, t(`mode_${value}`)), el('small', {}, t(`mode_${value}_help`))));
  }

  function lengthField(settings, now) {
    const chosen = settings.until > now ? 'kept' : 'always';
    return el('select', {
      id: 'length',
      on: { change: (event) => LENGTHS[event.target.value] && save((a) => { a.until = LENGTHS[event.target.value](); }) },
    },
    settings.until > now && el('option', { value: 'kept', selected: chosen === 'kept' }, t('approvalsUntil', MP.dom.moment(settings.until))),
    Object.keys(LENGTHS).map((key) => el('option', { value: key, selected: chosen === key }, t(`length_${key}`))));
  }

  function neverField(settings) {
    const field = el('input', {
      type: 'text', id: 'never', value: settings.never.join(', '), placeholder: t('neverHint'), autocomplete: 'off',
      on: {
        // A click outside closes the popup without a "change" event.
        input: (event) => save((a) => { a.never = event.target.value.split(/[,;\n]/); }),
        change: () => say(t('saved')),
      },
    });
    return el('label', { class: 'field', for: 'never' }, el('span', {}, t('never')), field, el('small', {}, t('neverHelp')));
  }

  function entry(item) {
    const approved = item.outcome === 'approved';
    const reason = approved ? (item.always ? t('entryAlways') : t('entryApproved')) : t(`held_${item.reason}`, item.hit);
    return el('li', { class: approved ? 'entry-ok' : 'entry-held' },
      icon(approved ? 'check' : 'shield', 15),
      el('div', {}, el('span', { class: 'entry-title' }, item.title || t('untitledCard')), el('small', {}, reason)),
      el('time', { datetime: new Date(item.at).toISOString() }, relative(item.at)));
  }

  function activity() {
    const { entries } = MP.store.activity();
    return group(t('activity'),
      el('p', { class: 'activity-top' }, plural('approvedToday', MP.store.approvedToday()),
        entries.length > 0 && button(t('clear'), () => MP.store.clearActivity(), { kind: 'small', id: 'clear-activity' })),
      entries.length ? el('ul', { class: 'entries' }, entries.map(entry)) : el('p', { class: 'muted' }, t('activityEmpty')));
  }

  MP.tabs.approvals = {
    render() {
      const settings = MP.store.state().approvals;
      const now = Date.now();
      const active = MP.approvals.isActive(settings, now);
      const turn = (value) => save((a) => {
        a.enabled = value;
        a.until = 0;
      });
      return [
        group('', row(t('approvals'), toggle('approvals-on', active, turn), status(settings, now))),
        group(t('what'),
          el('div', { class: 'choices', role: 'radiogroup', 'aria-label': t('what') }, choice('read', settings), choice('all', settings)),
          el('p', { class: 'promise' }, icon('shield', 16), el('span', {}, t('promise')))),
        group(t('limits'),
          active && row(t('length'), lengthField(settings, now)),
          neverField(settings)),
        group(t('more'),
          row(t('queue'), toggle('queue', settings.queue, (value) => save((a) => { a.queue = value; })), t('queueHelp')),
          row(t('always'), toggle('always', settings.always, (value) => save((a) => { a.always = value; })), t('alwaysHelp')),
          row(t('approvedSound'), toggle('approved-sound', settings.sound, (value) => save((a) => { a.sound = value; })))),
        activity(),
      ];
    },
  };
})(globalThis);
