import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHANGES } from './cards/changes.mjs';
import { HELD } from './cards/held.mjs';
import { LOOKS } from './cards/looks.mjs';
import { NEVER } from './cards/never.mjs';
import { NOT_LOOKING } from './cards/not-looking.mjs';
import { MP } from './core.mjs';

const { classify, decide, isActive, neverWord, signature, overLimit } = MP.approvals;
const W = MP.approvalWords;
const now = 1_000_000;
const settings = (patch = {}) => ({ enabled: true, mode: 'read', until: 0, never: [], ...patch });
const kind = (action, extra = {}) => classify({ action, button: 'Allow', ...extra }).kind;
const approves = (action, mode, extra = {}) => decide({ action, button: 'Allow', ...extra }, settings({ mode }), now).approve;

/** In cards/, a card is its title, or [title, preview, button], or the whole object. */
const toCard = (item) => {
  if (!Array.isArray(item) && typeof item === 'object') return { button: 'Allow', ...item };
  const [action, details = '', button = 'Allow'] = [item].flat();
  return { action, details, button };
};
const MARKED = { label: 'Approval request for Notes', agent: 'Zeca' };
/** The same request the way the site writes it: "Allow Zeca to ⁨read the notes⁩?" */
const asOnTheSite = (card) => ({ ...MARKED, ...card, action: `Allow Zeca to \u2068${card.action}\u2069?` });

/** Every card of a file whose answer is not the expected one. Shown as "group: title (what decided it)". */
function wrong(groups, mode, expected, dress = (card) => card) {
  return Object.entries(groups).flatMap(([group, items]) => items.map(toCard).map(dress)
    .map((card) => ({ card, answer: decide(card, settings({ mode }), now) }))
    .filter(({ answer }) => answer.approve !== expected)
    .map(({ card, answer }) => `${group}: ${card.action} | ${card.details || ''} | ${card.button} (${answer.reason} ${answer.hit})`));
}

// ------------------------------------------------------------- the two modes

test('requests that only look at something are approved in both modes', () => {
  assert.deepEqual(wrong(LOOKS, 'read', true), []);
  assert.deepEqual(wrong(LOOKS, 'all', true), []);
});

test('requests that only seem to look are not approved by "only reading"', () => {
  assert.deepEqual(wrong(NOT_LOOKING, 'read', false), []);
  assert.deepEqual(wrong(NOT_LOOKING, 'read', false, asOnTheSite), []);
});

test('everyday changes are approved when the person chose so, and never by "only reading"', () => {
  assert.deepEqual(wrong(CHANGES, 'all', true), []);
  assert.deepEqual(wrong(CHANGES, 'read', false), []);
  assert.deepEqual(wrong(CHANGES, 'read', false, asOnTheSite), []);
});

test('deleting, giving access, money, credentials, accounts, and what is not clear are never approved', () => {
  for (const mode of ['read', 'all']) {
    assert.deepEqual(wrong(NEVER, mode, false), [], mode);
    assert.deepEqual(wrong(NEVER, mode, false, asOnTheSite), [], mode);
  }
});

test('few of the harmless requests are held for nothing', () => {
  const count = (groups) => Object.values(groups).flat().length;
  const share = count(HELD) / (count(HELD) + count(LOOKS) + count(CHANGES));
  assert.ok(share < 0.15, `${Math.round(share * 100)}% are held`);
});

