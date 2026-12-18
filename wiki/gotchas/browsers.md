# Gotchas: browsers

_Cap: 60 lines._

Where a browser differs from another, from emulation or from the spec, and the code that answers it. Slides and fades that skip or freeze: [motion](../motion.md).

## Forms and native controls

- Native controls (the date box's calendar glyph, scrollbars) take their colors from the `color-scheme` meta, set per theme by `public/theme.js` and `applyTheme`: no per-input `color-scheme` rule.
- Android Chrome draws date inputs as a menu with its own arrow, unseen in emulation: date boxes take `appearance: none`.
- Chrome Autofill ignores `autocomplete="off"` when it guesses a field from its name: keep names scoped (`inputName`).
- A worded date box (`[data-worded]`) has no color transition, or the typed date faded under the words.
- An empty date box fires no change for a partly typed day, so the filter's box is read again on blur.
- iOS Safari zooms on a focused input under 16px, so phone input text stays at the phone body step or larger.

## Drawing

- `[data-tint]` clamps lightness with `oklab(from …)`: Chrome read `oklch(from …)` at chroma near 0.02 as hue `none` and drew it red (as of 2026-11-29).
- Lines are borders, not 1px fills (`MenuRule`, `ui/separator`, card headers): a Firefox-based browser dropped the fills in menus while Chrome drew them (as of 2026-12-18).
- In forced colors only borders draw: the thumb's transparent border marks the chosen choice.
- Chrome draws a border under 1px as 1px, so animating `border-width` to 0 jumps at the end: `row-motion.ts` animates height down to the border with a matching negative margin.

## Scroll and focus

- Chrome scroll snap: mandatory snapping re-snaps after a layout change, so the phone board stops snapping during a drag; any `scroll-snap-type` stops a fling at the next point, so a swipe across Stages needs JS (as of 2026-11-30).
- Chrome's scroll anchoring follows a row as the spacer above grows: `overflow-anchor: none` on scroll containers.
- Chrome drops focus to `body` when a focused element's row is moved in the DOM; React then refocuses it after its commit. Tests: [tests](tests.md) "jsdom".
- Chrome decides at touchstart whether a touch's moves can be canceled, so a listener added on pointerdown is too late: `hold` keeps a no-op one on window.
