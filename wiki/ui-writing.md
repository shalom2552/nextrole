# UI writing

_Kind: current. Cap: 80 lines._

How every string a user sees or hears reads, and where it lives: labels, buttons, descriptions, hints, placeholders, tooltips, empty states, errors, confirms, toasts, server messages, screen reader text. Names of things: [glossary](glossary.md). When to toast or confirm: [ui](ui.md) "Formats".

## Voice

Apple's interface voice, in the user's words: "short, plain and calm, saying what happened, with no 'we' and no jokes." (user, 2026-11-19) A string passes when every line below holds.

- **Short**: every word earns its place; one idea per string. Limits under "Fit".
- **Plain**: everyday words. No code names (kind, several, entity, asc), no jargon, no idioms. The glossary's "UI label" notes say which word shows.
- **Calm**: no jokes, no blame, no exclamation marks. Never "please", "sorry", "oops", "successfully", "invalid", or "Error" as a title.
- **Says what happened**: a result in the past tense ("Field “Founded” deleted"); a failure says what failed, then why, then what to do.
- **No "we"**: the app never speaks as a person. "You" and "your" only where the meaning needs them ("Animations play, even if your device asks for less.").
- **One word per idea**: use the catalog's word before adding one. Delete ends a thing; Remove takes it out of somewhere and it lives on. New opens a blank page or sheet; Add puts a thing into a set, and confirms a New sheet. Choose picks from a menu; Select picks rows. Edit opens several values; Change swaps one. Couldn’t means a try failed; Can’t means it is not allowed.

## Capitals and punctuation

- **Title-style** (user, 2026-11-19: "Use Apple capitals"): buttons, menu items, tabs, segmented choices, field and setting labels, an icon button's name and tooltip, page, section, group, sheet and dialog titles, confirm titles, empty-state and load-error titles, names the app gives (built-in lists, starter fields, lists and options). Capitalize every word but a, an, the, and, but, or, for, nor, as, "to" before a verb, and prepositions of four letters or fewer; the first and last word always ("Sort By", "Mentioned In"); both halves of a hyphenated word ("Built-In", "Full-Time").
- **Sentence-style**: descriptions, hints, placeholders, empty-state bodies, field errors, toasts, confirm bodies, status text, server messages, screen reader announcements.
- Inside sentence-style text a thing's name is an ordinary noun, lowercase ("Keep at least one open stage."). A place in the app keeps the title it shows ("under Colors in Fields & Lists"). A field label and the user's own text appear exactly as given; never lowercase them.
- Descriptions, hints, errors, confirm bodies and server messages end with a period, fragments too ("Animations are off."). Titles, labels, buttons, toasts, placeholders and inline empty text do not. A confirm title ends with "?".
- The user's text inside a sentence or title goes in curly quotes (Delete “Acme Corp”?); no quotes in lists, rows, chips or screen reader names. The app's own words are never quoted, and a field label leading an error is not either ("Priority must be a number.").
- Three or more items take a comma before "and" or "or" ("open, active, won, or lost"); two take none. `list()` in `copy/format.ts` does this.
- Write ’ for every apostrophe, “ ” for quotes, … for progress and cut text. Never ', ", "...", an em dash, "!", a semicolon or "cannot". "&" only inside a name that has it. US spelling ("canceled"). Counts in digits ("3 selected").

## Patterns

