# Tech debt

_Kind: current. Cap: 60 lines._

- **Hand edits in generated pieces**: `apps/web/src/components/ui/*` is CLI-only and `tokens.test.ts` skips it, so a re-add or CLI update can undo any of these silently. Real fix: shadcn primitives that read theme variables. (2026-11-12)
  - `card.tsx`: its padding variable is bound from a token in `index.css`; breaks if the piece renames it.
  - `LineInput` copies Input's classes; `RichTextFrame` copies the Input and Textarea border; `ColorInput` copies Button's focus and disabled classes. Keep them equal.
  - Sidebar: `AppShell` offsets its icon width, and `hooks/use-mobile.ts` is rewritten onto `useBelow` (gotchas-css "Browsers").
  - `field.tsx`: its nudge for a checkbox or radio was cut; a re-add fails `SegmentedControl.test.tsx`.
  - `tooltip.tsx`: opens on focus only when `:focus-visible` and the device can hover, so focus returned after a tap opens no tip (a re-add fails `IconButton.test.tsx`); the arrow is dropped, and no test fails if it returns.
  - `button.tsx`: sizes cut to the app's two control heights; no test fails on a re-add.
  - `checkbox.tsx`: draws a minus for the mixed state; without it Select All reads empty when some rows are picked.
  - Drawer grab handle: styled by position in `index.css`, no slot.

- **`LineInput` instead of `<input>`**: Chrome Android shows key, card and address buttons on every `<input>` with no opt-out, so one-line fields are a one-row textarea (confirmed on Android, user). Loses native url, email and number checks. Real fix: a native opt-out (`docs/agents/research/chrome-autofill.md`). (2026-11-13)

- **Undo can be refused by unique keys**: undo reverts updates before deleting rows the change inserted, so a change that renamed A from "x" and inserted a new "x" cannot be undone (409, no data lost). Real fix: deferrable constraints, which Drizzle cannot declare, then `SET CONSTRAINTS ALL DEFERRED` in undo (`writeRows`, `apps/api/src/journal/journal.ts`). (2026-11-11)

- **A record delete can deadlock with an undo**: the two lock record rows in different orders, ending in 503 (retry works, nothing lost). Which rows a delete strips is data, read before they are locked. Real fix: the delete locks the rows naming it together with its own row, sorted as `lockOrder` sorts (`remove`, `apps/api/src/entities/store.ts`). (2026-11-16)

- **A history blocker re-runs navigations made over an open sheet**: the router writes history the moment `navigate` runs and a blocker is its only hook before that. Cost: that navigation loses `resetScroll: false`. Real fix: a router hook before history is written (`Layers`, `apps/web/src/components/history-layers.ts`). (2026-11-19)

- **Single-choice picker rows have no `aria-checked`**: only `data-checked`; a screen reader may not hear the choice (`OptionPicker.tsx`). (2026-11-16)

- **A record's number control reads "2,5" as 25**: `NumberControl` is `type="number"`. Needs a text box with a draft string in `InlineField`. (2026-11-16)

- **Number filter Equals is exact, table cells round**: "equals 1.235" misses a stored 1.23456. Needs the user to say which wins (`filterMatcher`). (2026-11-16)

- **Error toasts stack**: `showErrorToast` does not dismiss the toast before it (`apps/web/src/undo/undo.tsx`). (2026-11-16)

- **Picker popovers pass an outside click through**: every picker is a non-modal popover, so clicking a list row with a menu open also opens the record. Real fix: a modal-like outside press for all of them at once. (2026-11-16)

- **`saveAsNew` does not retry a taken "View N"**: another tab taking the name in the same moment shows the name error (`useViews`). (2026-11-16)

- **Display's Columns list is a `div role="group"`, not a `fieldset`**: Chrome neither scrolls nor shrinks a flex `fieldset`'s content (`ColumnsSection.tsx`, at its biome ignore). (2026-11-19)

- **View menu rows use `disabled` while a write is out**: focus drops inside the menu; `PickerAction` should take `aria-disabled` as the Save button does. (2026-11-16)

- **`removedFrom` counts link rows, not records**: a Contact linked to two selected Organizations counts 2, so the bulk delete confirm names no number (`lossText`). (2026-11-19)

- **Journal labels can name a stale value**: most routes build the label before their locks; move them to the label callback Stage history and the bulk writes use. (2026-11-20)

- **Two tabs overwrite each other**: a save of a whole value (notes, an option list) replaces what the other tab saved since. Needs a version check. (2026-11-20)

- **Speed rules have no test**: engineering "Speed" asks for a fixed statement count and a GET count after a write; only the harness reports them. (2026-11-20)

- **`ColumnKeyboardSensor` leans on dnd-kit internals**: it empties `context.current.scrollableAncestors`, which is how the sensor happens to read its scroll ancestors, so a dnd-kit upgrade can break board keyboard moves silently. Real fix needs a public option in dnd-kit to turn off the sensor's ancestor scroll, or our own keyboard sensor; `Kanban.tsx`. (2026-11-22)

- **Scripts hard-code the record type list**: `TYPES` in `scripts/ui-check.mjs` and the type lists in `scripts/perf/api.mjs` and `web.mjs` run in the browser container without the shared package, so a new type is added there by hand. Real fix: read the types from the api or a generated file. (2026-11-23)

- **The New page drafts "now" from the browser's clock**: a browser clock ahead of the server's can save a "now" Interaction as planned. Real fix: send no `occurredAt` while the drafted value is untouched, so the api stamps it (`useDraftStart`, `EntityNewPage.tsx`). (2026-11-23)
- **Default card fields found by starter name**: Source and Referred By show on Pipeline cards by default because `cardSetup` matches a custom field's label to a starter field named in the type's `list.cardFields`; a renamed field drops out of the default, a user field of that name joins it. Real fix: a per-field "Show on Cards" setting beside `showInTable` (a column on `custom_field_definitions`, a field sheet switch, a baseline regen and a dev database reset); offered to the user. `packages/shared/src/lists/cards.ts`. (2026-11-23)
- **A date box's kind lives in its draft text**: `Comparison` drafts are strings, so Ago is `-n`, From Now `+n`, and `kindOf` re-reads the text wherever the kind matters. A bare `-` or `+` is an empty box of that kind, which is why `Comparison` takes a `blank` test: plain truthiness kept it over a typed date on a condition switch. Real fix: a `{ kind, text }` box draft in `Comparison`; `DateFilter.tsx`. (2026-11-23)
- **"N days" is worded in two places**: `count` in copy (filter chips, `copy/lists.ts`) and `formatDays` (Intl units) in `apps/web/src/entities/fields/day.ts`, whose narrow "3d" form copy has no way to say. Real fix: one source with a narrow form. (2026-11-23)
- **Kanban card age follows a minute clock**: `EntityKanban` re-renders every minute (`useMinuteClock().toDateString()`) for a value that changes by the day. `useToday` is not a one-line swap: its day string read through `new Date()` is UTC midnight (gotchas "Lists (shared)"). (2026-11-23)
