# What we expect to find on muse.ai

Muse has no public way to extend its page. Muse PRO works by looking for certain elements, and this page lists all of them. In the code they are only in [`extension/page/site.js`](../extension/page/site.js), plus the two things that need the page's own JavaScript, in [`extension/page/bridge.js`](../extension/page/bridge.js).

When something stops working, start with **About → Copy diagnostics** in the popup. The names on the right are the ones in it.

Last compared with the real page, signed in, on December 24, 2026.

## Sidebar

| What | How we find it | Diagnostics |
| --- | --- | --- |
| Section with the chats | the `section` around `[data-testid="hatch-chat-compose"]` | `section` |
| Where our buttons go | before that button, inside `.group/nav-section`. Without it, they go on top of the list | `header` |
| A chat | `[data-testid="hatch-thread-row"]` inside the section | `rows` |
| Its title | `span[title]` inside the row | `rowsWithTitle` |
| Its id | React's memory, see below | `rowsWithId` |
| Unread | `[data-testid="hatch-side-chat-unread-indicator"]` inside the row | |
| Open chat | `aria-current="page"`, or the class `bg-fill-secondary-elevated` | |
| Its menu | a button with `aria-haspopup="menu"` | `rowsWithMenu` |
| Time | a direct child `span.text-caption-1`, which the site hides on some rows | |
| The list | the closest element that holds every row | `listDepth` |
| Channels | other sections with `[data-testid="hatch-thread-channel-leading-icon"]` | `channels` |
| Search | an `input` of type search, or with "Search", "Pesquisar" or "Buscar" as placeholder | |

A row is a `div` with `role="button"` and `draggable="false"`, not a link. The main chat is a row too, without a menu and outside the section, so it never goes into a folder.

The rows are never moved or copied. The list becomes a CSS grid and each row gets a line number, with our folder titles on the lines between them. This is why the native menu, renaming and opening keep working. While a chat is being renamed the site replaces its row with another one that has an `input`, and that one is left in place.

## The id of a chat

It is not in the HTML. The bridge starts at the row's React fiber and climbs until it finds a UUID as the key or in the props (`threadId`, `chatId`, `conversationId`, `id`, `thread.id`). It then writes `data-muse-thread-id` on the row. An id that repeats on many rows belongs to something above the list and is ignored.

The bridge also tells when React has taken over the page. The site sends the sidebar ready from the server, and adding things to it before that moment would make React build it again. Until then, or until 8 seconds after everything loaded, nothing is touched.

Without an id, a chat is known by its title. When the id shows up later, the folder follows it.

## Approval cards

| What | How we find it | Diagnostics |
| --- | --- | --- |
| A card | `[data-testid="hatch-inline-approval-card"]`, except background ones | `cards` |
| The service | the `aria-label` of the card: "Approval request for Gmail" | |
| The button that allows | `[data-hatch-approval-primary-action="true"]` | |
| Title | `[data-testid="approval-panel-header"]` | |
| Content, such as the message to send | `[data-testid="hatch-approval-request-preview"]`, with what is in its fields | |
| "Always allow" | an item with this text, in the menu of the card. The menu points to its button with `aria-labelledby` | |
| Collapsed requests | the button `status_approval_expand_click` inside `status_pending_approvals_impression` | `queued` |

The title is written in one of two ways, in the language of the account:

- "Allow Nova to search your Gmail?", with an invisible mark (U+2068) before "search" and another (U+2069) after "Gmail";
- "Nova wants to search your Gmail."

"Nova" is the name the person gave to the agent. It could be any word, so it is taken out before the request is judged. The name comes from the title of the tab, "Chat — Nova".

The menu takes the focus when it opens. After using it, we put the focus and the cursor back where they were.

## Chat

| What | How we find it | Diagnostics |
| --- | --- | --- |
| Message box | a `textarea`, or an element with `contenteditable` | `composer` |
| Writing an answer | a button whose `data-pel-click` ends in `stop_click`, or labeled "Stop", "Parar" or "Detener" | `answering` |
| Messages | `[data-message-id]` | `messages` |
| Who wrote them | `data-message-role`: `user` or `assistant` | `messagesWithAuthor` |

Messages far from the screen are emptied. What stays is a hidden text for screen readers, "Message from Assistant: …", with the Markdown as it was written, and that is what we save.

Text goes into the message box the way typing would: with the native setter in a `textarea`, and with `insertText` or a paste in rich editors. Today the site uses a `textarea`. Lexical, the editor made by Meta, joins lines that are typed at once, so text with several lines is pasted.

## Weekly usage

The page asks for it with a Next.js server action: a `POST` to `/` with the header `next-action`. The answer is `text/x-component`, one JSON value per numbered line. We look for `subscription.usage` with `percentUsed` and `resetsAt`. The bridge reads a copy of the answer and never changes the request.

## Contract with CorpPane Chrome

That extension works alongside this one and relies on a few names. Please keep them:

- `#mg-groups-root` exists while Muse PRO is organizing the sidebar;
- `data-muse-thread-id` on each row;
- `data-corppane-folder` and `data-corppane-folder-id` on each row, only when the person allows it;
- the events `muse-groups:quota-data` and `muse-groups:request-cached-quota` on `window`;
- the names of the fields in the backup file.