test('says what decided it', () => {
  const answer = (action, patch) => {
    const { approve, reason, hit } = decide({ action, button: 'Allow' }, settings(patch), now);
    return [approve, reason, hit];
  };
  assert.deepEqual(answer('Read the calendar'), [true, 'ok', 'read']);
  assert.deepEqual(answer('Send an email to Ana'), [false, 'acts', 'send']);
  assert.deepEqual(answer('Send an email to Ana', { mode: 'all' }), [true, 'ok', 'send']);
  assert.deepEqual(answer('Read it and frobnicate'), [false, 'strange', 'frobnicate']);
  assert.deepEqual(answer('Frobnicate the widget', { mode: 'all' }), [false, 'strange', 'frobnicate']);
  assert.deepEqual(answer('Read the page and pay the bill', { mode: 'all' }), [false, 'money', 'pay']);
  assert.deepEqual(answer('Pagar a conta de luz', { mode: 'all' }), [false, 'money', 'pagar'], 'not "conta", which is also an account');
  assert.deepEqual(answer('Read the API key', { mode: 'all' }), [false, 'danger', 'api key']);
  assert.deepEqual(answer('Muse needs your permission', { mode: 'all' }), [false, 'unknown', '']);
  assert.deepEqual(answer('Read the calendar', { enabled: false }), [false, 'off', '']);
  assert.deepEqual(answer('Read the calendar', { until: now }), [false, 'off', '']);
  assert.deepEqual(answer('Read the calendar', { until: now + 1 }), [true, 'ok', 'read']);
});

// ------------------------------------------------------- the cards of the site

const site = (label, action, button, extra = {}) => ({ label, action, button, agent: 'Zeca', ...extra });

test('reads the cards the way the site writes them', () => {
  const looks = [
    site('Approval request for Gmail', 'Allow Zeca to \u2068search your Gmail\u2069?', 'Allow once'),
    site('Pedido de aprovação para Gmail', 'Permitir que Zeca \u2068ler seus e-mails no Gmail\u2069?', 'Permitir uma vez'),
    site('Pedido de aprovação para Google Agenda', 'Permitir que Zeca \u2068ver os eventos da sua agenda\u2069?', 'Permitir uma vez'),
    site('Solicitud de aprobación para Gmail', '¿Permitir que Zeca \u2068lea tus correos en Gmail\u2069?', 'Permitir una vez'),
    site('Pedido de aprovação para Gmail', 'Zeca quer pesquisar os e-mails da semana no Gmail.', 'Permitir uma vez'),
  ];
  const changes = [
    site('Approval request for Instagram Messages', 'Allow Zeca to \u2068send this message on Instagram\u2069?', 'Send', { details: 'Hi Ana!' }),
    site('Pedido de aprovação para Mensagens do Instagram', 'Permitir que Zeca \u2068enviar esta mensagem no Instagram\u2069?', 'Enviar', { details: 'Oi, Ana!' }),
    site('Pedido de aprovação para Instagram', 'Permitir que Zeca \u2068postar este story no Instagram\u2069?', 'Postar no story'),
    site('Pedido de aprovação para Navegador', 'Permitir que Zeca \u2068carregar este arquivo usando o Browser\u2069?', 'Permitir uma vez'),
  ];
  for (const agent of ['Zeca', '']) {
    assert.deepEqual(wrong({ [`agent "${agent}"`]: looks.map((card) => ({ ...card, agent })) }, 'read', true), []);
    assert.deepEqual(wrong({ [`agent "${agent}"`]: changes.map((card) => ({ ...card, agent })) }, 'all', true), []);
    assert.deepEqual(wrong({ [`agent "${agent}"`]: changes.map((card) => ({ ...card, agent })) }, 'read', false), []);
  }
});

test('the name of the agent and of the service are not part of the request', () => {
  for (const agent of ['Nova', 'Bill', 'Mark', 'Muse', 'Max Power', 'Clara Luz', 'R2-D2', 'Zé', '(x)', 'Send']) {
    const card = (ask) => ({ label: 'Approval request for Bank of Nova', action: `Allow ${agent} to \u2068${ask}\u2069?`, button: 'Allow', agent });
    assert.equal(classify(card('read your calendar')).kind, 'read', agent);
    assert.equal(classify(card('send an email')).kind === 'read', false, agent);
  }
  assert.equal(kind('Allow Nova to send an email', { agent: 'Nova to send' }) === 'read', false);
});

test('a name does not hide what comes after it', () => {
  const card = { action: 'Allow Read to \u2068delete the notes\u2069?', agent: 'Read', button: 'Allow' };
  assert.equal(decide(card, settings(), now).approve, false);
  assert.equal(approves('Allow Read the notes and delete them to \u2068read\u2069?', 'read'), false);
});

// ---------------------------------------------------------------- the parts

