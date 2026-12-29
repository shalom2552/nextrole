# Gotchas: CSS and layout

_Cap: 60 lines._

Traps in CSS, Tailwind and generated shadcn pieces, and why rules that look needless stay. Rules are in `apps/web/src/index.css` unless a file is named. Where a browser differs: [browsers](browsers.md).

## Tailwind and specificity

- Tailwind's `@theme` drops a variant's value for a name it does not own, so the phone `--text-sm` sits in a plain `:root` block.
- The ghost button's color and `[data-slot=card]`'s border are unlayered and beat a class: an accent or radius on a ghost button needs `!`.
- A Radix trigger replaces a button's `data-slot`, so the button look keys on `data-variant` and `data-size`.
- Radix unmounts a closed piece a frame after its exit ends, so `--animate-out` ends `forwards` or the piece flashes back.
- `Field` spreads props last, so a `data-slot` passed to it replaces its own: use another `data-*` hook.
- vaul and Sonner inject styles after the app's, so overrides repeat their attributes and stay unlayered; libraries set durations inline, so the reduce-motion block is unlayered `!important`.
- An exclusion like `[data-field-look] *` goes in `:where(:not(...))`: a bare `:not()` adds weight, and twice lifted an inline-field rule over `record-name` and cut the name.
- `noDescendingSpecificity` is off: it compares only the last part of selectors, and every hit was harmless.
- `CommandList` has its own max height, so lists in sheets stopped short: `UncappedLists` lifts it.

## Phone sizes and tap areas

- Phone controls have an `::after` tap area taller than them, which scrolls an `overflow-x-auto` box: use `SegmentedScroller`.
- Tap areas grow with negative insets, and a translated box still overflows where it was laid out: a card sliding past the page width cut the scroll, so the Dashboard scroller clips x (`Page.tsx`).
- A phone tab page clips its panel sideways (`TabPages`, `SlidePanel`): a tab dragged right widened the page, so it could scroll sideways.
- The desktop root font is 112.5%, so a rem threshold on the main width counts 18px rems.

## Layout

- `z-10` content ties with a sticky section nav and draws over it: `isolate` on the card around the rows.
- A sticky cell needs an opaque fill, so row hover is a `background-image` over `--row-fill`; `td[data-pinned]` clips its background to the padding box, or it covered the row rule at a fractional y.
- A sticky header's bottom line is an inset shadow: with collapsed borders a border stays where the row was.
- A fixed bar inside a page pins to its container, so the phone New page portals its Save bar to `body`.
- A `truncate` span at a button's default line height clips descenders: phone roles at the body step take a taller line (`tokens.test.ts` guards it).
- Chrome breaks before an inline-block after text, even with a word joiner: `text-wrap: pretty` keeps a record name's last word with its link icon.
- Chrome leaves a textarea's end padding out of its scroll width: the picker search draws its end space as a transparent border (`--line-end`, `data-picker-search`).
- A wrapped `max-content` box stays as wide as its `max-width`: `fitToLines` narrows the toast title.
- A phone sheet is bottom-anchored, so a height change moves its top under the thumb: a picker page never shrinks while shown (`held-height.ts`); `Comparison` keeps its tallest state's height with an inert copy.
- On the phone New page the tab bar stays hidden after a field blurs, or it jumps under the finger on Save.
- Masonry sets each card's row span from a `ResizeObserver` (`use-masonry.ts`): native masonry is not in Chromium (as of 2026-12-04).
- Pipeline tiles get their columns from `tileGrid` and a `ResizeObserver`, not `auto-fit`: `auto-fit` leaves a framed empty cell or a lone tile.
- `DataTable` measures each column's content and keeps a fixed layout: with `table-layout: auto` the columns shift as a long list scrolls, since only the rows on screen exist. Widths only grow until the columns change (`useContentWidths`).
- `SlidePanel`'s inner `<div data-pager>` needs `bounded` (`md:min-h-0`) around desktop scroll containers (`DataTable`, `Kanban`), or `@tanstack/react-virtual` mounts every row (`TabPages.tsx`, `EntityList.tsx`).
- `LinkedRecordRow` with `twoLines` puts the min height on the link too: the li's min height includes its border, so a one-line row came out 1px short.

## Restyle cost

- `[data-pager] { translate: 0 }` keeps each sliding part a containing block, so a swipe's per-frame translate does no layout; a switch from `none` cost 60 ms at 4x CPU (as of 2026-12-07).
- Radix sets `--removed-body-scroll-bar-size` on `body`, restyling the page: 0px on `:root` stops it, and `--held-height` is `inherits: false`.
- A `:root:has()` rule ran on every DOM insert: `markedOnRoot` sets an attribute instead.
- A size container nothing queried skipped a header's relayout (blank Widget titles, `CardHeader`).
- `@source not inline("container")` stops Tailwind generating unused `.container` from JS identifiers, which caused a 45-70 ms style recalc spike at `80rem` (`1280px`) (as of 2026-12-23).
- Never write a bare `:has(...)` inside `@container main`: it checks every element on every page at container breakpoints (`[data-slot=record-columns][data-has-panel]`, `Page.tsx`).
- `--table-gutter-x`, `--table-gutter-y` and `--row-fill` are `inherits: false`, since inherited ones restyled every row or cell. The part that reads one (`::after`, `[data-pinned]`) must say `inherit`, or it gets the initial value.
- `--table-box` lives on `[data-slot=table-add-body]`, not `table-frame`, for the same reason (`DataTable.tsx`).
- `--calendar-room` and `--calendar-hour` stay `inherits: false` on `calendar-grid`: inheriting them restyled every item on height resize (as of 2026-12-23).
- Off-screen Calendar `[data-beside]` panes use `content-visibility: hidden` and items use fit attributes instead of size containers: 220 containers stalled resize (as of 2026-12-23).
