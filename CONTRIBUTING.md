# Contributing

Issues and pull requests are welcome in English, Portuguese or Spanish.

## Something stopped working on muse.ai

The site changes without notice, and this is the most common problem. Open an issue with the text from **About → Copy diagnostics**. It has versions, errors, counts and yes or no answers, no titles and no messages.

If you want to fix it yourself: every selector is in `extension/page/site.js`, and [docs/site.md](docs/site.md) explains each one. Change the stand-in site in `tests/site/site.js` to look like the new page first, see the test fail, and then fix the selector.

## Before a pull request

```sh
npm install
npm run check
npm test
npm run test:browser
```

For something bigger than a fix, open an issue first so nobody works in vain.

## House rules

- **No build and no dependencies inside `extension/`.** Anyone should be able to read what the browser runs.
- **No server.** The extension does not talk to any address other than muse.ai, and there only repeats the page's own usage request.
- **No new permission** without a very good reason, written in the pull request.
- **No HTML strings.** Interface is built with `el()` from `core/dom.js`. `npm run check` refuses `innerHTML` and similar.
- **Titles, messages and cards are untrusted text.** Someone else may have written them.
- **Auto-approve is closed by default.** What it does not know, it leaves for the person. See below.
- **Texts in the three languages.** They are in `extension/_locales`. If you do not speak one of them, say so and someone will help.
- **Do not break who already uses it.** Saved data goes through `core/state.js`. A new field needs a default there.

## A card that should have been approved, or should not

Four files decide it: `core/approval-words.js` has the words, `core/approval-text.js` cuts the text into steps, `core/approval-preview.js` looks for passwords, commands and links in the small print, and `core/approvals.js` has the rules. The examples are in `tests/unit/cards/`:

| File | What is in it |
| --- | --- |
| `looks.mjs` | only look at something. Both options approve all of them |
| `changes.mjs` | everyday changes. "Reading and everyday changes" approves them, "only reading" does not |
| `never.mjs` | deleting, giving access, money, credentials, account, and what is not clear. No option approves them |
| `not-looking.mjs` | seem to only look at something. "Only reading" approves none of them |
| `held.mjs` | harmless, and still left for the person |

Add the card first, with names and numbers replaced, see the test fail and then change the words or the rules. A word that makes more cards wait is easy to accept. For one that approves more cards, think of the worst sentence it could be in, in the three languages, and add that sentence to `never.mjs` or `not-looking.mjs` too.

If a card was approved and should not have been, do not open an issue. That is a [security problem](SECURITY.md).

By contributing you agree that your contribution is under the [MIT license](LICENSE).