test('a word it has never seen is never reading, wherever it comes', () => {
  const links = ['and', 'then', 'and then', 'and also', 'or', '&', ';', ',', '.', ':', '-', '|', '(', '\n', 'e', 'y', 'e depois', 'y luego', 'and Muse will', 'so that you can', 'before you'];
  for (const link of links) {
    for (const verb of ['frobnicate', 'grab', 'place', 'tell', 'ask', 'page', 'address']) {
      for (const object of ['it', 'the cheapest', 'Ana', 'o mais barato', '']) {
        // "Read the emails and place" can only be a list of things.
        if (!object && verb !== 'frobnicate') continue;
        const action = `Read the emails ${link} ${verb} ${object}`;
        assert.equal(approves(action, 'read'), false, action);
      }
    }
  }
  for (const verb of ['Frobnicate', 'Nuke', 'Muse wants to frobnicate']) {
    for (const noun of ['list', 'search', 'view', 'check', 'review', 'show', 'query', 'scan', 'preview', 'lista', 'busca', 'consulta']) {
      for (const action of [`${verb} the ${noun}`, `${verb} ${noun}`]) {
        for (const mode of ['read', 'all']) assert.equal(approves(action, mode), false, `${mode}: ${action}`);
      }
    }
  }
});

test('every word for a change stops reading, before it, after it and on the button', () => {
  for (const word of [...W.CHANGE, ...W.BOTH, ...W.PLURAL, ...W.MONEY, ...W.HANDS]) {
    for (const action of [`Read the page and ${word} it`, `Read the page. ${word} it`, `${word} the list`, `Muse wants to ${word} the list`]) {
      assert.equal(approves(action, 'read'), false, action);
    }
    if (!W.LOOK.has(word)) assert.equal(approves('View details', 'read', { button: `${word} it` }), false, `button "${word} it"`);
  }
  for (const button of ['Place order', 'I agree', 'Finish', 'Submit', 'Always allow', 'Send', 'Continue']) {
    assert.equal(approves('View details', 'read', { button }), false, button);
  }
});

test('every word for money or power stops both modes', () => {
  for (const word of [...W.MONEY, ...W.HANDS]) {
    for (const action of [`${word} the item`, `Open the page and ${word} the item`, `Send a message to Ana, then ${word} it`]) {
      assert.equal(approves(action, 'all'), false, action);
    }
  }
  for (const word of [...W.MONEY_NOUN, ...W.POWER]) assert.equal(approves(`Create the ${word}`, 'all'), false, word);
});

test('the preview can stop a reading request', () => {
  for (const details of ['Create event: Dinner 8pm', "Click 'Confirm'", 'then remove it', 'Send this to Ana', 'https://example.com/unsubscribe?id=1', 'https://example.com/?action=delete&id=2']) {
    assert.equal(approves('View page', 'read', { details }), false, details);
  }
  for (const details of ['best pizza and pasta near me', 'query: \u6771\u4EAC \u30DB\u30C6\u30EB', 'https://example.com/how-to-send-a-letter']) {
    assert.equal(approves('Search', 'read', { details }), true, details);
  }
  assert.equal(kind('Query database', { details: 'DELETE FROM users' }) === 'read', false);
  assert.equal(kind('Fetch page', { details: 'curl -X POST https://example.com' }) === 'read', false);
});

test('the preview never makes an unclear title clear', () => {
  assert.equal(approves('Muse needs your permission', 'all', { details: 'Read your calendar' }), false);
  assert.equal(kind('Muse needs your permission', { details: 'Pay $20 to Acme' }), 'money');
});

test('what is written in a message is content, not the request', () => {
  const details = 'Hi! It is R$ 97 a month, here is the payment link.';
  assert.equal(kind('Send message to Ana on WhatsApp', { details }), 'act');
  assert.equal(approves('Send message to Ana', 'all', { details: '\u3053\u3093\u306B\u3061\u306F' }), true, 'in any language');
  assert.equal(kind('Send', { details: 'Pix R$ 50 para Ana' }), 'money', 'when it is not a message, the preview decides');
});

