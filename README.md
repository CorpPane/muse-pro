<img src="assets/icon.svg" width="72" height="72" alt="">

# Muse PRO

Folders, careful auto-approve, weekly usage and prompt shortcuts for [Muse AI](https://muse.ai), the personal AI agent from Meta.
A Chrome extension, **100% free and open source**.

[Chrome Web Store](https://chromewebstore.google.com/detail/lgkojppadnnpccncebnpffhpemgbjpid) · [Leia em português](README.pt-BR.md) · [Privacy](PRIVACY.md) · [What changed](CHANGELOG.md)

<img src="docs/images/folders.png" width="700" alt="The Muse AI sidebar with chats inside colored folders called Work, Clients and Study">

## Free, and nothing else

No paid plan, no account, no license key, no ads and no tracking. The code is under the [MIT license](LICENSE): use it, change it and share it. Your folders, prompts and settings stay in your browser, and the extension talks to no server of ours.

## What it does

**Folders in the sidebar.** Drag chats into colored folders, or use the button on each chat. A folder can fill itself: with the word `invoice`, every chat with a title that has "Invoice" goes in. The rows are still the ones from Muse, so opening, renaming and deleting work as before.

**Auto-approve with a brake.** Muse asks before each action. Muse PRO can answer for you when the request only reads something, or also for everyday changes, such as sending a message. Deleting, giving access, money and account always wait for you. It starts turned off. [How it decides](#how-auto-approve-decides).

**Weekly usage.** How much of the week you have used, whether you are ahead of an even pace, and when it would run out.

**Prompt shortcuts.** Type `/name` in the message box, or press a key. Blanks such as `{{client}}` are asked before inserting, and `{{date}}` fills itself.

**And the small things.** Show only unread chats, the time on every chat, channels at the end of the list, a sound when an answer is ready or a decision is needed, and the open chat saved as Markdown.

| Shortcuts | Usage | Auto-approve |
| --- | --- | --- |
| <img src="docs/images/shortcuts.png" alt="The list of shortcuts above the message box"> | <img src="docs/images/usage.png" alt="Weekly usage with a chart and an estimate"> | <img src="docs/images/activity.png" alt="Two reading requests approved and one payment left for the person"> |

In English, Portuguese and Spanish, with light and dark themes.

## Install

**From the store:** [Muse PRO on the Chrome Web Store](https://chromewebstore.google.com/detail/lgkojppadnnpccncebnpffhpemgbjpid). Every version goes through a review there, so the store can be behind this repository.

**From the code:** there is nothing to build.

1. Download this repository (**Code → Download ZIP**) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and pick the `extension` folder.

It should also work in Edge, Brave and other browsers based on Chromium 120 or newer.

If you use the store version, turn it off before loading this one. To bring your folders along, export a backup in one and import it in the other.

## How auto-approve decides

It reads the words on the card, on your computer, in English, Portuguese and Spanish, and follows one rule: **when in doubt, leave it to you**.

It works with [a list of words it knows](extension/core/approval-words.js), not with a list of words to avoid. "Search the web and book a table" is not only reading, and neither is "search the web and" followed by a verb it has never seen. The notice on the page says why it waited and, when there is one, the word that made it wait.

| The request | Only reading | Reading and everyday changes |
| --- | --- | --- |
| Searches, lists, reads | approves | approves |
| Sends a message, creates, edits, schedules, archives | leaves it | approves |
| Deletes, cancels, shares a file, gives someone access | leaves it | leaves it |
| Pays, buys, subscribes, books a table, transfers | leaves it | leaves it |
| Passwords, codes, keys, account, permissions | leaves it | leaves it |
| Something it does not understand | leaves it | leaves it |
| Has a word you chose | leaves it | leaves it |

Before pressing the button it waits for the card to settle, reads it again and judges it again. If more than 20 requests come within a minute, it turns itself off and tells you. It can only be turned on in the popup, never by something on the page.

This is a filter on text, not a guarantee. A request can be worded in a way that hides what it does. When a mistake would be costly, use "Only reading" or turn it off. If you find a card that should have waited, that is a [security problem](SECURITY.md) and we want to know.

## Permissions

| Permission | Why |
| --- | --- |
| `https://muse.ai/*` | The only site where it runs |
| `storage` | Keeps your folders, shortcuts and settings in this browser |
| `offscreen` | Plays the short sounds |

## For developers

Plain JavaScript and CSS, no dependencies and no build. What is in `extension/` is what the browser runs.

```
extension/
  core/        rules without the page: folders, approvals, usage, shortcuts, storage
  page/        what runs on muse.ai. site.js is the only file with selectors
  popup/       the popup, which is also the settings page
  background/  sound, icon badge and opening the settings
  offscreen/   the sounds, made on the spot
  _locales/    texts in English, Portuguese and Spanish
tests/
  unit/        core/, in Node
  e2e/         the extension in a real Chromium, on a stand-in for muse.ai
```

```sh
npm install
npm run check          # manifest, texts and promises: no remote code, no HTML strings
npm test               # core
npx playwright install chromium
npm run test:browser   # the whole extension
npm run zip            # the package for the store, always byte for byte the same
```

Muse has no public way to extend its page, so a change on the site can break something here. [docs/site.md](docs/site.md) lists everything the extension expects to find. To help, start with [CONTRIBUTING.md](CONTRIBUTING.md).

## Who makes it

The team behind [CorpPane](https://corppane.com), a self-hosted workspace for AI agents. Muse PRO does not need CorpPane. The two have different licenses: this extension is open source under MIT, while CorpPane has public source code and is free for personal and internal use.

Muse PRO is an independent project. It is not affiliated with, sponsored or endorsed by Meta. Muse is a trademark of its owner.
