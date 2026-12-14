# Gotchas: web libraries

_Cap: 60 lines._

Traps in React, Radix, cmdk, dnd-kit, vaul, tiptap and TanStack, and why web code that looks needless stays.

## Radix, cmdk, drag, sheets, editor

- On close a dialog opened from state focuses `body` (`useReturnFocus` reads the opener from the press), and a menu or dialog focuses its trigger even when gone (the bulk bar waits a tick); a sheet does so after its exit, often after a delete answered, so `FieldRows` waits for that `focusin` (`handBackWait`).
- Focus moved from a menu item's `onSelect` loses to the menu's trap: open the next thing from `onCloseAutoFocus` (`afterClose`).
- `TooltipTrigger asChild` gives its child `data-slot="tooltip-trigger"`, so `PickerTrigger` sets its slot after the props. A Radix Tooltip also opens on keyboard focus, so Escape closed only it: `ToggleChip` opens on hover only.
- Build pickers on `PickerSurface`: it fixes Tab out of a portaled popover and cmdk lists that hear no arrows.
- cmdk forces `tabIndex` -1 on its list, so `PickerList` sets it by hand: with no Search box the list is the Tab stop after the picker's controls.
- `PickerSurface` keeps a popover below its trigger while there is room: Radix flips it over what it picks for.
- A `PickerSurface` popover lets the click that closes it also act on what it hit: swallowing it made the next menu need a second click. (user)
- Radix modals set `pointer-events: none` on `body`: a toast over a sheet needs `pointer-events-auto`, and so does the `@tiptap/suggestion` list, which mounts at the end of `body` and jumps the page unless it starts fixed and hidden (`MentionList`).
- Sonner's `visibleToasts` only hides older toasts, whose timers keep running, so one shows again when the front one closes: `showToast` dismisses the last toast first.
- Radix closes on Escape from a `document` capture listener, so `SubViews` goes back a view, and `MentionList` closes its list and stops the key, from a `window` one.
- A `SubViews` sheet shows its list again while it closes (history unwinds through `useBackCloses`), so a quick second tap picks a list item: `DayMenu` takes the first pick only.
- Child effects run first, so a sheet opened inside an overlay registered its Back entry under its parent's and closing it closed both: `history-layers.ts` stacks entries by open order, taken in render.
- Dashboard Edit mode's Escape listens in `window` capture, before Radix, so it still sees an open menu and leaves it alone; Escape and phone Back ask the board first, so they end a drag before Edit mode (`useLeaveEdit`). A touch drag released over a link clicks it unless that touch's `touchend` is canceled (`pressOn`; dnd-kit boards and rows: `HoldTouchSensor`). Chrome decides at touchstart whether a touch's moves can be canceled, so a listener added on pointerdown is too late: `hold` keeps a no-op one on window, and the press cancels from the pressed element, which a detached Add Widget tile still reaches.
- Sonner refocuses what had focus before the toaster when focus leaves it, so focus moved off a toast's Undo needs a second try (`focusPastToast`); a toast button removed while focused fires no blur, so Sonner refocuses later when the toaster empties: `ToastButton` blurs itself on press.
- Radix Tabs switches on mousedown, which fights pressing the current tab for its menu: view tabs are hand-built.
- `SegmentedControl` chooses on arrow keys, so `DateFilter` moves focus to its box only after a pointer pick, or the next arrow leaves the group.
- cmdk's default filter also matches a row's value, a record id, so rows match on their name (`matchesName`); `forceMount` on a `CommandGroup` force-shows all its items: force-mount single items, or a group of its own.
- Search hits arrive after the text changes, and cmdk selects the first enabled row on a change and on mount, even a gone one: pickers control it with `usePickerHighlight`, and a row it must never take is `disabled` (`HitRow` `old`).
- dnd-kit moves a dragged item on both axes whatever the strategy (`verticalOnly`, `SortableRows`), and blocks the click after a drag for only 50 ms, so a quick second drag opened a card (`Kanban`).
- Columns revealed at drag start moved the origin column under the pointer: `useStillColumn` holds it still.
- dnd-kit's KeyboardSensor scrolls an ancestor instead of moving, and stalls: `ColumnKeyboardSensor` hides the ancestors.
- The on-screen keyboard already resizes the page (`interactive-widget`), so vaul's `repositionInputs` stays false.

