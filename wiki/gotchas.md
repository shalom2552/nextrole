# Gotchas

_Kind: current. Cap: 60 lines._

## Web UI

- A token class passed into a generated shadcn piece (`text-card-title`) kept the piece's own size and weight: the `cn` package's default merger does not know custom theme names. Way around: the app's own merger, which lists the tokens (`cn`, `apps/web/src/lib/utils.ts`).
- A tsconfig `paths` entry for an installed package's bare name works in tests and `tsc` but not in the dev server: Vite's dep optimizer prebundles the package first. Redirect it with `resolve.alias` in `apps/web/vite.config.ts`.
- dnd-kit's `DndContext` moves a dragged item on both axes, even with `verticalListSortingStrategy`; inside an `overflow-x-auto` frame the drag scrolls it sideways (bugs B6). Way around: an inline modifier zeroing `x` (`verticalOnly`, `apps/web/src/components/SortableRows.tsx`).
- A width check on `window.innerWidth` disagreed with Tailwind's `md:` classes while resizing a zoomed window: `innerWidth` is rounded, and a `(max-width: 767px)` listener never fires between 767 and 768. The tab bar went missing or showed beside the sidebar. Way around: ask `matchMedia` the same `(width < 48rem)` query the classes compile to (`useBelow`).
- Biome cannot parse a named container variant inside `@variant` in CSS (`@variant @max-rail-beside/main`). Way around: the unnamed `@variant @max-rail-beside`, on an element whose nearest container is the one meant (`config-page` in `apps/web/src/index.css`).
- A Radix dialog opened from state, with no `Trigger`, sends focus to `body` on close: its `onCloseAutoFocus` focuses only the trigger. What had focus is no guide to the opener: Radix never focuses a `DropdownMenuTrigger` opened by pointer, Safari focuses no button on click, and a popover trigger drops `aria-controls` as it closes. Way around: `useReturnFocus` (`components/return-focus.ts`), which reads the opener from the press or key itself, on the content, as `ConfirmDialog` and `ResponsiveDialog` do (bugs B41, B50).
- Radix `AlertDialogAction` closes the dialog too: after its `onClick` it calls `onOpenChange(false)`, the same call Cancel and Escape make, so a confirm reads as a cancel (bugs B88). Way around: `event.preventDefault()` in its `onClick`, and the caller closes; `ConfirmDialog` does this.
- Radix modal dialogs set `pointer-events: none` on `body`, so a toast shown over an open sheet cannot be clicked. Way around: `pointer-events-auto` on the toast (`apps/web/src/undo/undo.tsx`).
- A list mounted through `@tiptap/suggestion` `mount` starts at the end of `body` before Floating UI places it, and cmdk scrolling its selected row into view jumps the page. Way around: start it fixed and hidden, show it in `onPosition` (`place`, `apps/web/src/components/rich-text/MentionList.tsx`).
- `.extend` on an item of `richTextExtensions` fails to type-check: the array's union type is not callable. Cast to the concrete extension type first.
- TanStack Query runs `mutate(variables, { onError })` callbacks only while the calling component is mounted; a write sent from a dialog that then closes failed silently (bugs B23). Way around: put the reaction on the hook (`errorToast` on `useUndoableMutation`, `apps/web/src/undo/undo.tsx`) or await `mutateAsync`.
- TanStack Query under `networkMode: "always"` defaults `refetchOnReconnect` to false, and its `onlineManager` starts online whatever the browser says, so an app opened offline never refetched (bugs B35). Way around: both set in `createQueryClient` (`apps/web/src/api/query-client.ts`).
- TanStack Query tells observers on a zero timeout after a fetch settles, so a test that awaits `refetchQueries` sees the old render. Way around: wait for what the screen shows next, such as the page bar's status (`LoadError.test.tsx`).
- TanStack Query's `invalidateQueries` swallows a refetch's failure, so a write's `mutateAsync` resolves while the cache still holds the data from before it (bugs B44). Way around: put the write's answer in the cache first (`cache` on `useUndoableMutation`).
- TanStack Query calls a mutation's `mutationFn` some microtasks after `mutate`, so a test that swaps its `fetch` stub right after a save starts sends that save to the new stub. Way around: `await act(async () => {})` before swapping (`closePage`, `EntityPages.test.tsx`).
- TanStack Query's `isFetchedAfterMount` and `dataUpdatedAt` count a `setQueryData` (a write's answer) as an update, so they do not tell that the server was read (bugs B69). Way around: `useReadSinceMount` (`apps/web/src/api/query-client.ts`), which listens for a non-manual success.
- Radix Tooltip opens on any focus, including focus the app returns after a tap, and the tip then stays over the page on a phone (bugs B75). Way around: `TooltipTrigger` opens on focus only when `:focus-visible` and the device can hover, since a sheet closing on a phone returned focus that read as keyboard focus (`apps/web/src/components/ui/tooltip.tsx`).
- Radix RadioGroup moves focus on an arrow key in a timeout and checks the item only if the key is still down, so a scripted `keyboard.press` (keydown and keyup at once) right after Tab focuses the next choice without choosing it. Real key presses work. Way around in browser checks: `keyboard.down`, a short wait, then `keyboard.up` (as of 2026-11-16).
- cmdk's root and list are not tabbable, so a Radix popover holding a cmdk list with no search focuses its own box, which hears no arrows (bugs B76). Way around: `PickerSurface` focuses the search or the list on open.
- shadcn `CommandList` carries its own `max-h-72`, so a picker sheet's list stopped at 288px and hid sort fields. Way around: `sheetLists` (`apps/web/src/components/picker/PickerMenu.tsx`).
- A picker popover is portaled to the end of `body`, so Tab left it for the page's last link. A radio group's container also counts as a tab stop until Radix steps it aside. Way around: the edge handling in `PickerSurface`.
- In Playwright MCP a background tab never finishes popover exit animations, so popovers look stuck open. Close stray tabs first (as of 2026-11-16).
- Vite's string proxy shorthand (`"/api": target`) rewrites `Host` to the target's, so the api's Origin check refused every write from a browser without fetch metadata (bugs B36). Way around: the object form (`apiProxy`, `apps/web/vite.config.ts`).

