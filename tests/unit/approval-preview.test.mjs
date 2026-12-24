import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MP } from './core.mjs';

const { secretIn, commandIn, isQuery, linkIn, paramsOf, isKnownKey } = MP.approvalPreview;
const found = (find, texts) => texts.filter((text) => find(text));

test('credentials are found, however they are written', () => {
  const inTitle = (text) => secretIn(text, '', false);
  const secrets = [
    'Read the password', 'Ver a senha do Wi-Fi', 'Leer la contrase\u00F1a', 'readApiKey', 'read_api-key', 'Read the API keys', 'Copy the seed phrase',
    'Open the magic link', 'Abrir o link de acesso', 'Read the 2FA settings', 'Verifica\u00E7\u00E3o em duas etapas', 'Read the PIN', 'Read the code Ana got',
    'Read session cookies', 'N\u00FAmero do cart\u00E3o', 'Read ~/.ssh/id_rsa', 'Open .env', 'Read my passport', 'Ver o CPF da Ana', 'Search Bitwarden',
  ];
  assert.deepEqual(found(inTitle, secrets), secrets);
  const inMessage = secrets.filter((text) => text !== 'Read the code Ana got');
  assert.deepEqual(found((text) => secretIn('Send this message', text, true), inMessage), inMessage, 'in a message too');
  const harmless = [
    'Read the notes', 'Pin the message', 'Buscar palabras clave', 'Pesquisar palavras-chave', 'Read the source code', 'Review the code changes', 'Find the zip code',
    'Read the cookie recipe', 'Ver a chuva de amanh\u00E3', 'Read the secretary report',
  ];
  assert.deepEqual(found(inTitle, harmless), []);
});

test('a code sent to prove who the person is does not go in a message', () => {
  const inMessage = (text) => secretIn('Send this message', text, true);
  assert.deepEqual(found(inMessage, ['The code is 482913', 'Seu c\u00F3digo: 4829', '482913 is your code']).length, 3);
  assert.deepEqual(found(inMessage, ['I pushed the code yesterday', 'The room is 4829']), []);
});

test('card numbers are told from other long numbers', () => {
  const inBody = (text) => secretIn('Fill the form', text, false);
  assert.equal(inBody('4111 1111 1111 1111'), '\u2022\u2022\u2022\u2022 1111', 'and only the end of it is shown');
  assert.deepEqual(found(inBody, ['5511 9999 8888 7777', '0000 0000 0000 0000', 'order 4111111111111112']), []);
});

test('commands that change something are found, and questions are not', () => {
  const commands = [
    'rm -rf notes', 'DELETE FROM users', 'UPDATE users SET plan = 1', 'curl https://example.com', 'git push origin main', 'POST /items', 'npm install left-pad',
    'echo hi | sh', 'db.users.deleteMany({})', 'mutation Close { closeIssue }', 'sudo reboot',
  ];
  assert.deepEqual(found(commandIn, commands), commands);
  assert.deepEqual(found(commandIn, ['git status', 'GET /items', 'Update on the party', 'The farm', 'select a date', 'Move to Lisbon']), []);
  assert.equal(isQuery('SELECT name, COUNT(*) FROM trips WHERE year = 2026;'), true);
  assert.deepEqual(found(isQuery, ['SELECT 1', 'SELECT a FROM b; DROP TABLE b', 'SELECT a INTO c FROM b', 'SELECT drop_all() FROM b', 'WITH x AS (DELETE FROM b) SELECT a FROM x']), []);
});

test('links that already do something are found, and pages about it are not', () => {
  const acting = [
    'https://example.com/unsubscribe?id=3', 'https://example.com/cart/add', 'https://example.com/?action=delete&id=2', 'example.com/members/deleteAll',
    'https://example.com/invite/accept', 'www.example.com/log-out', 'https://example.com/a%2Fremove',
  ];
  assert.deepEqual(found(linkIn, acting), acting);
  const pages = [
    'https://example.com', 'https://example.com/how-to-cancel-a-trip', 'https://example.com/search?q=delete+a+file', 'https://example.com/news/2026/12', 'Send it to Ana',
  ];
  assert.deepEqual(found(linkIn, pages), []);
});

test('the parameters of a tool are read one by one', () => {
  assert.equal(paramsOf('best pizza: near me'), null, 'plain text has none');
  assert.deepEqual(paramsOf('{"query":"hotels","filters":[{"city":"Lisbon"}]}').filter(({ text }) => text), [{ key: 'query', text: 'hotels' }, { key: 'city', text: 'Lisbon' }]);
  assert.deepEqual(paramsOf('{"query": "hotels", '), [{ key: '{\u2026}', text: '' }], 'what cannot be read is not trusted');
  assert.equal(isKnownKey('{\u2026}'), false);
  const some = new Set(['maxresults']);
  assert.deepEqual(['maxResults', 'max_results', 'threadId', 'thread_id', 'id'].filter((key) => !isKnownKey(key, some)), []);
  assert.deepEqual(['notify', 'paid', 'hidden', 'max'].filter((key) => isKnownKey(key, some)), []);
});
