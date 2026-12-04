# Dashboard behavior

What the user settled while trying the prototype. Each line is a result to reach, not a way to build it.

## Layout

- Main area of 1, 2 or 3 columns.
- Optional side columns: none, left, right or both. A side column is its own home for widgets.
- Card heights when there is more than one main column: Even rows (default), Masonry or Stacks (each column its own list).
- A wide widget can span 2 main columns.

## Editing and saving

- One saved layout per user. No presets.
- Nothing moves outside Edit mode.
- Header shows only "Edit Dashboard" when viewing and "Done" when editing.
- All options sit in a sidebar on desktop and a bottom sheet on phones, as small picture tiles with short names, grouped in boxes ("Layout", "Top band").
- Panel bottom: Reset and Discard changes side by side, then a full-width Save changes.
- Save changes and Done save and leave Edit mode. Discard changes undoes everything since Edit. Reset brings back the default layout.
- Each card in Edit mode shows a strip with Width and a labeled Remove button.
- No data migrations: all data is test data.

## Drag

- Only in Edit mode, by the card header.
- The whole card follows the pointer. A placeholder shows where it lands and other cards slide out of the way smoothly.
- Works between columns, side columns included. The page scrolls near the edges.
- Esc cancels.

## Add Widget

- Opens a window of cards like the current gallery: icon, title, short description, "On dashboard" tag.
- Click a card to add it at the end, or drag it out of the window onto the dashboard to place it.
- Sticky notes and saved views can be added more than once.

## Top band

- Show: Hidden, Greeting, Numbers or Buttons (greeting, numbers and 1 to 3 buttons).
- Look: in a card or on the page.
- Greeting: "Good morning/afternoon/evening, <name>" with the name from Settings > Profile; with no name, just "Good evening".
- Date above the greeting, readable size. One short summary line under it.

## Phone

- One continuous column built from the desktop layout: first card of each column left to right, then the second of each, and so on.
- Phone editing has only Add Widget, Top band, Remove, Reset, Discard changes and Save changes. No layout, height or width options.
- A phone drag changes the desktop layout too: the card joins the column of the card it lands next to.
- Opening Add Widget, or dragging from it, closes the sheet.
