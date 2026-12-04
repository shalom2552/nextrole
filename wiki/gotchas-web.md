# Gotchas: web libraries

_Cap: 60 lines._

Traps in React, Radix, cmdk, dnd-kit, vaul, tiptap and TanStack, and why web code that looks needless stays.

## Radix, cmdk, drag, sheets, editor

- On close a dialog opened from state focuses `body` (`useReturnFocus` reads the opener from the press), and a menu or dialog focuses its trigger even when gone (the bulk bar waits a tick); a sheet does so after its exit, often after a delete answered, so `FieldRows` waits for that `focusin` (`handBackWait`).
- Focus moved from a menu item's `onSelect` loses to the menu's trap: open the next thing from `onCloseAutoFocus` (`afterClose`).
- `TooltipTrigger asChild` gives its child `data-slot="tooltip-trigger"`, so a wrapped button loses its slot: `PickerTrigger` sets its slot after the props.
- Build pickers on `PickerSurface`: it fixes Tab out of a portaled popover and cmdk lists that hear no arrows.
- cmdk forces `tabIndex` -1 on its list, so `PickerList` sets it by hand: with no Search box the list is the Tab stop after the picker's controls.
- `PickerSurface` keeps a popover below its trigger while there is room: Radix flips it over what it picks for.
- A `PickerSurface` popover lets the click that closes it also act on what it hit: swallowing it made the next menu need a second click. (user)
- Radix modals set `pointer-events: none` on `body`: a toast over a sheet needs `pointer-events-auto`.
- Radix closes on Escape from a `document` capture listener, so `SubViews` goes back a view from a `window` one.
- A `SubViews` sheet shows its list again while it closes (history unwinds through `useBackCloses`), so a quick second tap picks a list item: `DayMenu` takes the first pick only.
- Dashboard edit mode's Escape listens in `window` capture, before Radix, so it still sees an open menu and leaves it alone (`useEscapeLeaves`).
- Sonner refocuses what had focus before the toaster when focus leaves it, so focus moved off a toast's Undo needs a second try (`focusPastToast`); a toast button removed while focused fires no blur, so Sonner refocuses later when the toaster empties: `ToastButton` blurs itself on press.
- Radix Tabs switches on mousedown, which fights pressing the current tab for its menu: view tabs are hand-built.
- `SegmentedControl` chooses on arrow keys, so `DateFilter` moves focus to its box only after a pointer pick, or the next arrow leaves the group.
- cmdk's default filter also matches each row's value, a record id: rows match on their name (`matchesName`).
- Search hits arrive after the text changes, and cmdk selects the first enabled row on a change and on mount, even a gone one: pickers control it with `usePickerHighlight`, and a row it must never take is `disabled` (`HitRow` `old`).
- A `@tiptap/suggestion` list mounts at the end of `body` and jumps the page: start it fixed and hidden (`MentionList`).
- dnd-kit moves a dragged item on both axes whatever the strategy: `verticalOnly` (`SortableRows`).
- dnd-kit blocks the click after a drag for only 50 ms, so a second drag inside it opens the card link (`Kanban`).
- Columns revealed at drag start moved the origin column under the pointer: `useStillColumn` holds it still.
- dnd-kit's KeyboardSensor scrolls an ancestor instead of moving, and stalls: `ColumnKeyboardSensor` hides the ancestors.
- The on-screen keyboard already resizes the page (`interactive-widget`), so vaul's `repositionInputs` stays false.
- React StrictMode remounts tiptap's editor in dev and moves its DOM, so focus given in a layout effect is lost: focus a tick later (`use-edit-then-focus.ts`).

## React

- React bubbles events from a portaled menu to its React parents: row handlers skip targets outside the row (`outsideRowOnly`).
- `ResponsiveDialog` clears its dirty map with `flushSync`, since a view often navigates right after closing.
- With reduced motion no exit animation runs, so a docked panel unmounts when `getAnimations()` is empty.
- A control that builds its change from the current list state passes `onChange` a function, or quick changes are lost.
- A color input's `onChange` fires per picker move and only native `change` is final; a date or time box fires `change` per typed segment, so `usePicks` (`controls.tsx`) also wants no key press.
- `onWheel` is passive, so `preventDefault` there does nothing: add the listener by hand (`useSidewaysWheel`).
- Log buttons use `aria-disabled` and a ref guard: `disabled` drops focus, and state is too late for a double tap; Playwright's `click()` waits it out, so use `touchscreen.tap` or `mouse`.
- Dom test files share modules (`isolate: false`), so a file's first app mount is slow: `EntityKanban.test.tsx` warms up in `beforeAll`. They share `window` too: `test-setup.ts` resets the address and `scrollY` after each test.
- `isPlanned` also needs `occurredAt` over 60 s after `createdAt`, so a log stamped now never reads planned on a slow clock.
- A test whose fixtures sit hours before now and that checks "today" fails after local midnight: pin the clock.
- Sidebar open state stays inside `SidebarProvider`: state held in `AppShell` re-renders the routed page on every change and stalls the animation.
- `sidebarCollapsed` in localStorage is written only on a user toggle: a write on mount breaks tests that count stored entries, and would save the forced rail.

## TanStack Query, Router, Table, Virtual

- Queries are stale at once, so a hook mounting after the page's read fetches again unless `refetchOnMount` is off.
- `isFetchedAfterMount` counts a `setQueryData`: to know the server was read, use `useReadSinceMount`.
- `useUpdateEntity` writes the list and record caches, not a view's cut, so a card moved on a cut holds until a cut read after the save (`useCardMoves` `answeredAt`).
- `useQueries` returns a new array every render, so `useMemo` cannot key on it.
- Search pages by offset, so a hit can repeat across loads: `useRecordSearch` keeps one per id.
- The default search parser reads params as JSON, so `?q=42` is a number: `searchParam`.
- History changes in one tick become one `pushState`, dropping a replace before a push: await each navigation, or write first from a history blocker (`typeSearch`).
- A navigate drops history state unless `state: true`; on a phone that state marks an open sheet.
- `DataTable` rebuilds cells when `columns`, `rowLink` or `rowId` change identity: keep them stable.
- A windowed list with no bounded scroll height at first measure draws every row: `useFitHeight` bounds the phone board.
- Chrome's scroll anchoring follows a row as the spacer above grows: `overflow-anchor: none` on scroll containers.
