# Tech debt

_Cap: 60 lines._

- **Editor library in the startup set**: `fields/values.ts` parses notes with the shared rich-text schema, so Tiptap loads at startup (`editor` chunk). The fix loads notes rules on first use; the user kept it (as of 2026-12-13). (user)
- **Hand edits in generated pieces**: `components/ui/*` is CLI-only and `tokens.test.ts` skips it, so a re-add silently undoes these:
  - `card.tsx` padding bound to a token; `button.tsx` cut to two heights; the Drawer handle styled by position.
  - `tooltip.tsx` opens on focus only with `:focus-visible` and hover; its arrow is dropped.
  - `checkbox.tsx` draws a minus for the mixed state; `field.tsx` lost its checkbox nudge.
  - `LineInput`, `RichTextFrame` and `ColorInput` copy Input, Textarea and Button classes: keep them equal.
  - `hooks/use-mobile.ts` is rewritten onto `useBelow`; `AppShell` offsets the sidebar icon width.
  - `sonner.tsx` reads the theme from `useDocumentTheme`; a re-add brings back its `next-themes` import, which is uninstalled.
  - `sidebar.tsx` reads its chord from the declaration (`sidebarChord`, `matchesChord`); `command.tsx` lost its dialog radius override.
- **`LineInput` instead of `<input>`**: Chrome Android shows key and card buttons on every `<input>` (user). Loses native checks.
- **Undo refused by unique keys**: renaming A from "x" and adding a new "x" cannot be undone (409). Fix: deferrable constraints.
- **A record delete can deadlock with an undo** (503, retry works). Fix: the delete locks rows naming it in `lockOrder` (`remove`).
- **A history blocker re-runs navigations made over an open sheet**, losing `resetScroll: false` (`history-layers.ts`).
- **Number filter Equals is exact while cells round**: the user has to say which wins (`filterMatcher`).
- **Error toasts stack**: `showErrorToast` does not dismiss the one before.
- **`saveAsNew` does not retry a "View N"** another tab took in the same moment.
- **`removedFrom` counts link rows, not records**, so the bulk delete confirm names no number.
- **Journal labels can name a stale value**: most routes build the label before their locks.
- **Two tabs overwrite each other** on a save of a whole value (notes, an option list). Fix: a version check.
- **`ColumnKeyboardSensor` empties dnd-kit's internal `scrollableAncestors`**: an upgrade can break board keyboard moves.
- **Scripts hard-code the record types**: `TYPES`, `NO_BOARD` and a `notes` branch (`dueNote`) in `scripts/ui-check.mjs`, and lists in `scripts/perf/`; the label "Search or Create" in `scripts/ui-check.mjs` and `scripts/perf/web.mjs`.
- **One record read per mention**: `MentionView` reads each mentioned record (`useEntity`), so a Note or notes box with many mentions costs that many requests on its page and on `/`. Fix: a batch names route.
- **Settings read twice on `/`, Roles twice on a Note's page**: a second hook mounts after the first answer and refetches (`staleTime` 0, gotchas-web "TanStack"). Fix: `refetchOnMount: false` or a `staleTime` on those reads.
- **The New page drafts "now" from the browser's clock**, so a fast clock saves a planned Interaction (`useDraftStart`).
- **A filter's choice list is not windowed** (`PickerList`): about 1,800 records take 3 s a pick on a phone. Fix: window it (`useListWindow`); cmdk filters and moves only over mounted rows, so search and keys need rebuilding.
- **A date box's kind lives in its draft text** (`-n`, `+n`, `kindOf`). Fix: a `{ kind, text }` draft (`DateFilter.tsx`).
- **`/` works out Needs You three times**: the bell and `/api/waiting` each run `waitingLoader`, and stage counts run Applications' again; fixed statements, kept so the bell's count stayed. Fix: one read for all three (`apps/api/src/interactions/waiting-list.ts`).
- **The cut route reads every record of the type before cutting** (about 0.8 s at 3,000 Applications, the list page's read), again on each record write while `/` is open. Fix: filter and cut in the database (#101); `apps/api/src/views/cut.ts`.
- **Each answered record search re-renders the page behind its picker or the menu**: hit rows mount a `Subtitle` whose option lists and settings refetch (`staleTime` 0), 5 to 6 extra GETs per answer. Fix: `refetchOnMount: false` on those reads (`HitRow`, `OwnOptionCell`).
- **Ctrl+B toggles the sidebar while bolding in the rich-text editor**: the sidebar listener (`sidebar.tsx`) does not skip text fields or `defaultPrevented`. Fix: skip them there.
- **A day-only Follow-Up comes due at UTC midnight**: entity reads and `/api/waiting` know no time zone, so west of UTC it is due the evening before. Fix: send the browser zone on those reads; `waitingState`, `apps/api/src/interactions/waiting.ts`.
- **`notify_reply` stays as an unused column** after Replies Owed went: dropping it is a table change, which costs the user an export and import. Fix: drop it from `settings` in `apps/api/src/db/schema.ts` before release (#113).
- **A Series `until` is a day with no zone**: a day split in one time zone and read in another draws twice. Fix: a table change.
- **Config tabs remount per route**: a second Settings or Fields & Lists swipe started before the remount is lost, and the remount blocks input 130 to 200 ms at 4x CPU. Fix: one pager over nested layout routes (`router.tsx`).