| Role | Pattern | Example |
| --- | --- | --- |
| Title | Noun phrase naming the thing | New Field |
| Description | One or two sentences: what it is for, or what changing it does; never repeats the title; left out when the title says enough | The link may be old or mistyped. |
| Hint | Under its field or setting: what the value does, or its format; one sentence | Changes within this time merge into one history entry. 0 turns it off. |
| Placeholder | A format example; "None" for an empty optional picker, "Choose" for a required one; "Search", or "Search or add" where typing adds. Never the label again, never the only label | name@example.com |
| Label | A noun, no colon, no record type spliced in | Allow Multiple |
| Button, menu item | A verb, plus a noun when the verb alone is unclear | Save as View |
| Tooltip | The icon button's action; its screen reader name adds the object when several repeat | Clear (name: Clear Search) |
| Empty state | Title "No <Things>"; one sentence on how they get here; the button that adds. Inline in a card, panel or menu: "No <things>" | No Applications / Applications you add show up here. |
| Field error | What is wrong and the fix, led by the label as shown. Required: "<Label> is required." | Priority must be a number from 1 to 10. |
| Failed action | "Couldn’t <verb the user pressed> <thing>." then the server's reason, composed by `failureMessage` (web `api/client.ts`). The thing: the user's name in quotes, else "the <thing>", or a count. With no answer the reason is the short form ("You’re offline.") | Couldn’t delete “Remote”. |
| Load error | Title "Couldn’t Load <Things>", with Retry | Couldn’t Load Stages |
| Toast | The thing, then what happened, past tense, no period; Undo's reads "Undone: <label>" | Contact “Amit Levi” added |
| Confirm title | "<Verb> <thing>?" naming it | Delete “Acme Corp”? |
| Confirm body | The loss, in full sentences; none when nothing else is lost | Its 2 applications will be deleted too. |
| Confirm button | The title's verb alone. The other button is "Cancel", or "Keep Editing" when leaving unsaved text | Delete |
| Server message | As a field error or a failed action's reason; names things by their UI names, never a code name or key. A refusal names exactly what was wrong (which value, setting or limit), even one only a broken or stale client can cause, so a rare bug can be found from its message; two checks never share one text (user, 2026-11-19) | Unknown view setting “layout”. |
| Stale page | What doesn’t exist or was changed, then "Reload the page." for the thing in hand or "Reload and try again." for one it depends on. Say "doesn’t exist", not "was deleted": the id may never have been made | This list doesn’t exist. Reload the page. |
| Progress | The button's verb, -ing, then … | Adding… |

## Descriptions

- One short description on every section of Fields & Lists and Settings, each Settings group (Appearance, Pipeline), each sheet that adds or edits something, and each setting or field-sheet row whose effect its label does not say. (user, 2026-11-19) This replaces the old rule that a section gets only a title, with a description only when the title cannot say it. (user)
- Record page sections (Details, People, Stage History, Applications, Mentioned In) stay title-only: their rows are the content. (user, 2026-11-19) No description either on a picker, or on a row whose label says it all ("Include Time").
- Said once, where it applies: never again in a tooltip, hint or sibling. A built-in list's sheet uses the list's hint.

## Where text lives

- Every string a user sees or hears is in `packages/shared/src/copy/`, read through `copy` from `@nextrole/shared` by web and api alike. No screen, component, route or store file holds its own text. Data a user stores (field labels, list and option names) is not text. Which file holds what: the header of `copy/index.ts`.
- Two places outside the catalog name the app before any code runs, and stay as they are: the `<title>` in `apps/web/index.html` and the web manifest in `apps/web/vite.config.ts`.
- A thing's name is written once in `copy/terms.ts`, with its title form and sentence form both spelled out; strings build from it, so a rename is one edit there plus the glossary.
- Keys are camelCase, grouped by place, the last part naming the role (`lists.bulk.deleteTitleOne`). A key names the purpose, never the words, and is never renamed. Text with values is a function of typed values; counts, lists and quotes go through `copy/format.ts`.
- To add or change a text: find its key in the file for its place (`copy/index.ts` says which), reword the value, and keep the key. A new text gets a key in that file, or reuses one from `common.ts`. A sentence start built from a name uses `capitalized()`.
- Tests refer to text by key (`copy.common.delete`), never by typed-out words. Fixture data stays literal.
- `packages/shared/src/copy/hard-coded-copy.test.ts` fails `npm run check` on user-facing text in source outside `copy/`, on a test literal equal to catalog text, and on catalog text with a straight quote, "...", a banned word or mark. In tests: two or more words count anywhere; one word counts only where the test reads it off the screen or a server message, and not when the same test file also writes that word as its own fixture. Text passed into a `copy.*` function is the caller's data, never a hit. A literal that must stay typed out, in source or a test, goes in its `allowed` list with the reason.
- Names a fresh install creates (starter fields, their lists and options) are in `copy/starter.ts`. Changing one there reaches new databases only: the dev database gets it on its next reset.

## Fit

Nothing wraps where rows never wrap ([ui](ui.md) "Rows never wrap") and nothing is cut, at 360 px and up. Rules of thumb at 360, counting the app's own words (a user's name may be cut as `ui` allows):

- Button or bulk action 14 characters; tab or segmented choice 8 when five share a row, 12 when three do.
- Page title 22; section, sheet or empty-state title 26; field or setting label 24, no word over 14.
- Placeholder 16; tooltip 24; load-error title 30.
- Description 120, aim for 90; hint, field error and empty-state body 90.
- Toast 70, or 55 with Undo; the words after a quoted name 12. A server reason that can follow "Couldn’t …" in a toast: 50.
- Prove it with `scripts/ui-check.mjs` and a look at 360, 412 and 1440 on every screen whose text changed ([ui](ui.md) "Self-check").
