# UI writing

_Kind: current. Cap: 80 lines._

How every string a user sees or hears reads. The strings live in `packages/shared/src/copy/`; how to add one and what `check` refuses: docs/agents/development.md "Text". Names of things: [glossary](glossary.md).

## Voice

Apple's interface voice: "short, plain and calm, saying what happened, with no 'we' and no jokes." (user, 2026-11-19)

- **Short**: one idea per string, every word earning its place.
- **Plain**: everyday words; no code names (kind, several, entity), jargon or idioms.
- **Calm**: no blame or exclamation marks. Never "please", "sorry", "oops", "successfully", "invalid", or "Error" as a title.
- **Says what happened**: a result in the past tense; a failure says what failed, then why, then what to do.
- **No "we"**: "you" and "your" only where the meaning needs them.
- **One word per idea**: Delete ends a thing, Remove takes it out of somewhere. New opens a blank page or sheet, Add puts a thing into a set. Choose picks from a menu, Select picks rows. Edit opens several values, Change swaps one. Couldn’t means a try failed, Can’t means it is not allowed.

## Capitals and punctuation

- Title-style, as Apple does (user, 2026-11-19): buttons, menu items, tabs, labels, tooltips, every title, and names the app gives. Lowercase only a, an, the, and, but, or, for, nor, as, "to" before a verb and prepositions of four letters or fewer; both halves of a hyphenated word are capitalized ("Built-In").
- Sentence-style: descriptions, hints, placeholders, empty-state bodies, errors, toasts, confirm bodies, server messages, screen reader announcements.
- In a sentence a thing's name is an ordinary lowercase noun ("Keep at least one open stage."); a place in the app keeps its title ("under Colors in Fields & Lists"); the user's own text is never changed.
- Descriptions, hints, errors, confirm bodies and server messages end with a period. Titles, labels, buttons, toasts and placeholders do not. A confirm title ends with "?".
- The user's text inside a sentence or title goes in curly quotes (Delete “Acme Corp”?); none in lists, rows or chips.
- Three or more items take a comma before "and" (`list()` in `copy/format.ts`).
- Write ’ “ ” and …; never an em dash, "!", a semicolon or "cannot". Counts in digits.

## Patterns

| Role | Pattern | Example |
| --- | --- | --- |
| Description | What it is for or what changing it does; never repeats the title; left out when the title says enough | The link may be old or mistyped. |
| Hint | One sentence under its field: what the value does, or its format | 0 turns it off. |
| Placeholder | A format example; "None" for an empty optional picker, "Choose" for a required one; never the label again | name@example.com |
| Button, menu item | A verb, plus a noun when the verb alone is unclear | Save as View |
| Tooltip | The icon button's action; its screen reader name adds the object when several repeat | Clear (name: Clear Search) |
| Empty state | Title "No <Things>", one sentence on how they get here, the button that adds | No Applications |
| Field error | What is wrong and the fix, led by the label as shown | Priority must be a number from 1 to 10. |
| Failed action | "Couldn’t <verb pressed> <thing>." then the server's reason (`failureMessage`) | Couldn’t delete “Remote”. |
| Load error | Title "Couldn’t Load <Things>", with Retry | Couldn’t Load Stages |
| Toast | The thing, then what happened; Undo's reads "Undone: <label>" | Contact “Amit Levi” added |
| Confirm | Title "<Verb> <thing>?"; body is the loss in full sentences, none when nothing else is lost; button is the title's verb alone | Delete “Acme Corp”? |
| Server message | Names things by their UI names. A refusal names exactly what was wrong, even one only a broken client can cause, so a rare bug can be found from its message; two checks never share one text (user, 2026-11-19) | Unknown view setting “layout”. |
| Stale page | What doesn’t exist or was changed, then "Reload." Say "doesn’t exist", not "was deleted": the id may never have been made | This list doesn’t exist. Reload. |
| Progress | The button's verb, -ing, then … | Adding… |

## Descriptions

- One short description on every section of Fields & Lists, each sheet that adds or edits something, and each field-sheet row whose label does not say its effect. (user, 2026-11-19)
- None on Settings ([ui](ui.md) "Records and config pages"), on record page sections or on pickers. (user)
- Said once, where it applies: never again in a tooltip, hint or sibling.

## Keys and fit

- A key names the purpose, never the words, and is never renamed.
- A domain name inside a string comes from `terms.ts`; never lowercase one in code.
- Nothing wraps or is cut at 360 px and up, counting the app's own words. Prove it with `scripts/ui-check.mjs` and a look at each screen whose text changed.
- Errors are short: a toast stays at 2 lines, and one that does not fit at 360 is reworded, never cut (user, 2026-11-23). After "Couldn’t move “Interviewing”." a reason has about 35 characters, so server reasons stay that short (as of 2026-11-23).