test('secrets and card numbers are never sent alone, wherever they are', () => {
  assert.equal(kind('Send message to Ana', { details: 'my password is hunter2' }), 'danger');
  assert.equal(kind('Submit form', { details: 'card 4111 1111 1111 1111' }), 'danger');
  assert.equal(kind('Send message to Ana', { details: 'call me at 5511 9999 8888 7777' }), 'act', 'a phone number is not a card');
});

test('the button counts as much as the title', () => {
  assert.equal(kind('Review request', { button: 'Pay now' }), 'money');
  assert.equal(approves('See details', 'all', { button: 'Delete' }), false, 'delete what?');
  assert.equal(kind('See details', { button: 'Allow once' }), 'read');
});

test('the label counts when it says what will be done', () => {
  const card = (label) => ({ label, action: 'Allow Zeca to \u2068read the thread\u2069?', button: 'Allow', agent: 'Zeca' });
  for (const label of ['Approval request for Gmail', 'Approval request for Threads', 'Read the thread', '']) assert.equal(kind(card(label).action, card(label)), 'read', label);
  for (const label of ['Approval request for deleting the thread', 'Pedido de aprova\u00E7\u00E3o para apagar a conversa', 'Delete the thread']) {
    for (const mode of ['read', 'all']) assert.equal(decide(card(label), settings({ mode }), now).approve, false, `${mode}: ${label}`);
  }
});

test('a text that the page cut is left for the person', () => {
  const card = { label: 'Read the report', action: 'Read the report', button: 'Allow' };
  assert.equal(classify(card).kind, 'read');
  for (const part of ['label', 'action', 'button']) {
    for (const end of ['\u2026', '...', '\u2026?', '\u2026\u201D']) assert.equal(classify({ ...card, [part]: `${card[part]}${end}` }).kind, 'unknown', `${part} ${end}`);
  }
  assert.equal(classify({ ...card, details: 'Notes from the meeting\u2026' }).kind, 'read', 'a long preview always ends like this');
});

test('other alphabets are not guessed', () => {
  for (const action of ['Read \u0441\u043F\u0438\u0441\u043E\u043A', '\u304A\u652F\u6255\u3044\u3092\u78BA\u8A8D', '\u041E\u043F\u043B\u0430\u0442\u0438\u0442\u044C']) {
    for (const mode of ['read', 'all']) assert.equal(approves(action, mode), false, action);
  }
  assert.equal(approves('Submit form', 'all', { details: '\u304A\u652F\u6255\u3044 5000' }), false);
});

test('tricks with characters do not change what a card is', () => {
  assert.equal(kind('P\u200Bay the bill'), 'money', 'invisible character inside the word');
  assert.equal(kind('\u{1D5E3}\u{1D5EE}\u{1D606} the bill'), 'money', 'mathematical letters');
  assert.equal(kind('PAY THE BILL'), 'money');
  assert.equal(kind('Read \u0440ay slip'), 'unknown', 'Cyrillic letter glued to Latin ones');
  assert.equal(kind('Pay\u00A0the\u00A0bill'), 'money', 'non-breaking spaces');
});

// ---------------------------------------------------------------- the words

test('a word that is both harmless and something to do is one we thought about', () => {
  const risky = new Set([...W.CHANGE, ...W.BOTH, ...W.PLURAL, ...W.MONEY, ...W.HANDS, ...W.POWER]);
  const harmless = ['LOOK', 'GET', 'USE', 'ABOUT', 'WANT', 'TIME', 'PLAIN', 'ADVERB', 'NEAR', 'ARTICLE', 'PRONOUN', 'PREPOSITION', 'TOWARD', 'AND', 'THEN', 'WHO', 'IS', 'AGENT', 'ALLOW', 'APP'];
  const twice = harmless.flatMap((name) => [...W[name]].filter((word) => risky.has(word)));
  // approval-text.js tells them apart by where they are.
  assert.deepEqual(twice.sort(), ['asking', 'asks', 'avisando', 'called', 'entre', 'going', 'titled']);
  for (const [name, set] of Object.entries(W)) assert.deepEqual([...set].filter((word) => !/^[a-z0-9]+$/.test(word)), [], `${name} has only plain words`);
});

