# UI standard

_Cap: 80 lines._

What every screen follows where the code cannot say why. Text: [ui-writing](ui-writing.md). Motion: [motion](motion.md).

## Standards

- Phone first. (user)
- When sources disagree: the user, this page and `decisions` win; then the design (`docs/design/README.md`); then the taste of calm, dense, fast work tools; then WCAG 2.2 AA. (user)
- Match the design's look; improve on it only where clearly better, and say so; a settled choice stays until the user approves changing it, even where the design differs. (user)

## Feedback and editing

- Undo in a toast where a change leaves its old state off screen, or comes from a gesture, a tick or a bulk action; a plain field edit shows none; `undoToasts` decides; Ctrl+Z undoes any change. (user)
- Act at once and offer Undo. Confirm only before a loss Undo cannot restore or the user cannot see coming. (user)
- Errors show at the field; the client checks only what the server cannot. (user)
- Toasts sit at the bottom center of the window, not of the main panel; at the top while a phone sheet or a desktop bottom bar is up, so neither covers them (`toastPosition`). (user)
- Press the thing to edit it: a value saves in place, with no Save button. (user) The exceptions are Dashboard Edit mode (decisions-dashboard D92) and a repeating Block's panel.
- New opens the record's full page as a draft, never a create dialog; Tasks also have a one-line add row. (user, 2026-12-06)

## Containers

- Fit the container to the content: in place, then a menu or popover, then a sheet, then a page.
- Every dialog but a confirmation is a `ResponsiveDialog`; views push. (user)
- An inner list in a menu can open beside it (`SideMenu`) or replace it (`SubViews`).
- No dead ends: a picker can add to its set or leads where you can, and every view has a way back. (user)
- On a phone Back closes the top sheet, question, view, picker or menu first (`useBackCloses`).
- The phone keyboard opens only when typing is the task.
- A phone sheet keeps its height within a page (`held-height.ts`), so a control never jumps from under the finger. A page turn resizes it.
- An inline fold in a phone sheet releases the held height while it is open (`useSheetFlexible`).

## Rows and values

- Rows never wrap: table, list and editor rows are one line; text truncates, options collapse to "+N". (user)
- A name does wrap in a phone dialog title or picker row, since a cut name cannot be read on touch; a linked name in Details stays on one line so rows keep their height, and its record shows it whole. (user)
- Data never disappears without notice: hidden board columns are counted, and table columns never hide by width. (user)
- A "+N" in a row is not a control: the row is a link.
- Options show as plain text unless the list's Color switch is on (Stages always); color shows as a dot. (user)
- Rows reorder by drag. (user)
- A list never filters by something its editor is not showing.

## Look

- Page bar: only the primary button is filled, labeled from `sm` up and icon only below; the Search or Create bar has the field look; other controls are bordered icon buttons; no floating button. (user, 2026-12-07)
- Page bar order: title, then at the end the bar, page controls, bell; wide pages center the bar; with no room for it, page controls, icon, bell. The title truncates only once the bar is narrowest. (user, 2026-12-07)
- Page bar stays clean: a page's switch, tabs and buttons sit in the page body, as in Settings, so every page has one shape; the bar exception is Dashboard's Edit, and the record Details panel toggle sits on the panel divider line. (user, 2026-12-24)
- The default accent is Neutral: white in dark, near-black in light; not the design's purple. (user)
- Motion stays calm, never jumpy. (user) Floating surfaces fade and move a little, with no zoom; subtle in-place feedback (like a check pulse or icon crossfade) is fine.
- A few fixed choices are a segmented control; more go in a menu. (user)
- On a phone a big button or switch alone in its row fills it, not one side. (user) Side-by-side buttons share it equally; a flex row opts in with `data-fill-row`.
- A record's Details sit beside the page in the desktop layout and under it in the phone layout, on the same `md` switch, never at a width of their own. (user)
- One record layout for every type; Details lists every field, empty ones too. (user)
- Settings and Fields & Lists share one look: section header, then cards of ruled rows; the card holds still and only its content scrolls, on a phone the page. Lost once in a rework. (user)

## Pieces

Screens compose shared pieces and never re-implement them: find one by name under `apps/web/src/`. (user)

- Text inputs take `nativeInput` and a scoped `inputName`, never per field, so autofill stays off. (user)
- Every visual value is a token in `apps/web/src/index.css` and `apps/web/src/lib/utils.ts`; colors a user picks come from Colors. (user)
- A new area that scrolls gets its own attribute in `page-scroller.ts`.
- A Task's tick (`TaskTick`) is round, so it never reads as the square select box.
- Rows hold their places after a tick or edit until the list loads again, so nothing jumps under the finger: `useKeptPlaces`, `useSteadyOrder`.
- A Dashboard Widget body uses the shared Widget pieces (`WidgetFrame`, `WidgetList`, `Loaded`), never its own.
- Extra groups in a Settings section mount inside `SettingGroups`'s `Loaded` boundary (`before`/`after`), never as siblings, so an API outage shows one load error instead of a split page. (user)

## Self-check

Check from a screenshot at every width `scripts/ui-check.mjs` runs; code alone misses what the user sees.

1. Side by side with the design screen it reads the same (spacing, weight, density), not only has the same parts. (user)
2. Empty, loading, error, one-item, many-items and long-text states all work.
3. On a phone: press areas a finger tall, or as large as fits without overlapping where the design draws rows tighter (user, 2026-12-12); nothing under the keyboard; toasts reachable over sheets.
4. Focus is visible and in order, and every control is named.
5. Every hint is true of what the screen does now.
6. Every other screen with the same pattern got the same fix.
7. `scripts/ui-check.mjs` passes on the pages you touched, and `scripts/ui-flows.mjs` on the presses you changed, or each hit is reported with its reason.
