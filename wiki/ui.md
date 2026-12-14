# UI standard

_Cap: 80 lines._

What every screen follows where the code cannot say why. Text: [ui-writing](ui-writing.md).

## Standards

- Phone first. (user)
- When sources disagree: the user, this page and `decisions` win; then the design (`docs/design/README.md`); then the taste of calm, dense, fast work tools; then WCAG 2.2 AA. (user)
- Match the design's look; improve on it only where clearly better, and say so; a settled choice stays until the user approves changing it, even where the design differs. (user)

## Feedback and editing

- Undo in a toast where a change leaves its old state off screen, or comes from a gesture, a tick or a bulk action; a plain field edit shows none; `undoToasts` decides; Ctrl+Z undoes any change. (user)
- Act at once and offer Undo. Confirm only before a loss Undo cannot restore or the user cannot see coming. (user)
- Errors show at the field; the client checks only what the server cannot. (user)
- Toasts sit at the bottom center of the window, not of the main panel. (user)
- Press the thing to edit it: a value saves in place, with no Save button. (user) The exceptions are Dashboard Edit mode (decisions-dashboard D92) and a repeating Block's panel (decisions-calendar D95).
- New opens the record's full page as a draft, never a create dialog; Tasks also have a one-line add row. (user, 2026-12-06)

## Containers

- Fit the container to the content: in place, then a menu or popover, then a sheet, then a page.
- Every dialog but a confirmation is a `ResponsiveDialog`; views push; an overlay on an overlay is not recommended. (user)
- No dead ends: a picker can add to its set or leads where you can, and every view has a way back. (user)
- On a phone Back closes the top sheet, question, view, picker or menu first (`useBackCloses`).
- The phone keyboard opens only when typing is the task.
- A phone sheet keeps its height within a page (`held-height.ts`), so a control never jumps from under the finger; a page turn resizes it.

## Rows and values

- Rows never wrap: table, list and editor rows are one line; text truncates, options collapse to "+N". (user)
- A name does wrap in a phone dialog title or picker row, and in Details, since a cut name cannot be read on touch.
- Data never disappears without notice: hidden board columns are counted, and table columns never hide by width. (user)
- A "+N" in a row is not a control: the row is a link.
- Options show as plain text unless the list's Color switch is on (Stages always); color shows as a dot. (user)
- Rows reorder by drag. (user)
- A list never filters by something its editor is not showing.

## Look

- Page bar: only the primary button is filled, with a label from `sm` up and icon only below; the Search or Create bar has the field look; other controls are bordered icon buttons; no floating button. Order: title, then at the end the bar, page controls, bell; with no room for the bar, page controls, icon, bell. The title truncates only once the bar is at its narrowest. (user, 2026-12-07)
- The default accent is Neutral: white in dark, near-black in light; not the design's purple. (user)
- Motion stays calm, never jumpy. (user) Floating surfaces fade and move a little, with no zoom. Nothing moves on press.
- A few fixed choices are a segmented control; more go in a menu. (user)
- On a phone a big button or switch alone in its row fills it, not one side. (user) Side-by-side buttons share it equally; a flex row opts in with `data-fill-row`.
- One record layout for every type; Details lists every field, empty ones too. (user)
- Settings and Fields & Lists share one look: section header, then cards of ruled rows; the card holds still and only its content scrolls, on a phone the page. Lost once in a rework. (user)

## Pieces

Screens compose shared pieces and never re-implement them. (user) Find one by name under `apps/web/src/`.

- Use the app piece over the primitive: `ConfirmDialog`, `ResponsiveDialog`, `DataTable`, `IconButton`, `MenuOpener` (every Search or Create opener), `Kbd` (every key cap), `fieldButton` (a button in the field look), `SettingRow` and `SettingField` (a row with its in-place box), a `data-joined` wrapper (buttons joined edge to edge), the undo toast.
- Text inputs take `nativeInput` and a scoped `inputName`, never per field, so autofill stays off. (user)
- Every visual value is a token in `apps/web/src/index.css`; colors a user picks come from Colors. (user)
- A new area that scrolls gets its own attribute in `page-scroller.ts`.
- Pickers: `PickerSurface` and the `PickerMenu` parts; a searchable fixed set of choices: `ChoiceField`. A box with a unit after it: `WithUnit`. Swapped views with Back: `SubViews`. A dialog with typed text: `useDialogDraft`. Focus back after opening from state: `useReturnFocus`. One choice of a set: `ChoicePicker`. A repeat: `RepeatFields`. A number with minus and plus: `Stepper`. A ⋯ menu: `MoreMenu` (Radix DropdownMenu opened on touch-down, so a scroll opened it).
- Today's local day: `useToday`; the clock by the minute: `useMinuteClock`. Deleting records: `useDeleteConfirm`, `lossText`. Date boxes: `DateBox`. One-line text boxes: `LineInput`. A date that is read: `readDate`. Loading: `LoadingBlock`, `SkeletonLines`. Empty: `ListEmpty`, `RecordSectionEmpty`.
- A page's toolbar row under the header (search, tools, New), the Calendar's too: `ToolbarShell`. A heading that folds: `FoldButton`; content cut to a height with Show More: `Fold`. Several fixed choices at once: `SegmentedToggles`. A Palette color: `PaletteSelect`, or `PaletteSurface` opened at an `anchor`.
- A new filter type: a `ListFilter` variant, a `filterKinds` and a `filterUis` entry. A new bulk action: a `BulkAction` in `lists/bulk/registry.ts`.
- Calendar views: `calendar/Calendar.tsx` takes `days` and `items`; the page's Week and Day, the Timeline Widget (`glance`), the Planner (`plan`) and a later Month view use it (decisions-calendar D98).
- A Block panel: `PanelFrame` and the parts in `calendar/panel-parts.tsx`. A docked side panel: `DockedPanel`, `PanelHead`. A day or weekday tab: `DayTab`. A Goal's count line: `GoalCountLine`.
- A Task's tick: `TaskTick`, round so it never reads as the square select box, in a row's `lead` slot. A one-line add on a list: `AddTaskRow` on `useAddLine`.
- A windowed list of day or group bands and rows (Interactions, Archive, Calendar List): `TimelineRows`. A pointer press that may become a drag: `components/press.ts` (Dashboard drag, Calendar grid drag).
- Rows hold their places after a tick or edit until the list loads again, so nothing jumps under the finger: `useKeptPlaces` on lists, `useSteadyOrder` in sheets and panels.
- Dashboard Widgets: a kind file in `dashboard/kinds/` made with `defineWidgetKind`, framed by `WidgetFrame`. Its body uses the shared pieces, never its own: `Loaded` with `WidgetLoading` (loading, error), `WidgetList` and `WidgetRecordRow` (rows, with `WidgetEmpty` when none), `RowActionButton` (row icons).

## Self-check

Check from a screenshot at every width `scripts/ui-check.mjs` runs; code alone misses what the user sees.

1. Side by side with the design screen it reads the same (spacing, weight, density), not only has the same parts. (user)
2. Empty, loading, error, one-item, many-items and long-text states all work.
3. On a phone: press areas a finger tall, or as large as fits without overlapping where the design draws rows tighter (user, 2026-12-12); nothing under the keyboard; toasts reachable over sheets.
4. Focus is visible and in order, and every control is named.
5. Every hint is true of what the screen does now.
6. Every other screen with the same pattern got the same fix.
7. `scripts/ui-check.mjs` passes on the pages you touched, and `scripts/ui-flows.mjs` on the presses you changed, or each hit is reported with its reason.
