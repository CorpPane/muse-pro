// The core files are classic scripts that attach themselves to globalThis.
for (const name of ['base', 'state', 'folders', 'approval-words', 'approval-text', 'approval-preview', 'approvals', 'quota', 'snippets']) {
  await import(`../../extension/core/${name}.js`);
}
export const MP = globalThis.MusePro;