## React

- The Calendar draws the weeks either side inert: find the shown week's items with `shownOnly`, not `querySelector`. An item's `data-item-id` is `pieceKey`, `id:day` for a day of a repeating Block.
- A page reads only its own route's search (`useSearchOn`): while a lazy next route loads, the location already holds its search. On a phone a swiped tab's inert neighbor (`TabPages`) must not navigate, focus or save on mount either.
- `crypto.randomUUID` is missing over plain http (no secure context), so adding a Widget failed silently in dev: use `newId` (`lib/new-id.ts`).
- React bubbles events from a portaled menu to its React parents: row handlers skip targets outside the row (`outsideRowOnly`).
- `ResponsiveDialog` clears its dirty map with `flushSync`, as a view often navigates right after closing, and blurs a `data-editing` field inside as it closes, so every close route but Escape saves it. A `routed` one has no Back layer (its owner's close pops its entry); unsaved, it blocks same-page traversals.
- With reduced motion no exit animation runs, so `useExit` drops a leaving piece when `getAnimations()` is empty.
- A control that builds its change from the current list state passes `onChange` a function, or quick changes are lost.
- A color input's `onChange` fires per picker move and only native `change` is final; a date or time box fires `change` per typed segment, so `usePicks` (`controls.tsx`) also wants no key press.
- `onWheel` is passive, so `preventDefault` there does nothing: add the listener by hand (`useSidewaysWheel`).
- Log buttons use `aria-disabled` and a ref guard: `disabled` drops focus, and state is too late for a double tap; Playwright's `click()` waits it out, so use `touchscreen.tap` or `mouse`.
- `isPlanned` also needs `occurredAt` over 60 s after `createdAt`, so a log stamped now never reads planned on a slow clock.
- Sidebar open state stays inside `SidebarProvider`: state held in `AppShell` re-renders the routed page on every change and stalls the animation. `sidebarCollapsed` in localStorage is written only on a user toggle: a write on mount breaks tests that count stored entries, and would save the forced rail.

## TanStack Query, Router, Table, Virtual

- Queries are stale at once, so a hook mounting after the page's read fetches again unless `refetchOnMount` is off; `isFetchedAfterMount` counts a `setQueryData`, so use `useReadSinceMount`.
- The query cache tells React through `notifyManager`, set to a microtask in `createQueryClient`: the default `setTimeout` runs late on a busy page, and a field showed its old value between its save and the cache. A store that must render with a cache write notifies through `notifyManager.schedule` too (`aimTick`).
- `useUpdateEntity` writes the list and record caches, not a view's cut, so a card moved on a cut holds until a cut read after the save (`useCardMoves` `answeredAt`).
- `useQueries` returns a new array every render, so `useMemo` cannot key on it.
- Search pages by offset, so a hit can repeat across loads: `useRecordSearch` keeps one per id.
- The default search parser reads params as JSON, so `?q=42` is a number: `searchParam`.
- History changes in one tick become one `pushState`, dropping a replace before a push: await each navigation, or write first from a history blocker (`typeSearch`).
- In dev, StrictMode makes `App` build a second router whose `Layers` hears every history change too, so a history step taken in its constructor ran twice: a one-time step waits for the live router's `onResolved`.
- A navigate drops history state unless `state: true`; on a phone that state marks an open sheet. TanStack's own `key`, `__TSR_key` and `__TSR_index` live there too, so `Layers` compares entries without them (`ownState`).
- `DataTable` rebuilds cells when `columns`, `rowLink` or `rowId` change identity: keep them stable.
- A windowed list with no bounded scroll height at first measure draws every row: `useFitHeight` bounds the phone board.
- Chrome's scroll anchoring follows a row as the spacer above grows: `overflow-anchor: none` on scroll containers.
