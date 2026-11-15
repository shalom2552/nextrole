# UI standard

_Kind: current. Cap: 80 lines._

How every screen is built and reviewed: the standards it follows, the formats its text and feedback take, this app's conventions, and a self-check. Builders run the self-check before reporting; reviewers review against it; briefs point here instead of restating it. Pieces and tokens: [ui-catalog](ui-catalog.md).

## Standards

Follow these; this page does not restate them. Where they disagree, the user and `decisions` win, then the design reference, then the standards.

- **Look and feel**: the design reference (`docs/design/README.md`). Match the look of every piece; improve on it only where clearly better, and say so. Existing decisions stay until the user approves changing them, even where the reference differs. Where it shows nothing, do what Linear, Attio and Notion do. (user)
- **Usability**: Nielsen Norman Group's 10 usability heuristics (https://www.nngroup.com/articles/ten-usability-heuristics/). The lens for every screen and review.
- **Accessibility**: WCAG 2.2 level AA (https://www.w3.org/TR/WCAG22/): contrast, focus, names, target size.
- **Platform patterns**: Apple Human Interface Guidelines (https://developer.apple.com/design/human-interface-guidelines/) and Material Design 3 (https://m3.material.io/) for sheets, menus, toasts, keyboards and touch targets. Phone first.
- **Writing**: Microsoft Writing Style Guide (https://learn.microsoft.com/en-us/style-guide/welcome/) for voice and grammar; Shopify Polaris content guidelines for UI text (actions, toasts, empty states, errors).
- The native, easy, modern, professional, short feel the user wants is what these give together. (user)

## Formats

Each UI text or feedback takes one shape. Wording in a study, wireframe or brief is a placeholder, not copy; final text follows these formats. (user)

- **Labels**: sentence case, short and generic, the words Notion, Airtable and Attio use ("Type", "Select", "Allow multiple", "Show in table"). No record type spliced in: the page or sheet title gives context. Never a code name (kind, several, labeled); the glossary "UI label" notes say which word shows. (user)
- **Buttons and menu items**: a verb, plus a noun when the verb alone is unclear ("Add field", "Delete list"). The confirm button repeats the action ("Delete", not "OK").
- **Hints**: only when the label is not enough; once, on the field or setting it explains (decisions D44). Pages, sections and cards carry a title only (Fields & lists sections add one short description, decisions D68). (user)
- **Toasts**: name the thing and what happened ("Field deleted", `“Founded” is now Text`), never a bare "Saved"; Undo when the change can be undone; quiet changes (a plain switch) need no toast (decisions D57, D71).
- **Errors**: say what is wrong and how to fix it, at the field. One wording per error: shown from `packages/shared` or api text; the client checks only what the server cannot. (user)
- **Confirm dialogs**: only before a loss Undo cannot restore or the user cannot see coming. Title is a question naming the thing ("Delete Location?"); the body says what is lost. A dialog that says nothing is lost should not exist. (user)
- **Empty, error and not-found states**: `EmptyState`: title, one sentence, the action that fills it.
- **Style**: "Couldn't …" not "Could not"; curly quotes around user text; "…" not "..."; "Built-in"; US spelling. Tests do not pin sentences ([engineering](engineering.md) Consistency). (user)
- **Screen specs** (studies, briefs): purpose, the container chosen and why, states, entry and exit, a copy table marked placeholder.

## Conventions

What this app settled where the standards leave a choice.

- **Press the thing to edit it**: a value is its own control (Type, list, name), with no separate "Change X" or "Edit X" button (decisions D69). Values save in place, each on its own; no edit mode (decisions D59). (user)
- **Fit the container to the content**: in place, then a menu or popover, then a sheet (`ResponsiveDialog`), then a page. A page holds a collection, a record or a config area; a small thing on its own page sits mostly empty with its title repeated (decisions D70).
- **No dead ends**: a picker that chooses from a set can also add to it, or leads to where you can; every view has a way back (decisions D71).
- **Undo over confirm**: act at once and offer Undo; confirm only per the format above. Undo stays clickable over an open sheet.
- **Keyboard on phones**: opens only when typing is the task; a sheet opened to look keeps it down (`ResponsiveDialog` `autoFocus={false}`).
- **Rows never wrap**: table rows, stacked list rows and editor rows are one line of one height. Text truncates (full value on hover), option lists collapse to "+N" (`OverflowList`), a hint repeated per row becomes a column header shown once. Widths come from the column, never the content. (user)
- **Page width by page kind** (`Page` `layout`): `collection` (lists, boards, calendars, Dashboard) is wide, `record` fits two field columns, `config` (Fields & lists, Settings) has a `PageNav` rail beside its sections, or an index page when the main panel is narrow (decisions D56). Below `lg` the others are one column (decisions D39). (user)
- **Theme**: dark and light, dark by default. The accent (`--primary`: primary buttons, the app mark, focus rings) is white by default, not the design reference's purple; the user picks it from presets in Settings > Appearance. Density follows the design reference (decisions D54). (user)
- **Same everywhere**: one name per thing across screens; one shared piece per pattern ([ui-catalog](ui-catalog.md)); a fix to a pattern goes to every place that has it.

## Self-check

Answer each yes or no, at phone (390 wide) and desktop (1440 wide), from screenshots you have looked at. A "no" is fixed or reported with the reason.

1. Side by side with the design screen, does it read the same (spacing, weight, density, hints), not only have the same parts?
2. Is every piece from the catalog and every visual value a token?
3. Does the container fit the content: no near-empty page, no title shown twice, no card alone on a page?
4. Can each value be pressed to edit, with no separate Change or Edit button?
5. Does every confirm guard a real loss, and does everything else act at once with Undo?
6. Does every flow continue: pickers can add, every view has a way back?
7. Do labels, buttons, hints, toasts and errors follow the formats, worded the same as elsewhere in the app?
8. Are empty, loading, error, one-item, many-items and long-text states all handled?
9. On a phone: keyboard only when typing, targets at least 44px, nothing hidden under the keyboard, toasts reachable over sheets?
10. With a keyboard and a screen reader: focus visible and in order, every control named (WCAG 2.2 AA)?
11. Does each heuristic hold, above all visibility of status, user control, consistency and error prevention?
12. Was every other screen with the same pattern checked for the same fix?
