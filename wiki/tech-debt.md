# Tech debt

_Cap: 60 lines._

- **Hand edits in generated pieces**: `components/ui/*` is CLI-only and `tokens.test.ts` skips it, so a re-add silently undoes these:
  - `card.tsx` padding bound to a token; `button.tsx` cut to two heights; the Drawer handle styled by position.
  - `tooltip.tsx` opens on focus only with `:focus-visible` and hover; its arrow is dropped.
  - `checkbox.tsx` draws a minus for the mixed state; `field.tsx` lost its checkbox nudge.
  - `LineInput`, `RichTextFrame` and `ColorInput` copy Input, Textarea and Button classes: keep them equal.
  - `hooks/use-mobile.ts` is rewritten onto `useBelow`; `AppShell` offsets the sidebar icon width.
  - `sonner.tsx` reads the theme from `useDocumentTheme`; a re-add brings back its `next-themes` import, which is uninstalled.
- **`LineInput` instead of `<input>`**: Chrome Android shows key and card buttons on every `<input>` (user). Loses native checks.
- **Undo refused by unique keys**: renaming A from "x" and adding a new "x" cannot be undone (409). Fix: deferrable constraints.
- **A record delete can deadlock with an undo** (503, retry works). Fix: the delete locks rows naming it in `lockOrder` (`remove`).
- **A history blocker re-runs navigations made over an open sheet**, losing `resetScroll: false` (`history-layers.ts`).
- **Single-choice picker rows have no `aria-checked`** (`OptionPicker.tsx`).
- **`NumberControl` reads "2,5" as 25**: it is a number input. Fix: a text box with a draft string.
- **Number filter Equals is exact while cells round**: the user has to say which wins (`filterMatcher`).
- **Error toasts stack**: `showErrorToast` does not dismiss the one before.
- **`saveAsNew` does not retry a "View N"** another tab took in the same moment.
- **View menu rows use `disabled` while a write is out**, so focus drops; `PickerAction` should take `aria-disabled`.
- **`removedFrom` counts link rows, not records**, so the bulk delete confirm names no number.
- **Journal labels can name a stale value**: most routes build the label before their locks.
- **Two tabs overwrite each other** on a save of a whole value (notes, an option list). Fix: a version check.
- **`ColumnKeyboardSensor` empties dnd-kit's internal `scrollableAncestors`**: an upgrade can break board keyboard moves.
- **Scripts hard-code the record types**: `TYPES`, `NO_BOARD` and a `notes` branch (`dueNoteId`) in `scripts/ui-check.mjs`, and lists in `scripts/perf/`.
- **One record read per mention**: `MentionView` reads each mentioned record (`useEntity`), so a Note or notes box with many mentions costs that many requests on its page and on `/`. Fix: a batch names route.
- **Settings read twice on `/`, Roles twice on a Note's page**: a second hook mounts after the first answer and refetches (`staleTime` 0, gotchas-web "TanStack"). Fix: `refetchOnMount: false` or a `staleTime` on those reads.
- **Seed day-only dates are UTC midnight** (`dayStart`, `apps/api/src/seed/seed.ts`): west of UTC a "today" Follow-Up or Reminder reads as the evening before. The seed runs in the api container, which has no user zone; the fix needs one (fixed, or a stored setting).
- **The New page drafts "now" from the browser's clock**, so a fast clock saves a planned Interaction (`useDraftStart`).
- **A filter's choice list is not windowed** (`PickerList`): about 1,800 records take 3 s a pick on a phone. Fix: window it (`useListWindow`) under cmdk.
- **A date box's kind lives in its draft text** (`-n`, `+n`, `kindOf`). Fix: a `{ kind, text }` draft (`DateFilter.tsx`).
- **`/` works out Waiting three times**: the bell and `/api/waiting` each run `waitingLoader`, and stage counts run Applications' again; fixed statements, kept so the bell's count stayed. Fix: one read for all three (`apps/api/src/interactions/waiting-list.ts`).
- **"N days" is worded in two places**: `count` in copy and `formatDays` in `day.ts`.
- **The cut route reads every record of the type before cutting** (about 0.8 s at 3,000 Applications, the list page's read), again on each record write while `/` is open. Fix: filter and cut in the database (#101); `apps/api/src/views/cut.ts`.
