# Gotchas: web libraries

_Kind: current. Cap: 60 lines._

Traps in React, Radix, cmdk, dnd-kit, vaul, tiptap and TanStack, and the reason behind web code that looks needless. Test setup traps: docs/agents/development.md "Traps".

## Radix, cmdk, drag, sheets, editor

- A dialog opened from state, with no `Trigger`, sends focus to `body` on close. Use `useReturnFocus`, which reads the opener from the press itself: what had focus is no guide (Safari focuses no button on click, Radix none on a pointer-opened menu).
- A menu's return of focus closes anything opened before it, and focus moved from an item's `onSelect` loses to the open menu's focus trap. Open the next thing, or place focus, from the menu's `onCloseAutoFocus`, after `preventDefault`: `MoreMenu` `afterClose` (column menus, `BoardColumnMenu.tsx`), or by hand (`OptionListRows.tsx`).
- A closing menu or dialog hands focus to its trigger even when the trigger is gone. The bulk bar waits a tick before focusing Select All as it unmounts; its test covers only Clear (`BulkBar.tsx`).
- Build pickers on `PickerSurface`: it fixes Tab leaving a portaled popover for the page's last link, the hidden radio input that takes first focus, and a cmdk list with no search that hears no arrows. It also keeps a popover below its trigger while there is room: Radix flips it above and covers what it picks for; no test pins that. It swallows the click that closes a popover (`useOutsidePressOnlyCloses`): Radix closes on the `document` click, after the page's own handlers ran, so a click on a card both closed the menu and opened the card; React's `onPointerDownCapture` follows portals, so a press in a nested layer still counts as inside.
- Radix modals set `pointer-events: none` on `body`: a toast over an open sheet needs `pointer-events-auto` to be clicked.
- Radix closes on Escape from a `document` capture listener, so only a `window` capture listener can go back a view first (`SubViews`). A tip on a pushed view's Back takes that Escape, so that tip opens on hover only (`ResponsiveDialog.tsx`).
- Radix Tabs switches on mousedown, which fights pressing the current tab to open its menu: the view tabs are a hand-built tablist.
- Radix RadioGroup checks an item when an arrow key focuses it, so the date filter's kind control moves focus to its box only after a pointer pick (`pickedByPointer`, `DateFilter.tsx`), or the next arrow would leave the group. On touch only a pick of Ago or From Now with the box empty moves it, since typing is then the only next step (ui "Containers"). In browser checks, RadioGroup checks an item on an arrow key only if the key is still down after a timeout: `keyboard.down`, a short wait, `keyboard.up` (as of 2026-11-16).
- cmdk's default filter also matches each row's value, here a record id. Rows match on their name only (`matchesName`).
- Search hits arrive after the text changes, so cmdk's highlight can sit on a row that is gone and Enter does nothing. `RelationPicker` controls the highlight; its Enter test does not search first.
- `SubViews` keeps hidden cmdk lists mounted: a browser script uses `[cmdk-item]:visible`.
- On desktop `SubViews` focuses a view's first search, input, list or `LineInput` on open (`viewStart`): the date filter's days box is a `LineInput`, a textarea `pickerStart` misses. Any later sub-view holding a `LineInput` opens with focus there too.
- A stored `{ days: 0 }` cannot say whether Ago or From Now was picked: the date filter shows it as From Now when the other Between end is ahead, else Ago, so Next 7 Days reopens as From Now 0 to 7 (`boxOf`, `DateFilter.tsx`).
- A list mounted through `@tiptap/suggestion` starts at the end of `body`, and cmdk scrolling its selected row into view jumps the page. Start it fixed and hidden, show it in `onPosition` (`MentionList.tsx`).
- dnd-kit moves a dragged item on both axes whatever the sorting strategy, which scrolls an `overflow-x-auto` frame sideways: `verticalOnly` (`SortableRows.tsx`). As a drag starts it fires an "over" for the dragged row itself, replacing "Picked up" before a screen reader reads it: the first over after a start announces nothing.
- A `Kanban` card is a link and a drop must not open it: dnd-kit blocks the click that follows a drag only until a 50 ms cleanup, so a second drag started inside it loses the block (`Kanban.tsx`).
- Empty columns Hide Empty shows at drag start moved the origin column under the pointer, so a quick release dropped elsewhere and dnd-kit's overlay jumped: `useStillColumn` scrolls the board to keep the origin still, adding a trailing spacer when the board cannot scroll that far. On a drop it keeps the column the card landed in still instead: a column's last card leaves it empty, so the origin hides again in the same render and nothing was left to hold (`Kanban.tsx`, `settle`).
- dnd-kit's KeyboardSensor scrolls a scrollable ancestor instead of moving the item once the target is past the ancestor's middle, and that smooth scroll stalls: a board key press did nothing. `ColumnKeyboardSensor` (`Kanban.tsx`) hides the scroll ancestors from the sensor and the coordinate getter scrolls the target column into view.
- The on-screen keyboard already resizes the page (`interactive-widget`, `index.html`), so vaul's `repositionInputs` stays false or a drawer moves twice.

## React