## Lists

- The router's default search parser reads every param as JSON: a hand-typed `?q=42` arrives as a number, `?q=true` as a boolean, `?q=null` as null. Strings the app writes are quoted and round-trip. Way around: `searchParam` in `apps/web/src/lists/use-list-state.ts`.
- `DataTable` rebuilds its cells when `columns` or `rowLink` change identity; rebuilt option cells refetch, and a list subscribed to those lists re-rendered about 120 times a second. Way around: stable `rowLink`, `rowId`, `columns`; the "a loaded list settles" test in `EntityPages.test.tsx` guards it.
- `useQueries` returns a new array every render, so `useMemo` cannot key on it; `useListData` keeps the last result in state and rebuilds only when a list's data changes (`apps/web/src/lists/use-list-data.ts`).
- Unicode NFD leaves ø, ł, æ, ß and a few more whole, so "soren" missed "Søren". Way around: the small table in `packages/shared/src/lists/apply.ts`.
- The readers (`readListSetting`, shared by the URL and stored views) drop one refused filter or column entry alone, so a date box taking a five-digit year makes a filter that silently vanishes. Way around: editors write only what `readsAsFilter` accepts (`apps/web/src/lists/filter-editors/filter-change.ts`).
- Radix closes a surface on Escape from a `document` capture listener, so only a `window` capture listener can go back a view first. Way around: `SubViews` (`apps/web/src/lists/SubViews.tsx`).
- Pinned column (`DataTable.tsx`, `index.css`): `scroll` does not bubble, so the frame reads it with `onScrollCapture`; a sticky cell needs an opaque fill, but the row hover is see-through, so hover is laid over the page color as a `background-image` of `--row-fill`.
- The ghost button's color is set unlayered in `index.css` and beats a class; an accent or corner radius on one needs `!` (the chip halves in `FilterChips.tsx`).
- Radix RadioGroup renders a hidden `input` with `tabindex="-1"`, so "focus the first input" landed on it. Way around: `pickerStart` skips it (`apps/web/src/components/picker/PickerSurface.tsx`).
- `SubViews` keeps hidden cmdk lists mounted, so a browser script finds their items too; use `[cmdk-item]:visible` (as of 2026-11-16).
- `useDeferredValue` on the list state served the previous state for a render when the views landed after the records, so All's rows flashed (about 110 ms) at a view's URL. Way around: defer `waiting ? null : state` (`EntityList.tsx`); the page test records every row inserted.
- jsdom keeps a closing vaul sheet mounted (its slide-out never ends), so its close focus never runs, and an open modal sheet hides the page from role queries. Way around: dispatch `animationend` (`finishClosing`, `ViewTabs.test.tsx`); query a tab by `data-view-tab`.
- Radix dismisses a popover on an outside press only on the click after a primary pointerdown, so a test fires `pointerDown(body, { button: 0 })` then `click(body)`.
- `change`, `reset` and the other `useListState` writes return the router's navigate promise though typed `void`; a sync `act` around one left act in async mode and every later test in the file rendered nothing. Use `await act(() => ...)`.

## Dependencies

- A new `@tiptap/*` package installed at a newer minor than the installed `@tiptap/core` nests a second core and pm copy. Install it pinned to the core's exact version and check the lockfile.

## Api

- Drizzle names generated migrations randomly. Rename the file to a descriptive name and update its `tag` in `apps/api/drizzle/meta/_journal.json`.
- Editing a migration after it ran on the dev database makes `api` crash on start (42P07, table exists) and the dev site goes down with no other sign. Reset the dev database (docs/agents/development.md "Dev data"), seed again, and check `docker compose logs api --tail 5` shows "Server listening".

- Undo history recorded before migrations 0014 to 0016 holds Organization rows in the old shape: undoing one can restore an Organization without `kind_id` or `location_id`, or stop on a conflict. Dev data only; 0015 deleted the link table's undo rows but not these. Do not undo steps from before them. Pointers: `apps/api/src/journal/journal.ts` (`isStill`), `apps/api/drizzle/0015_organization_kinds_to_single.sql`.
- Undoing an older change by id can put back a custom list option id the list no longer has: custom values live in JSONB (decisions D72) and undo holds no option for them. Relation values are held and refuse the undo instead (bugs B51). Reads drop option ids the list lacks (`readCustomOptions` in `apps/api/src/entities/store.ts`; bugs B12), and fill counts skip them (`isFilled`, `apps/api/src/custom-fields/values-sql.ts`). The same undo, of a field's Allow multiple, can leave a lone id under a field that takes several or a list under one that takes one: SQL on custom values reads each row's `jsonb_typeof`, not the field (bugs B30).
- A write that takes a lock out of the documented order deadlocks with one that follows it, and the user gets "busy" (503) where a clear refusal or a save was due; reviews found four such paths on 2026-11-16 (bugs B61, B62). Way around: follow "Lock order" in docs/agents/development.md, and prove a new path with a `whileHeld` race (`apps/api/src/test-app.ts`) that holds what the other write takes first, then takes what it takes next.
- pg's `query_timeout` only stops the client waiting: the statement runs on in Postgres with its locks (bugs B15). Use Postgres's `statement_timeout` on the pool (`apps/api/src/db/database.ts`).
