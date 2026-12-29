# Gotchas: overlays, pickers and drag

_Cap: 60 lines._

Traps in Radix, cmdk, vaul, Sonner, dnd-kit and tiptap, and why web code around them that looks needless stays.

## Focus and Escape

- On close a dialog opened from state focuses `body` (`useReturnFocus` reads the opener from the press), and a menu or dialog focuses its trigger even when gone (the bulk bar waits a tick).
- A sheet hands focus back after its exit, often after a delete answered, so `FieldRows` waits for that `focusin` (`handBackWait`).
- Focus moved from a menu item's `onSelect` loses to the menu's trap: open the next thing from `onCloseAutoFocus` (`afterClose`).
- Radix closes on Escape from a `document` capture listener, so `SubViews` goes back a view, and `MentionList` closes its list and stops the key, from a `window` one.
- Dashboard Edit mode's Escape listens in `window` capture, before Radix, so it leaves an open menu alone; Escape and phone Back end a drag before Edit mode (`useLeaveEdit`).
- Sonner refocuses what had focus before the toaster when focus leaves it, so focus moved off a toast's Undo needs a second try (`focusPastToast`).
- A toast button removed while focused fires no blur, so Sonner refocuses later when the toaster empties: `ToastButton` blurs itself on press.
- `ResponsiveDialog` clears its dirty map with `flushSync`, as a view often navigates right after closing, and blurs a `data-editing` field inside as it closes, so every close but Escape saves it.
- A `routed` `ResponsiveDialog` has no Back layer (its owner's close pops its entry); unsaved, it blocks same-page traversals.

## Pickers and cmdk

- `TooltipTrigger asChild` gives its child `data-slot="tooltip-trigger"`, so `PickerTrigger` sets its slot after the props.
- A Radix Tooltip also opens on keyboard focus, so Escape closed only it: `ToggleChip` opens on hover only.
- cmdk forces `tabIndex` -1 on its list, so `PickerList` sets it by hand: with no Search box the list is the Tab stop after the picker's controls.
- `PickerSurface` keeps a popover below its trigger while there is room: Radix flips it over what it picks for.
- A `PickerSurface` popover lets the click that closes it also act on what it hit: swallowing it made the next menu need a second click. (user)
- cmdk's default filter also matches a row's value, a record id, so rows match on their name (`matchesName`).
- `forceMount` on a cmdk `CommandGroup` force-shows all its items: force-mount single items, or a group of its own.
- Search hits arrive after the text changes, and cmdk selects the first enabled row on a change and on mount, even a gone one: pickers use `usePickerHighlight`, and a row it must never take is `disabled` (`HitRow` `old`).
- `SegmentedControl` chooses on arrow keys, so `DateFilter` moves focus to its box only after a pointer pick, or the next arrow leaves the group.
- Radix Tabs switches on mousedown, which fights pressing the current tab for its menu: view tabs are hand-built.

## Sheets, toasts and layers

- Radix modals set `pointer-events: none` on `body`: a toast over a sheet needs `pointer-events-auto`, and so does the `@tiptap/suggestion` list.
- The `@tiptap/suggestion` list mounts at the end of `body` and jumps the page unless it starts fixed and hidden (`MentionList`).
- Sonner's `visibleToasts` only hides older toasts, whose timers keep running, so one shows again when the front one closes: `showToast` dismisses the last toast first.
- A `SubViews` sheet shows its list again while it closes (history unwinds through `useBackCloses`), so a quick second tap picks a list item: `DayMenu` takes the first pick only.
- Child effects run first, so a sheet opened inside an overlay registered its Back entry under its parent's and closing it closed both: `history-layers.ts` stacks entries by open order, taken in render.
- The on-screen keyboard already resizes the page (`interactive-widget`), so vaul's `repositionInputs` stays false.
- React bubbles events from a portaled menu to its React parents: row handlers skip targets outside the row (`outsideRowOnly`).

## Drag and touch

- A touch drag released over a link clicks it unless that touch's `touchend` is canceled (`pressOn`; dnd-kit boards and rows: `HoldTouchSensor`).
- dnd-kit moves a dragged item on both axes whatever the strategy (`verticalOnly`, `SortableRows`).
- dnd-kit blocks the click after a drag for only 50 ms, so a quick second drag opened a card (`Kanban`).
- dnd-kit's KeyboardSensor scrolls an ancestor instead of moving, and stalls: `ColumnKeyboardSensor` hides the ancestors.