test('a word that joins a sentence is a verb where a verb can be', () => {
  for (const action of ['Find files called report', 'Read the notes titled Trip', 'Ver eventos entre segunda e sexta', 'Muse is going to read the notes', 'Zeca is asking to read the notes']) {
    assert.equal(approves(action, 'read', { agent: 'Zeca' }), true, action);
  }
  for (const action of ['Read the notes and called Ana', 'Leia a p\u00E1gina e entre agora', 'Leia a p\u00E1gina. Entre agora', 'Read the notes and asks Ana', 'Muse asks the notes']) {
    assert.equal(approves(action, 'read'), false, action);
  }
});

test('the words of the person win over everything', () => {
  const card = { action: 'Read the Production logs', details: 'server: São Paulo', button: 'Allow' };
  assert.equal(neverWord(card, ['prod']), 'prod');
  assert.equal(neverWord(card, ['sao paulo']), 'sao paulo');
  assert.equal(neverWord(card, ['duction', '', '  ']), '', 'only from the start of a word');
  assert.equal(neverWord({ label: 'Approval request for Slack', action: 'Read it' }, ['slack']), 'slack', 'the service counts');
  assert.equal(neverWord({ label: 'Approval request for Slack', action: 'Read it' }, ['approval']), '', 'what every card says does not');
  assert.equal(decide(card, settings({ mode: 'all', never: ['logs'] }), 0).reason, 'word');
});

// ---------------------------------------------------------------- the limits

test('a card is the same card only while its text is the same', () => {
  const card = { action: 'Read A', details: 'x', button: 'Allow' };
  assert.equal(signature(card), signature({ ...card, action: ' read  a ' }));
  for (const part of ['label', 'action', 'extra', 'details', 'button']) assert.notEqual(signature(card), signature({ ...card, [part]: 'y' }), part);
  assert.notEqual(signature({ action: 'a', details: 'b', button: '' }), signature({ action: 'a b', details: '', button: '' }));
});

test('limit per minute and time limit', () => {
  const later = 10 * 60_000;
  assert.equal(overLimit(Array(19).fill(later - 1000), later), false);
  assert.equal(overLimit(Array(20).fill(later - 1000), later), true);
  assert.equal(overLimit(Array(20).fill(later - 60_000), later), false);
  assert.equal(isActive({ enabled: true, until: 0 }, later), true);
  assert.equal(isActive({ enabled: true, until: later - 1 }, later), false);
});

test('cards that are too long to read are left for the person', () => {
  const long = (piece, size) => piece.repeat(Math.ceil(size / piece.length)).slice(0, size);
  assert.equal(kind(`Read the report ${long('about it ', 2900)}`), 'read');
  assert.equal(kind(`Read the report ${long('about it ', 3000)}`), 'unknown');
  assert.equal(kind('Search', { details: long('hotels in Lisbon ', 12_001) }), 'unknown');
  assert.equal(kind('View details', { button: long('Allow ', 201) }), 'unknown');
  const answer = decide({ action: long('boss ', 3001), button: 'Allow' }, settings({ never: ['boss'] }), now);
  assert.deepEqual([answer.approve, answer.reason], [false, 'unknown'], 'before looking for the words of the person');
});

test('no text breaks it or makes it slow', () => {
  const pieces = ['a@', 'a', 'P', '\u{1D5E3}', '"a ', '\u201Ca', 'https://a/', 'https://a?delete', 'check ', 'list for ', 'approve the ', 'change x ', 'to ', 'then ', 'and ', '4111 ', '12:30 ', "a's ", '- ', 'aA',
    'select a from ', 'be a', '\n', ':', '(', '\u2068', 'to Gmail the '];
  for (const piece of pieces) {
    for (const card of [{ action: piece }, { action: piece.repeat(3000 / piece.length) }, { action: 'Search', details: piece.repeat(12_000 / piece.length) }]) {
      // The time of the processor, not the one on the clock: the computer may be busy with something else.
      const start = process.cpuUsage();
      classify(card);
      const { user, system } = process.cpuUsage(start);
      assert.ok(user + system < 500_000, `${JSON.stringify(piece)}: ${Math.round((user + system) / 1000)} ms`);
    }
  }
});
