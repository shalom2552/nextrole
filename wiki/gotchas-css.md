# Gotchas: CSS and browsers

_Cap: 60 lines._

Traps in CSS, Tailwind, generated shadcn pieces and browsers, and why rules that look needless stay. Rules are in `apps/web/src/index.css` unless a file is named.

## Tailwind and specificity

- Tailwind's `@theme` drops a variant's value for a name it does not own, so the phone `--text-sm` sits in a plain `:root` block.
- The ghost button's color and `[data-slot=card]`'s border are unlayered and beat a class: an accent or radius on a ghost button needs `!`.
- A Radix trigger replaces a button's `data-slot`, so the button look keys on `data-variant` and `data-size`. Radix unmounts a closed piece a frame after its exit ends, so `--animate-out` ends `forwards` or the piece flashes back.
- `Field` spreads props last, so a `data-slot` passed to it replaces its own: use another `data-*` hook.
- vaul and Sonner inject styles after the app's, so overrides repeat their attributes and stay unlayered; libraries set durations inline, so the reduce-motion block is unlayered `!important`.
- An exclusion like `[data-field-look] *` goes in `:where(:not(...))`: a bare `:not()` adds weight, and twice lifted an inline-field rule over `record-name` and cut the name.
- `noDescendingSpecificity` is off: it compares only the last part of selectors, and every hit was harmless.
- `CommandList` has its own max height, so lists in sheets stopped short: `UncappedLists` lifts it.

## Phone tap areas

- Phone controls have an `::after` tap area taller than them, which scrolls an `overflow-x-auto` box: use `SegmentedScroller`.
- A tap-target check that reads a button's box flags falsely: check with `elementFromPoint`, on an enabled button (a disabled `Button` has `pointer-events: none`).
- Tap areas grow with negative insets: a translated box still overflows where it was laid out. A card sliding past the phone page width grew the layout viewport and cut the scroll, so the Dashboard scroller clips x (`Page.tsx`).
- iOS Safari zooms on a focused input under 16px, so phone input text stays at the phone body step or larger.

## Layout

- `z-10` content ties with a sticky section nav and draws over it: `isolate` on the card around the rows.
- In Details a date box is `flex: 1 1 0`, so a width does nothing: use `flex-basis`.
- A sticky cell needs an opaque fill, so row hover is a `background-image` over `--row-fill`; at a fractional y it covered the collapsed row rule, so `td[data-pinned]` clips its background to the padding box.
- A sticky header's bottom line is an inset shadow: with collapsed borders a border stays where the row was.
- A fixed bar inside a page pins to its container, so the phone New page portals its Save bar to `body`.
- A `truncate` span at a button's default line height clips descenders: phone roles at the body step take a 1.25rem line (`tokens.test.ts` guards it).
- Chrome breaks before an inline-block after text, even with a word joiner: `text-wrap: pretty` keeps a record name's last word with its link icon.
- Chrome leaves a textarea's end padding out of its scroll width, so long text ends under the cap: the picker search draws its end space as a transparent border (`--line-end`, `data-picker-search`).
- A wrapped `max-content` box stays as wide as its `max-width`: `fitToLines` narrows the toast title.
- A phone sheet is bottom-anchored, so a height change moves its top under the thumb: a picker page never shrinks while shown (`held-height.ts`). `Comparison` keeps the height of its tallest state likewise, with an inert copy of the Between layout.
- On the phone New page the tab bar stays hidden after a field blurs, or it jumps under the finger on Save.
- Masonry sets each card's row span from a `ResizeObserver` (`use-masonry.ts`): native masonry is not in Chromium (as of 2026-12-04).
- Pipeline tiles get their columns from `tileGrid` and a `ResizeObserver`, not `auto-fit`: `auto-fit` leaves a framed empty cell or a lone tile.
- `LinkedRecordRow` with `twoLines` puts the min height on the link too: the li's min height includes its border, so a one-line row came out 1px short.

## Browsers

- Native controls (the date box's calendar glyph, scrollbars) take their colors from the `color-scheme` meta, which `public/theme.js` and `applyTheme` set per theme: no per-input `color-scheme` rule.
- Android Chrome draws date inputs as a menu with its own arrow, unseen in emulation: date boxes take `appearance: none`.
- Chrome Autofill ignores `autocomplete="off"` when it guesses a field from its name: keep names scoped (`inputName`).
- Chromium's datetime-local AM/PM field sits in a UA shadow root: measure it with CDP `DOM.getDocument({ pierce: true })`.
- A worded date box (`[data-worded]`) has no color transition: with one, the typed date faded out under the words and both showed at once.
- An empty date input fires no change for a partly typed day, so the filter's date box is read again on blur.
- An animation started in a long render ends before the first frame: CSS transitions and WAAPI both take the stale frame time, and so does the first frame after it. `useSlidingThumb` holds the first pose and sets `startTime` from `performance.now()` in the next frame, and slides by `translate` and `scale` because box offsets run on the main thread and a heavy render freezes them. CSS keyframe animations get the same reset for the whole app in `restartCssAnimationsOnTheirFrame`; it skips delayed ones, since `animationstart` fires after the delay and a reset would run the delay again. `useCurrentItem` reads the resolved location: with the pending one a leaving page's nav slides unseen and the arriving one has nothing to slide from.
- Chrome scroll snap: mandatory snapping re-snaps after a layout change, so the phone board stops snapping during a drag; any `scroll-snap-type` stops a fling at the next point, so a swipe across Stages needs JS (as of 2026-11-30).
- `[data-pager] { translate: 0 }` keeps each sliding part a containing block, so a swipe's per-frame translate does no layout; a switch from `none` cost a 60 ms layout at 4x CPU (as of 2026-12-07).
- A phone tab page clips its panel sideways (`TabPages`): a tab dragged right widened the page, so it could scroll sideways.
- The desktop root font is 112.5%, so a rem threshold on the main width counts 18px rems.
- Chrome drops focus to `body` when a focused element's row is moved in the DOM; jsdom keeps it, so a test of a moved row blurs as Chrome does (`blurIfMoved`, `kinds/reminders.test.tsx`). React then refocuses it after its commit.
- `[data-tint]` clamps lightness with `oklab(from …)`: Chrome read `oklch(from …)` at chroma near 0.02 as hue `none` and drew it red (as of 2026-11-29).
- In forced colors only borders draw: the thumb's transparent border marks the chosen choice.
- Chrome draws a border under 1px as 1px, so animating `border-width` to 0 jumps at the end: `row-motion.ts` animates height down to the border with a matching negative margin.
- Page-wide restyles: Radix sets `--removed-body-scroll-bar-size` on `body` (0px on `:root` stops it; `--held-height` is `inherits: false`); a `:root:has()` rule ran on every DOM insert (`markedOnRoot` sets an attribute instead).
- Size containers: one nothing queried skipped a header's relayout (blank Widget titles, `CardHeader`); `cqh` in `--calendar-hour` re-laid the whole Calendar on any layout, so `WeekGrid` sets `--calendar-height`.
