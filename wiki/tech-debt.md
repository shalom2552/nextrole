# Tech debt

_Kind: current. Cap: 60 lines._

- **Tokens that cannot fully control a generated piece**: some look values sit inside CLI-only `apps/web/src/components/ui/*` markup that no outside class reaches, so each copy must stay equal to its token by hand; a re-add or CLI update can break any of them silently. Their literal classes are allow-listed in `apps/web/src/lib/tokens.test.ts`. Real fix needs shadcn primitives that read theme variables. (2026-11-12) The couplings:
  - Card padding: `--card-spacing` bound from `--spacing-card` in `index.css`; breaks if `card.tsx` renames the variable.
  - `CardTitle`, `FieldGroup`, `Field`: own size or gap, equal to `text-card-title`, `--spacing-fields`, `--spacing-label`; overridden only where a piece passes the token class.
  - `LineInput`: copies Input's class string.
  - `RichTextFrame`: copies the Input/Textarea border and 16px phone text.
  - Sidebar inset variant: `AppShell` offsets `--sidebar-width-icon` and undoes the collapsed button size; `hooks/use-mobile.ts` is rewritten onto `useBelow` (a re-add brings back the `innerWidth` bug, gotchas).
  - Drawer grab handle: styled by position in `index.css`, no slot.
  - `ColorInput` (`option-lists/ColorInput.tsx`): copies Button's ghost, focus and disabled look onto a wrapper, since a native color input cannot sit in a button; keep equal to `button.tsx`.
  - `Field` (`components/ui/field.tsx`): edited so its 1px nudge reaches only a direct checkbox or radio; the generated selector list reached every radio inside it, making the segmented control and swatches 1px low. A re-add brings it back (`SegmentedControl.test.tsx` fails).
  - `components/ui/tooltip.tsx`: `TooltipTrigger` edited to open on focus only when it is `:focus-visible`, so focus returned after a tap opens no tip (bugs B75); a re-add drops it (`IconButton.test.tsx` fails). `TooltipContent` edited to drop the arrow and stand 4px off its trigger as popovers do (2026-11-19); a re-add brings the arrow back and no test fails.
  - `Button` (`components/ui/button.tsx`): sizes cut to the app's two control heights (`default`, `sm`, `icon`, `icon-sm`, on the control tokens), so TypeScript refuses any other size; shadcn's sizes held pixel heights the tokens could not reach. A re-add brings back its sizes and heights, and no test fails. (2026-11-19)
  - `Checkbox` (`components/ui/checkbox.tsx`): edited to draw a minus for the mixed state (both marks in the markup, shown by state in `index.css`); a re-add draws only the check, so Select all reads empty when some rows are picked.

- **`LineInput` instead of `<input>`**: Chrome Android shows key, card and address buttons on every `<input>` with no native opt-out, so one-line fields and picker search are a one-row textarea; confirmed on Android that it hides them (user). Loses native url, email and number checks; decimal number and date inputs still show the buttons. Real fix: a native opt-out (`docs/agents/research/chrome-autofill.md`). (2026-11-13)

- **Undo can be refused by unique keys**: undo reverts updates before deleting rows the change inserted (foreign keys need that order), so a change that renamed A from "x" and inserted a new "x", or an Option list save that swapped two names, cannot be undone (409, no data lost). Unavoidable because the real fix, deferrable unique and foreign key constraints checked at commit, cannot be declared in Drizzle. Needs: deferrable constraints (Drizzle support or hand-written SQL per constraint), then `SET CONSTRAINTS ALL DEFERRED` in undo. `revert` in `apps/api/src/journal/journal.ts`. (2026-11-11)

- **A record delete can deadlock with an undo**: the delete (one record or a bulk one) locks its own rows in id order, then its dependents in id order, then the rows that name them in other record tables; an undo locks record rows by table name, then id (`lockOrder`, `apps/api/src/db/lock-order.ts`). An undo holding a row that names the record, waiting on the record, while the delete waits on that row, ends in 503 (retry works, nothing lost); an option list save moving values in two types' records looks the same from the code. Not encoded because which rows a delete strips is data, read before they are locked, and new ones can appear until its row is held. Real fix: the delete finds the rows naming it, locks them with its own row sorted as `lockOrder` sorts, then strips what names it once its row is held; or every write that locks rows in two record tables takes `relation_strip` first. A bulk delete (#73) keeps this shape and takes more rows while it waits, so a longer window. `remove` in `apps/api/src/entities/store.ts`. (2026-11-16)

