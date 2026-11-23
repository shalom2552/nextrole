# UI standard

_Kind: current. Cap: 80 lines._

What every screen follows where the code cannot say why. Builders run the self-check before reporting; briefs point here. Text: [ui-writing](ui-writing.md). Pieces: [ui-catalog](ui-catalog.md). Values: tokens in `apps/web/src/index.css`.

## Standards

- Goal: a native, easy, modern, professional, short feel, on a phone first. (user)
- When sources disagree: the user, this page and `decisions` win; then the design reference (`docs/design/README.md`); then what Linear, Attio and Notion do; then platform practice and WCAG 2.2 AA. (user)
- Match the design's look for every piece; improve on it only where clearly better, and say so. A settled choice stays until the user approves changing it, even where the design differs. Wording in a study, wireframe or brief is a placeholder. (user)

## Feedback

- Toasts: one at a time. Undo is offered only where a change destroys something (deletes, archives, bulk changes, field changes that clear values); Ctrl+Z undoes any change. (user)
- A value saved in place shows itself and toasts nothing, unless it changes something the screen hides.
- Errors show at the field, one wording per error, from shared or api text; the client checks only what the server cannot. (user)
- Act at once and offer Undo. Confirm only before a loss Undo cannot restore or the user cannot see coming (user); bulk delete always asks, since picked rows may be off screen.

## Editing

- Press the thing to edit it: a value is its own control and saves in place, each on its own. No edit mode, no Save button, no "Edit X" button. (user)
- Leaving a page or sheet saves a value still being typed; one that cannot be saved asks first. Every state: docs/agents/development.md "Server data (web)".
- New opens the record's full page as a draft, with no create dialog. (user)
- Data stays on screen: a failed refresh never replaces what is shown, and a failed load never reads as empty or "0". Only a first load that fails shows an error with Retry.

## Containers

- Fit the container to the content: in place, then a menu or popover, then a sheet, then a page. No near-empty page, no title shown twice.
- Every dialog but a confirmation is a `ResponsiveDialog`; views push; never an overlay on an overlay. (user)
- No dead ends: a picker that chooses from a set can add to it or leads to where you can; every view has a way back. (user) Exception: a Stage history entry's Stage picker is pick only, so fixing history cannot make a Stage.
- History: on a phone Back closes the top sheet, pushed view, picker or menu first; desktop overlays take no entry. A setting that only changes what a page shows (list settings, view tabs, section tabs) replaces the entry.
- The phone keyboard opens only when typing is the task.

## Rows and values

- Rows never wrap: table, list and editor rows are one line. Text truncates, options collapse to "+N" (`OverflowList`), a hint repeated per row becomes a column header. (user)
- Rejected: hiding columns by priority as the width shrinks, because data disappears without notice.
- Where a name does wrap: a record's name in a phone dialog title or picker row, and a label or picked value in Details, since a cut name cannot be read on touch.
- A "+N" in a row is not a control: the row is a link, and a control inside it would be a control inside a control.
- Options show as plain text; color only where the list's logic needs it (Stages, Tags), as a dot before the name, not a tinted pill. (user, 2026-11-17)
- Rows reorder by drag, with no up and down buttons: Kanban and the Dashboard need drag anyway. (user) Exception: a board column's menu has Move Left and Move Right, the phone and keyboard path until touch drag (#84). (user, 2026-11-22)

## Look

- A side panel and the main column beside it each scroll on their own. (user, 2026-11-19)
- Page bar: only the primary button is filled with a label, the others are bordered icon buttons, extras fold into a menu; no floating action button. On list pages New sits in the toolbar. (user)
- Dark by default. The accent is white by default, not the design's purple; the user picks it in Settings. (user)
- Everything aligned and one look per kind of thing (user, 2026-11-19). Two control heights: one for bars, toolbars, headers and footers, a smaller one inside rows. On a phone anything shorter than a finger keeps a tap area that tall.
- Controls animate color only, on the shared durations. Floating surfaces fade and move a little, with no zoom. Nothing moves on press.
- A few fixed choices are a segmented control; more go in a menu. (user, 2026-11-16)

## Lists

- Toolbar as the design: tabs and New; search, Filter, Display and the count; chips on their own row. Folding chips into the search row was tried and rejected. (user, 2026-11-16) The count: decisions D79.
- A board with hidden columns says "N columns hidden" ("1 column hidden"; user delegated, 2026-11-23) in the count's place, so cards never disappear without notice (user, 2026-11-22); with every column hidden it says so with Show All, not "no matches".
- On desktop the Table and Kanban switch ends the search row, after the count (user, 2026-11-22: there over the tabs row, a wrapped count is fine); on a phone it is the Display sheet's first row, in words, so saved views keep the tabs row. A fixed view (Pipeline) has no tabs row and no switch: New, then the page menu (Edit Stages), end the search row, so the search box keeps its width at 768; no Add Stage on the board, since Edit Stages is one tap away (user, 2026-11-22). Its search is passing, never a change, so typing never moves the board; Reset and Save end the chips row on desktop (a row of their own with no chips). On a phone, on every list, they take a row of their own only while there are changes (`ListToolbar`).
- The Name column stays in place when the table scrolls sideways. (user, 2026-11-16)
- A list never filters by something its editor is not showing: a box that reads empty or wrong means no filter.
- Any field that picks from a list can group. (user) A date field groups by month. (user delegated, 2026-11-23) Kanban offers only single-option and checkbox fields: a card in two columns cannot be dragged.

## Records and config pages

- One record layout for every type, as the design's Contact and Application pages. Details lists every field, empty ones too. (user, 2026-11-15)
- The facts line holds a type's few most used short values (`recordPage.facts`), the colored one first. A Contact's Email and Phone sit in Details: the cleaner header won over Call one tap away. (user)
- A field type change that clears values previews the loss first. Deleting a field acts at once with Undo; deleting an option in use offers a replacement. (user)
- Settings and Fields & Lists are one family: section header, then groups as cards of ruled rows with the title above. (user, 2026-11-18)
- Settings text is lean: no section or group descriptions, and a hint only when a setting's name and control do not explain it. (user, 2026-11-20)

## Self-check

Check from a screenshot you have looked at, at every width `scripts/ui-check.mjs` runs; code alone misses what the user sees. The misses that reached the user before:

1. Side by side with the design screen it reads the same (spacing, weight, density), not only has the same parts. (user)
2. Every piece is from the catalog and every visual value a token.
3. Empty, loading, error, one-item, many-items and long-text states all work.
4. On a phone: targets a finger tall, nothing under the keyboard, toasts reachable over sheets. Focus is visible and in order, and every control is named.
5. Controls in a row share a center, text in a group shares an edge, and every hint is true of what the screen does now.
6. Every other screen with the same pattern got the same fix.
7. `scripts/ui-check.mjs` passes on the pages you touched (docs/agents/development.md "Browser checks"), or each hit is reported with its reason.
