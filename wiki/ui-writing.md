# UI writing

_Cap: 80 lines._

How every string a user sees or hears reads. Strings live in `packages/shared/src/copy/`, read as `copy`. Banned words and marks: `catalogStyle` in `copy/hard-coded-copy.test.ts`.

## Voice

Apple's interface voice: short, plain and calm, saying what happened. (user)

- Plain words; no code names (kind, several, entity), jargon or idioms.
- Never "Error" as a title.
- A result is in the past tense; a failure says what failed, then why, then what to do.
- Delete ends a thing, Remove takes it out of somewhere.
- New opens a blank page, Add puts a thing into a set.
- Choose picks from a menu, Select picks rows.
- Couldn’t means a try failed, Can’t means not allowed.

## Capitals and punctuation

- Title-style, as Apple does: buttons, menu items, tabs, labels, tooltips, titles, names the app gives. (user)
- Title-style lowercases only articles, short conjunctions, "to" before a verb, and prepositions of four letters or fewer.
- Sentence-style: descriptions, hints, placeholders, errors, toasts, confirm bodies, server messages, announcements.
- In a sentence a thing's name is a lowercase noun ("Keep at least one open stage."); a place keeps its title.
- The user's own text goes in curly quotes inside a sentence or title, none in lists, rows or chips.
- Descriptions, hints, errors and server messages end with a period; titles, labels, buttons and toasts do not.

## Patterns

| Role | Pattern | Example |
| --- | --- | --- |
| Description | What it is for or what changing it does; left out when the title says enough | The link may be old or mistyped. |
| Placeholder | A format example; a short prompt in an empty rich-text box; "None" on an optional picker, "Choose" on a required one | name@example.com |
| Empty state | Title "No <Things>", one sentence on how they get here, the button that adds | No Applications |
| Field error | What is wrong and the fix, led by the label | Priority must be a number from 1 to 10. |
| Failed action | "Couldn’t <verb pressed> <thing>." then the server's reason | Couldn’t delete “Remote”. |
| Load error | Title "Couldn’t Load <Things>", with Retry | Couldn’t Load Stages |
| Toast | The type, then what happened; no name, value or time, but a repeating tick adds "Next on <day>" | Block moved; 3 Tasks done |
| Confirm | Title "<Verb> <thing>?"; body is the loss; button is the verb | Delete “Acme Corp”? |
| Server refusal | Names exactly what was wrong; two checks never share a text (user) | Unknown view setting “layout”. |
| Stale page | "doesn’t exist", not "was deleted", then "Reload." | This list doesn’t exist. Reload. |

## Descriptions

- One short description on every Fields & Lists section and every sheet that adds or edits something. (user)
- None on Settings sections, record page sections or pickers; a Settings row keeps a hint only where its name alone is unclear. (user)
- Said once, where it applies: never again in a tooltip, hint or sibling.

## Fit

- An error toast stays at 2 lines at 360 px; one that does not fit is reworded, never cut. (user)
- So server reasons stay about 35 characters.
