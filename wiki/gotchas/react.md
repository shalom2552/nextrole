# Gotchas: React, TanStack and the Calendar

_Cap: 60 lines._

Traps in React, TanStack Query, Router, Table and Virtual, and the Calendar's web code, and why code there that looks needless stays.

## React

- A page reads only its own route's search (`useSearchOn`): while a lazy next route loads, the location already holds its search.
- On a phone a swiped tab's inert neighbor (`TabPages`, `SlidePanel`) must not navigate, focus or save on mount.
- `crypto.randomUUID` is missing over plain http (no secure context), so adding a Widget failed silently in dev: use `newId` (`lib/new-id.ts`).
- A color input's `onChange` fires per picker move and only native `change` is final; a date or time box fires `change` per typed segment, so `usePicks` (`controls.tsx`) also wants no key press.
- `onWheel` is passive, so `preventDefault` there does nothing: add the listener by hand (`useSidewaysWheel`).
- `DashboardPage` derives `fit` inside its `onContentWidth` callback: storing pixel width in state re-rendered every Widget per resize pixel (`DashboardPage.tsx`).
- `useMasonry` skips `settle` when card block sizes are unchanged: clearing `minHeight` on horizontal resizes thrashed layout (`use-masonry.ts`).
- Log buttons use `aria-disabled` and a ref guard: `disabled` drops focus, and state is too late for a double tap.
- `isPlanned` also needs `occurredAt` a minute past `createdAt` (`loggedNowSlack`), so a log stamped now never reads planned on a slow clock.
- Sidebar open state stays inside `SidebarProvider`: state held in `AppShell` re-renders the routed page on every change and stalls the animation.
- `sidebarCollapsed` in localStorage is written only on a user toggle: a write on mount breaks tests that count stored entries, and would save the forced rail.
- `BodyRowProps.done` in `DataTable.tsx` is intentionally unread inside `BodyRow`: passing it busts `sameRow` memoization when pending ticks flip done state before `original` updates.

## TanStack Query

- Queries are stale at once, so a hook mounting after the page's read fetches again unless `refetchOnMount` is off; `isFetchedAfterMount` counts a `setQueryData`, so use `useReadSinceMount`.
- The query cache tells React through `notifyManager`, set to a microtask in `createQueryClient`: the default `setTimeout` ran late, and a field showed its old value between its save and the cache.
- A store that must render with a cache write notifies through `notifyManager.schedule` too (`aimTick`).
- `useUpdateEntity` writes the list and record caches, not a view's cut, so a card moved on a cut holds until a cut read after the save (`useCardMoves` `answeredAt`).

## TanStack Router

- The default search parser reads params as JSON, so `?q=42` is a number: `searchParam`.
- History changes in one tick become one `pushState`, dropping a replace before a push: await each navigation, or write first from a history blocker (`typeSearch`).
- In dev, StrictMode makes `App` build a second router whose `Layers` hears every history change too: a one-time history step waits for the live router's `onResolved`.
- A navigate drops history state unless `state: true`; on a phone that state marks an open sheet. TanStack's `key`, `__TSR_key` and `__TSR_index` live there too, so `Layers` compares without them (`ownState`).

## TanStack Virtual

- A windowed list with no bounded scroll height at first measure draws every row: `useFitHeight` bounds the phone board.

## Calendar

- The Calendar draws the weeks either side inert: find the shown week's items with `shownOnly`, not `querySelector`. An item's `data-item-id` is `pieceKey`, `id:day` for a repeating Block's day.
- A named new Block's panel closes before its save answers: a Back blocker that waited wrote the next history entry onto the popped one (`whenSent`).
- A Routine day that becomes its own Block keeps its write line, since a field sends its queued save with the old panel's handler (`becameOf`, `calendar/write-lines.ts`).
