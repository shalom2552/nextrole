# Motion

_Topic page, cap 80. How things move here and why; the pieces are in the code._

## Rules

- Move things with `translate`, `scale` and `opacity`: box offsets and `height` run on the main thread and freeze under a heavy render.
- Height is the one exception: it slides through `components/height-motion.ts`, never a hand-made animation.
- Reduce motion: script animations ask `canMove` first; CSS ones are stopped by the unlayered reduce-motion block.
- A surface that closes keeps its last content until it is gone: `useLast` for the value, `useExit` for the node.

## Shared pieces

| Need | Piece |
| --- | --- |
| Start a script animation safely | `startOnNextFrame` in `settings/motion.ts` |
| Durations and easings from the tokens | `timing`, `easingOf` in `settings/motion.ts` |
| Grow or shrink a box | `slideHeight`, `slideHeightFrom`, `useHeightSlide` in `components/height-motion.ts` |
| Sliding highlight | `useSlidingThumb` in `components/sliding-thumb.tsx` |
| Items sliding to a new place | `useFlip` in `components/use-flip.ts` |
| Rows entering, leaving and resizing | `dashboard/row-motion.ts` |

## Traps

- An animation started in a long render ends before its first frame: Chrome gives it the stale frame time, and the next frame too.
- `startOnNextFrame` is the way around for script animations: hold the first pose with `fill: "backwards"`, pause, set `startTime` in the next frame.
- `restartCssAnimationsOnTheirFrame` does the same for every CSS keyframe animation; it skips delayed ones, since `animationstart` fires after the delay.
- `useCurrentItem` reads the resolved location: with the pending one the leaving page's nav slides unseen and the arriving one has nothing to slide from.
- `useFlip` on the Kanban waits for the move to reach the board: the write lands a few renders after the drop, so the first render has nothing to slide.
- A waiting `useFlip` snapshot is dropped on scroll, resize or timeout: its boxes are viewport places and would slide every card.
- `slideHeight` uses `flushSync`, so it is for event handlers only; a change that can come from focus in a commit uses `useHeightSlide` and `mark`.
- `useFlip` cancels its running slides before it measures: a running `translate` is part of the measured box.
- A frame per render counts: `PickerSurface` measures its side once on open and keeps it while closing, or the popover flips sides as it fades.
- Test stubs of `Animation` need `pause` and `addEventListener`.

## Choices

- The rich text toolbar lies over the bottom of its frame and the text pads under it: a toolbar row made every note taller on focus.
- A record title rests on one line and opens whole on focus: a second button in the header wrapped it and moved the page.
- The repeat row keeps its two-line height open and closed, so opening the well does not move it.
- Only the Calendar skeleton fades in late: on record pages a late fade showed half-drawn for a few frames before the content.
