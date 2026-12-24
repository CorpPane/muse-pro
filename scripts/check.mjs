// Checks what tests do not see: texts, manifest, and the promises we make about
// the code (no remote code, no HTML strings, no network calls, no secrets).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');
const json = (path) => JSON.parse(read(path));
const problems = [];
const wrong = (message) => problems.push(message);

function walk(folder, found = []) {
  for (const name of readdirSync(join(root, folder))) {
    const path = join(folder, name);
    if (statSync(join(root, path)).isDirectory()) walk(path, found);
    else found.push(path);
  }
  return found;
}

const files = walk('extension');
const scripts = files.filter((path) => path.endsWith('.js'));
const manifest = json('extension/manifest.json');

// ------------------------------------------------------------------ manifest

if (manifest.version !== json('package.json').version) wrong('manifest.json and package.json have different versions');
if (!read('CHANGELOG.md').includes(`## ${manifest.version}`)) wrong(`CHANGELOG.md does not mention ${manifest.version}`);
const allowed = { permissions: ['offscreen', 'storage'], host_permissions: ['https://muse.ai/*'] };
for (const [key, expected] of Object.entries(allowed)) {
  if (JSON.stringify([...manifest[key]].sort()) !== JSON.stringify(expected)) {
    wrong(`${key} changed. If that is on purpose, update PRIVACY.md, store/listing.md and this check`);
  }
}
const listed = [
  ...manifest.content_scripts.flatMap((entry) => [...(entry.js || []), ...(entry.css || [])]),
  ...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon),
  manifest.background.service_worker, manifest.action.default_popup,
];
const pages = files.filter((path) => path.endsWith('.html'));
const linked = pages.flatMap((page) => [...read(page).matchAll(/(?:src|href)="([^"#:]+)"/g)].map((match) => join(page, '..', match[1])));
for (const path of [...listed.map((path) => join('extension', path)), ...linked]) {
  if (!existsSync(join(root, path))) wrong(`${path} is used but does not exist`);
}
const used = new Set([...listed.map((path) => join('extension', path)), ...linked]);
for (const path of scripts) if (!used.has(path)) wrong(`${path} is never loaded`);

// --------------------------------------------------------------------- texts

const LANGUAGES = readdirSync(join(root, 'extension/_locales'));
const texts = Object.fromEntries(LANGUAGES.map((name) => [name, json(`extension/_locales/${name}/messages.json`)]));
const base = texts[manifest.default_locale];
const holes = (message) => [...new Set(message.match(/\$\d/g) || [])].sort().join();
for (const [name, table] of Object.entries(texts)) {
  for (const key of Object.keys(base)) {
    if (!table[key]?.message.trim()) wrong(`${name}: "${key}" is missing`);
    else if (holes(table[key].message) !== holes(base[key].message)) wrong(`${name}: "${key}" has different $1, $2...`);
  }
  for (const key of Object.keys(table)) if (!base[key]) wrong(`${name}: "${key}" does not exist in ${manifest.default_locale}`);
  if (table.extensionDescription.message.length > 132) wrong(`${name}: the description has more than 132 characters`);
  if (table.extensionShortName.message.length > 12) wrong(`${name}: the short name has more than 12 characters`);
}

const code = scripts.map(read).join('\n') + read('extension/manifest.json');
const known = new Set(Object.keys(base));
for (const [, key] of code.matchAll(/(?<![\w.])t\(\s*'([\w-]+)'/g)) if (!known.has(key)) wrong(`the text "${key}" is used but was never written`);
for (const [, key] of code.matchAll(/plural\(\s*'([\w-]+)'/g)) {
  for (const form of [`${key}One`, `${key}Many`]) if (!known.has(form)) wrong(`the text "${form}" is used but was never written`);
}
// Keys built from a prefix, such as t(`held_${reason}`), count as used.
const prefixes = [...code.matchAll(/t\(\s*`([\w-]+)\$\{/g)].map((match) => match[1]);
for (const key of known) {
  const plain = key.replace(/(?:One|Many)$/, '');
  const isUsed = [key, plain].some((name) => code.includes(`'${name}'`) || code.includes(`__MSG_${name}__`)) || prefixes.some((prefix) => key.startsWith(prefix));
  if (!isUsed) wrong(`the text "${key}" is never used`);
}

// ------------------------------------------------------------------ promises

const FORBIDDEN = [
  [/\b(?:inner|outer)HTML\b|insertAdjacentHTML|document\.write|DOMParser|createContextualFragment/, 'builds interface from an HTML string'],
  [/\beval\s*\(|\bnew Function\b|setTimeout\s*\(\s*['"`]/, 'runs text as code'],
  [/XMLHttpRequest|WebSocket|EventSource|sendBeacon|\bimportScripts\b|\bimport\s*\(/, 'talks to a server or loads code'],
  [/chrome\.storage\.sync|chrome\.identity|chrome\.cookies|document\.cookie/, 'reads or syncs what it should not'],
];
for (const path of scripts) {
  const text = read(path).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  for (const [pattern, what] of FORBIDDEN) if (pattern.test(text)) wrong(`${path} ${what}`);
  // The bridge watches the page's own requests and can repeat one of them. Nobody else touches the network.
  if (/\bfetch\s*\(|\.fetch\b/.test(text) && path !== join('extension', 'page', 'bridge.js')) wrong(`${path} uses fetch`);
  const syntax = spawnSync(process.execPath, ['--check', join(root, path)], { encoding: 'utf8' });
  if (syntax.status !== 0) wrong(`${path}: ${syntax.stderr.split('\n')[4] || 'syntax error'}`);
}
for (const path of files.filter((name) => /\.(?:css|html)$/.test(name))) {
  if (/@import|url\(\s*['"]?https?:|(?:src|href)="https?:/.test(read(path))) wrong(`${path} loads something from outside`);
}

/** Every text file of the repository, not only the extension. */
const tracked = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
const SECRETS = /-----BEGIN [A-Z ]*PRIVATE KEY|\bgh[pousr]_\w{30,}|\bgithub_pat_\w{30,}|\bsk-[\w-]{24,}|\bAKIA[0-9A-Z]{16}\b|\bAIza[\w-]{35}\b|\bxox[abp]-[\w-]{10,}/;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const PUBLIC_EMAILS = /@(?:example\.com|users\.noreply\.github\.com|nerdofertas\.com)$/;
for (const path of tracked) {
  if (/\.(?:png|zip)$|package-lock\.json$/.test(path)) continue;
  const text = read(path);
  if (SECRETS.test(text)) wrong(`${path} looks like it has a secret`);
  for (const [email] of text.matchAll(EMAIL)) if (!PUBLIC_EMAILS.test(email)) wrong(`${path} has the address ${email}`);
  if (/\/(?:home|srv|Users|var\/lib)\/[a-z]/i.test(text) && path !== relative(root, fileURLToPath(import.meta.url))) wrong(`${path} has a path from someone's computer`);
}

if (problems.length) {
  console.error(problems.map((problem) => `✖ ${problem}`).join('\n'));
  process.exit(1);
}
console.log(`✔ ${scripts.length} scripts, ${known.size} texts in ${LANGUAGES.length} languages, ${tracked.length} files checked`);
