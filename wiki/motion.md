# Motion

_Topic page, cap 80. How things move here and why; the pieces are in the code._

## Rules

- Move things with `translate`, `scale` and `opacity`: box offsets and `height` run on the main thread and freeze under a heavy render.
- Container resize is the exception: boxes slide height or width through `components/height-motion.ts`, inline fold wells (`[data-slot="fold-well"]`) use CSS keyframes, `[data-slot="record-columns"]` transitions its panel track, and rows use `row-motion.ts`.
- Reduce motion: script animations ask `canMove` first; CSS ones are stopped by the unlayered reduce-motion block.
- A surface that closes keeps its last content until it is gone: `useLast` for the value, `useExit` for the node.

## Shared pieces

| Need | Piece |
| --- | --- |
| Start a script animation safely | `startOnNextFrame` in `settings/motion.ts` |
| Durations and easings from the tokens | `timing`, `easingOf` in `settings/motion.ts` |
| Grow or shrink a box | `slideHeight`, `slideHeightFrom`, `useHeightSlide`, `slideWidthFrom`, `useWidthSlide` in `components/height-motion.ts` |
| Content folding open in place | `FoldWell` in `components/FoldWell.tsx` |
| Clamped text with fading mask | `Fold`, `FoldContent`, `FoldTrigger` in `components/Fold.tsx`, `FoldButton` in `components/FoldButton.tsx` |
| Scroll edge fade masks | `useScrollEdges`, `useSidewaysWheel` in `components/scroll-edges.ts` |
| Sliding highlight | `useSlidingThumb` in `components/sliding-thumb.tsx` |
| Horizontal tab or page slide | `TabPages`, `SlidePanel` in `components/TabPages.tsx`, `useTabSlide`, `useSlides` in `components/tab-slide.ts` |
| Touch swipe and page snapping | `usePager` in `components/pager.ts`, `pageTurn` in `components/swipe.ts` |
| Move a mounted node without remounting | `useMovingNode`, `MovingPlace` in `components/moving-node.tsx` |
| Items sliding to a new place | `useFlip` in `components/use-flip.ts` |
| Crossfade between two icons | `IconSwap` in `components/IconSwap.tsx` |
| Pulse a confirmation mark once | `useConfirmPulse` in `components/confirm-pulse.ts` |
| Rows entering, leaving and resizing | `dashboard/row-motion.ts` |

## Traps

- An animation started in a long render ends before its first frame: Chrome gives it the stale frame time, and the next frame too (as of 2026-12-14).
- `startOnNextFrame` is the way around for script animations: hold the first pose with `fill: "backwards"`, pause, set `startTime` in the next frame.
- `restartCssAnimationsOnTheirFrame` does the same for CSS keyframe animations that start more than two frames late; it skips delayed ones, since `animationstart` fires after the delay.
- It leaves alone an animation of only `opacity`, transforms and filters (the picker and tooltip fades carry a `filter` keyframe), and one that started on time: the GPU runs those on its own clock, and a restart shows as a flash before a sheet slides, a scrim dims or a picker fades.
- `useCurrentItem` reads the resolved location: with the pending one the leaving page's nav slides unseen and the arriving one has nothing to slide from.
- `useFlip` slides on the first render after its snapshot and then drops it: the boxes are viewport places, stale after any scroll.
- On the Kanban `useFlip` is called after the hooks that set the board's scroll, so it measures the final places.
- `useHeightSlide` takes its start height from a `ResizeObserver`, not from the event: in a focus event the box already has its new height.
- `slideHeightFrom` cancels the box's running slide before it measures: a running slide is the measured height, and a reversed fold would not move.
- `slideHeight` uses `flushSync`, so it is for event handlers only; a change that can come from focus in a commit uses `useHeightSlide`.
- `useFlip` cancels its running slides before it measures: a running `translate` is part of the measured box.
- A frame per render counts: `PickerSurface` measures its side once on open and keeps it while closing, or the popover flips sides as it fades.

## Choices

- The rich text toolbar lies over the bottom of its frame and the text pads under it: a longer note slides taller by the toolbar. On a Dashboard note the text box ends at the toolbar instead, so the card keeps its height on focus and the scrollbar stays in the text. A press on the toolbar keeps focus in the text.
- A record title that can be edited rests on one line and slides open on focus: a second button in the header wrapped it and moved the page. A computed title has no focus, so it shows whole.
- Only the Calendar skeleton fades in late: on record pages a late fade showed half-drawn for a few frames before the content.
