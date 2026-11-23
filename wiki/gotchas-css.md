# Gotchas: CSS and browsers

_Kind: current. Cap: 60 lines._

Traps in CSS, Tailwind, generated shadcn pieces and browsers, and the reason behind rules that look needless. Rules are in `apps/web/src/index.css` unless a file is named.

## Tailwind and specificity

- A token class passed into a generated piece kept the piece's own size: the `cn` package's default merger does not know custom theme names. The app's merger lists the tokens (`cn`, `apps/web/src/lib/utils.ts`); a new type, spacing, radius or opacity token joins its lists.
- Tailwind's `@theme` drops a variant's value for a name it does not own, so the phone override of `--text-sm` sits in a plain `:root` block. Moved into `@theme` it is silently lost.
- The ghost button's color is set unlayered and beats a class: an accent or radius on one needs `!`.
- A Radix menu or tooltip trigger replaces a button's `data-slot`, so the button look keys on `data-variant` and `data-size`. A rule on `[data-slot="button"]` misses every button used as a trigger.
- `Field` spreads props last, so a `data-slot` passed to it replaces its own. Use another `data-*` flag as a CSS hook.
- vaul and Sonner inject their styles after the app's, so a rule that changes their timing or width repeats the library's attributes and stays unlayered.
- Libraries set durations inline, so the reduce-motion block is unlayered `!important`.
- Lint fails on a warning (`biome lint --error-on-warnings`), so an `!important` needs a `biome-ignore` that says why. `noDescendingSpecificity` is off (`biome.json`): it compares only the last part of two selectors, and every hit was a pair of rules where order changes nothing.
- `CommandList` carries its own max height, so a list in a sheet or a menu page stopped short: `UncappedLists` (`PickerMenu.tsx`) lifts it.

## Phone tap areas

- On a phone every button, tab and segment has an `::after` tap area taller than the control. In an `overflow-x-auto` box, which makes `overflow-y` auto too, the overhang scrolls a few pixels up and down. Use `SegmentedScroller`, or `overflow-y-hidden` with padding that holds the tap area.
- A tap-target check that reads a button's box flags falsely for the same reason: check with `elementFromPoint`.
- The tap area on Details, facts and option rows grows with negative insets, not a translate: a translated box still overflows where it was laid out.
- iOS Safari zooms the page when a focused input's text is under 16px, so phone input text stays at the phone body step or larger.

## Layout

- Content raised with `z-10` ties with a config page's sticky section nav and draws over it while scrolling: `isolate` on the card around the rows, as `RowsCard` does.
- In Details a date box is `flex: 1 1 0`, so a width on it does nothing; size it with `flex-basis`.
- A sticky cell needs an opaque fill but the row hover is see-through, so hover is laid over the page color as a `background-image` of `--row-fill`.
- The line under a sticky table header is an inset shadow, not a border: with collapsed borders the border stays where the row was laid out.
- A fixed bar inside a page pins to the page's container, not the window. The phone New page portals its Save bar to `body` (`FormBar`).
- An inline-flex box whose child is clipped takes its bottom edge as its baseline and sits a pixel low beside text: `align-top` (`ColorOption`).
- A button's line box is only as tall as its text, so a `truncate` span at the default line height clips descenders (`FilterChips.tsx`).
- A `max-content` box whose text wraps stays as wide as its `max-width`, not its longest line, so a two-line toast sat off center with a gap on the right. `fitToLines` (`undo.tsx`) narrows the toast title to its widest line.
- On the phone sheet `Comparison` keeps the height of its tallest state: an inert, invisible copy of the Between layout under a single-box condition, and a hidden hint that keeps its line. The sheet is bottom-anchored, so a height change moved every control above the tapped one (84 px on Between); a desktop popover grows downward and skips this. An error line still grows it.
- A picker sheet keeps the height it had when its first sub-page opened (`hold` in `PickerSheet`, `PickerSurface.tsx`), so a short page like Group leaves room under it: the sheet is bottom-anchored, and sizing it per page moved its top on every page change. A desktop popover grows downward and sizes per page.
- A Filter menu row's label is capped at `--spacing-filter-label` and does not shrink: with both spans shrinking, "Last Contact" was cut to "Last Con…" before its value (`FilterButton.tsx`).
- On touch the tab bar hides while a text field has focus. On the phone New page it stays hidden: coming back as a tap on Save takes focus, it would jump up under the finger.

## Browsers

- `window.innerWidth` disagreed with Tailwind's `md:` classes on a zoomed window: it is rounded. Ask `matchMedia` the query the classes compile to (`useBelow`).
- The page's `color-scheme` meta says dark, so date inputs take `color-scheme: light` in the light theme, or the native picker draws dark.
- Android Chrome draws date and time inputs as a menu list (`appearance`) with its own arrow at the end, not the `::-webkit-calendar-picker-indicator` the phone rules hide, and emulation never shows it: it sat under the Clear X. Every date, time and date-time box takes `appearance: none`, and on touch `DateBox` draws the app's own picker icon instead; `ui-check` flags a native look.
- A date box that pads for Clear only on focus moved its picker icon under the pointer on mousedown, so a second click cleared the date. A clearable box keeps Clear's room at rest and only hides the button (`--date-clear`); `ui-check` focuses each box to catch a move.
- Chrome Autofill ignores `autocomplete="off"` when it guesses a field's type from its name, id, label or placeholder; a plain name like "email" brings back the user's own address. Keep names scoped (`inputName`; `docs/agents/research/chrome-autofill.md`).
- Chromium's datetime-local AM/PM field and picker icon sit in a UA shadow root: measure them with CDP `DOM.getDocument({ pierce: true })`.
- A date input that starts empty fires no change for a partly typed day, so the filter's date box is read again on blur; jsdom cannot show it (`DateFilter.tsx`).
- Reading layout makes the browser apply the segmented thumb's start position before its transition turns back on. The `getBoundingClientRect()` call looks like a no-op; without it the thumb jumps (`SegmentedControl.tsx`).
- With mandatory snapping, Chrome re-snaps to the same column after a layout change, so a column revealed beside a picked-up card at the board's end pulled that card's column to the center. The phone board stops snapping while a card is dragged, and keyboard moves center their column instead (`Board`, `Kanban.tsx`).
- In forced colors the fill is dropped and only borders draw: the thumb's transparent border is what marks the chosen choice in high contrast.