- **Option picker rows show no `aria-checked`**: only `data-checked`, which the accent check styles; a screen reader may not hear the choice (reported once, not confirmed). The filter and sort lists have it. Needs: `aria-checked` on `CommandItem`s in `apps/web/src/option-lists/OptionPicker.tsx`. (2026-11-16)

- **A history blocker re-runs navigations made over an open sheet**: on a phone each open overlay owns a history entry (ui "History"); a push, or a replace that drops the overlays, started from one (a link in a sheet, a nav item in the More sheet) is held by one `history.block` blocker, which steps back over the overlay entries and makes the same navigation again from the page's own entry. Unavoidable: the router writes history the moment `navigate` runs and a blocker is its only hook before that; without it Back from the next page lands on a closed sheet, and a blocker that only waited would keep an index too high by the overlay count, so Back reads as a jump and the leave guard's undo of a blocked Back goes to the wrong entry. Cost: that navigation loses `resetScroll: false` (nothing uses it from a sheet today). Real fix: a router hook before history is written, or overlay entries the router knows of. `Layers` in `apps/web/src/components/history-layers.ts`. (2026-11-19)

- **Record number controls read "2,5" as 25**: `NumberControl` (`entities/fields/controls.tsx`) and a field's min and max boxes (`BoundRow`, `custom-fields/FieldSettings.tsx`) are `type="number"`; the list filter's box reads a comma as the decimal mark. Needs: a text box with a draft string in `InlineField` (a controlled NaN would wipe a typed "-"). (2026-11-16)

- **Number filter Equals is exact, table cells round to 3 decimals**: "equals 1.235" misses a stored 1.23456. Needs the user to say which should win; `matchesFilter` in `packages/shared/src/lists/filters.ts`. (2026-11-16)

- **Hand-typed list URLs read loosely**: `?q=null` reads as empty and `?q=1.50` as "1.5". Left on purpose: values the app writes round-trip; the real fix is a typed search parser. `apps/web/src/lists/use-list-state.ts`. (2026-11-16)

- **Error toasts stack and Undo drops focus**: `showErrorToast` does not dismiss the toast before it (unlike `showToast`), so two failures in a row show two, against ui.md "one at a time"; after Undo in a toast, focus lands on `body`, app-wide. Needs: dismiss first in `showErrorToast`; a focus return for the toast's button (`apps/web/src/undo/undo.tsx`). (2026-11-16)

- **Picker popovers pass an outside click through**: every picker is a non-modal popover (`PickerSurface`, `PalettePicker`), so clicking a list row with a menu open also opens the record. Left as every picker behaves so; the real fix is a modal-like outside press for all of them at once. (2026-11-16)

- **Phone rows show bare values**: after hiding columns a lone number can show without its label (`DataTable` stacked rows). Needs a decision on labeling values in a row; older than saved views. (2026-11-16)

- **`saveAsNew` does not retry a taken "View N"**: another tab taking the same name in the same moment shows the user the name error. Needs a retry with the next free number (`useViews`, `apps/web/src/lists/use-views.ts`). (2026-11-16)

- **Display's Columns list is a `div role="group"`, not a `fieldset`**: Chrome neither scrolls nor shrinks what a `fieldset` holds as a flex item, so the rows ran past the popover; the biome `useSemanticElements` ignore says why. Real fix: Chrome laying out a flex `fieldset`'s content as a `div`'s. `apps/web/src/lists/ColumnsSection.tsx`. (2026-11-19)

- **View menu rows use `disabled` while a write is out**: focus drops inside the menu during Save as new or Delete; the Save button uses `aria-disabled` and keeps it. Needs `PickerAction` to take the same (`apps/web/src/components/picker/PickerMenu.tsx`). (2026-11-16)



- **Bulk set runs `store.update` once per record**: it reuses the single write, so Stage history and its merge rule come free, at about 4 queries a record (500 Stage moves took about 2 s on dev, 2026-11-19); the lock order holds only because every record gets the same values. Real fix: one batched statement that also writes each record's Stage history. `PATCH /api/entities/:slug`, `apps/api/src/entities/routes.ts`. (2026-11-19)

- **`removedFrom` for a set counts link rows, not records**: a Contact linked to both of two selected Organizations counts 2 (pinned in `bulk.test.ts`), so the bulk delete confirm names no number for it (`lossText`, `apps/web/src/entities/loss-text.ts`). Real fix: count distinct records, which needs the user's word on the single count too. (2026-11-19)