- React bubbles events from a portaled menu to its React parents, so a tap on a row's menu started the row's long press. A row-level handler skips targets outside the row's DOM (`outsideRowOnly`); the docked panel's Escape is a native listener for the same reason.
- `ResponsiveDialog` clears its dirty map with `flushSync`: a view often navigates right after it closes, and batched, the unsaved guard would still block.
- A docked panel waits for its exit animation to unmount. With reduced motion none runs, so an effect drops the panel when `getAnimations()` is empty.
- A control that builds its change from the current list state passes `onChange` a function, or two quick changes lose the first (`list-controls.ts`).
- `onChange` on a color input fires on every move in the browser's picker; only the native `change` event is the final choice (`ColorInput.tsx`).
- `onWheel` is passive, so `preventDefault` there cannot stop the page scrolling: `useSidewaysWheel` adds its listener by hand.
- Log buttons (`LogButtons`) use `aria-disabled` and a ref guard, not `disabled`: a disabled button drops focus to `body`, and React state comes too late for two taps in one frame. Playwright's `click()` waits out `aria-disabled`, so a live double-tap check uses `page.touchscreen.tap` or `mouse` calls.
- The date filter's days box keeps its `aria-label` (On, From, To), which wins over a `<label>` for its name, so its unit words are a `<label htmlFor>` that is also first in `aria-describedby`: heard as a description, and a tap on the words focuses the narrow box (`DateFilter.tsx`).
- A link field that saves on change puts the saved value back when the api refuses it (`revertRefused` on `InlineField`), since a change draft is never saved later; the record page shows the rule's error only while emptying that field would still break it (`useLinkRuleRefusals`).
- Toast Undo refocuses the control that had focus when the toast showed, if focus was lost. After a click on Undo, focus sits on the toast's button until Sonner removes it, so lost includes focus inside `[data-sonner-toaster]` (`undo.tsx`).
- The New page's `focusControl` focuses with `preventScroll` and centers the field: on a phone the portaled form bar covers the bottom of the screen.
- The Interactions card counts a row as planned only when its `occurredAt` is ahead of the browser's clock and more than 60 s after its own `createdAt` (both server stamps), so a log the server stamped as it was made never shows under Upcoming when the browser clock runs behind (`isPlanned`, `InteractionsSection.tsx`).

## TanStack Query, Router, Table, Virtual

- `mutate(variables, { onError })` callbacks run only while the caller is mounted, so a write from a dialog that then closes fails silently. Put the reaction on the hook (`errorToast` on `useUndoableMutation`) or await `mutateAsync`. And `invalidateQueries` swallows a refetch's failure, so a write resolves while the cache holds old data. Put the write's answer in the cache first (`cache` on `useUndoableMutation`).
- Under `networkMode: "always"`, `refetchOnReconnect` defaults to false and `onlineManager` starts online, so an app opened offline never refetched. Both are set in `createQueryClient`.
- Queries are stale at once, so a hook that mounts after the page's first read fetches again: the board's column menus read their list with `refetchOnMount` off, or the Pipeline made two more requests (`OptionKanban`).
- An option list draft drops a deleted option from its rows at once, but the records keep it until the save answers: the board ranks a column missing from the rows by the cached list (`boardOrder`, `BoardColumnMenu.tsx`), or its cards vanished for the whole write.
- `isFetchedAfterMount` and `dataUpdatedAt` count a `setQueryData` as an update: to know the server was read, use `useReadSinceMount`.
- `useQueries` returns a new array every render, so `useMemo` cannot key on it (`use-list-data.ts`).
- Search pages by offset, so a record added or deleted between two loads repeats a hit. `useRecordSearch` keeps one hit per id; no test covers it.
- The default search parser reads every param as JSON: a hand-typed `?q=42` arrives as a number. Way around: `searchParam` (`use-list-state.ts`).
- History changes made in one tick become a single `pushState`: a replace then a push drops the replace. Await each navigation (`Layers`, `history-layers.ts`). A navigate also drops the history entry's state unless it passes `state: true`, and scrolls to the top unless `resetScroll: false`. On a phone that state marks an open sheet (`replace`, `use-list-state.ts`).
- `scrollToTopSelectors` resets one element per selector, so each area that scrolls has its own selector (`pageScrollerSelectors`).
- `DataTable` rebuilds its cells when `columns`, `rowLink` or `rowId` change identity, and rebuilt option cells refetch. Keep them stable.
- Measured row sizes are kept for the module, not per mount, so a list reopened with Back has its full height at once and its scroll comes back (`learnedSizes`).
- A windowed list whose scroll box has no bounded height when it first measures draws every row: the phone board drew all 3,000 cards at first paint. A column's layout effect runs before the board's, so on a phone `useFitHeight` (`Kanban.tsx`) bounds the board from the first render, before it knows its top. The first card, with no gap above it, learns its own size (`cardSize`): sharing one, every card not yet drawn was a gap short and a column scrolled far down landed 42px off. The learned sizes are dropped and the drawn cards measured again when the card's lines change (`cardShape`), or they land off the same way.
- Chrome's scroll anchoring follows a row as the spacer above it grows, so a windowed list scrolled without end: `overflow-anchor: none` on both scroll containers; jsdom cannot show it.
- `TimelineRows` finds its scroller at run time, the nearest ancestor that scrolls, else the window: on a phone the window, from `md` the record's main column or the sidebar inset, and it changes on resize.
