# #119 Lighter Screens: Drawing Speed Report

Measured on a fresh production build served from `perf_s` (re-seeded against the current schema: 300 Applications, 200 Contacts, 100 Organizations, 600 Interactions, 101 Notes, 86 Blocks including 10 weekly routines, 300 Tasks). Each case runs 1 warm-up followed by 3 measured runs; tables report the median across runs.

## Environment and Target

- **Desktop**: Headless Chromium, 1440x900, 1x CPU (host Intel i7-6700K @ 4.00 GHz). Resize sweeps run 40 steps: `1440x900 <-> 960x700` (crossing layout breakpoints) and `1440x900 <-> 1080x700` (within desktop).
- **Phone**: Pixel 7 emulation, 412x915, touch, 6x CPU throttle, Slow 4G.
- **Target** (#119): 60 fps (~16.7 ms/frame), no frame over 50 ms on a mid laptop.

---

## Baseline (before any changes)

### Desktop (1x CPU, production build)

| Case | Status | rAF med / p95 / worst | Step med / p95 / worst | Worst LoAF | Style (count) | Layout (count) | Script | DOM nodes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Resize: Long list `/interactions` (W+H, 1440<->1080) | FAIL | 33.4 / 400.1 / 800 ms | 301.3 / 741.1 / 851.7 ms | 775.0 ms | 11,298 ms (84) | 225 ms (80) | 20.8 ms | 15,664 |
| Resize: Long list `/applications` (W+H, 1440<->1080) | FAIL | 16.8 / 216.6 / 500 ms | 210.1 / 525.3 / 529.3 ms | 479.4 ms | 7,489 ms (84) | 135 ms (80) | 16.1 ms | 12,035 |
| Resize: Calendar Week (W+H, 1440<->960) | FAIL | 16.8 / 150 / 366.7 ms | 116.5 / 347.2 / 397.0 ms | 376.3 ms | 4,448 ms (6,470) | 466 ms (99) | 283.2 ms | 2,804 |
| Resize: Calendar Week (W+H, 1440<->1080) | FAIL | 16.8 / 116.7 / 349.9 ms | 118.1 / 335.6 / 378.8 ms | 363.0 ms | 4,158 ms (5,479) | 377 ms (89) | 258.3 ms | 2,804 |
| Resize: Calendar Week (W-only, 1440<->1080) | FAIL | 16.7 / 66.7 / 333.3 ms | 43.0 / 294.6 / 360.0 ms | 337.5 ms | 1,624 ms (5,456) | 353 ms (89) | 244.7 ms | 2,804 |
| Resize: Kanban `/pipeline` (W+H, 1440<->960) | FAIL | 16.7 / 150 / 183.3 ms | 19.5 / 209.0 / 218.6 ms | 181.9 ms | 600 ms (64) | 124 ms (98) | 22.3 ms | 4,273 |
| Resize: Kanban `/pipeline` (W+H, 1440<->1080) | FAIL | 16.7 / 16.8 / 150 ms | 17.1 / 173.7 / 193.1 ms | 159.3 ms | 327 ms (44) | 64 ms (80) | 8.3 ms | 4,273 |
| Resize: Dashboard `/` (W+H, 1440<->960) | FAIL | 16.7 / 66.7 / 100 ms | 21.6 / 115.2 / 141.2 ms | 92.4 ms | 547 ms (234) | 146 ms (114) | 318.8 ms | 1,293 |
| Resize: Dashboard `/` (W+H, 1440<->1080) | FAIL | 16.7 / 50 / 66.7 ms | 17.4 / 90.4 / 101.7 ms | 86.2 ms | 360 ms (137) | 92 ms (92) | 236.0 ms | 1,293 |
| Switch: Saved view (`All -> By stage`) | FAIL | 16.7 / 33.3 / 1,200 ms | - | 1,164.2 ms | 842 ms (25) | 55 ms (3) | 212.3 ms | 10,576 |
| Switch: Applications `Calendar -> Table` | FAIL | 16.7 / 66.8 / 66.8 ms | - | 1,152.4 ms | 915 ms (28) | 63 ms (4) | 395.1 ms | 12,035 |
| Switch: Applications `Table -> Board` | FAIL | 16.7 / 50 / 50 ms | - | 243.8 ms | 930 ms (32) | 34 ms (9) | 309.7 ms | 4,336 |
| Switch: Applications `Board -> Calendar` | FAIL | 16.7 / 66.6 / 66.6 ms | - | 80.8 ms | 34 ms (23) | 8 ms (3) | 208.1 ms | 1,656 |
| Switch: Calendar `Day -> Month` | FAIL | 16.7 / 216.7 / 216.7 ms | - | 230.7 ms | 170 ms (25) | 21 ms (4) | 121.3 ms | 2,672 |
| Switch: Calendar `List -> Week` | FAIL | 16.7 / 183.4 / 183.4 ms | - | 206.7 ms | 199 ms (311) | 21 ms (7) | 180.3 ms | 2,804 |
| Switch: Calendar `Month -> List` | FAIL | 16.7 / 116.6 / 116.6 ms | - | 134.8 ms | 18 ms (28) | 3 ms (5) | 143.4 ms | 748 |
| Switch: Calendar `Week -> Day` | FAIL | 16.7 / 100.1 / 100.1 ms | - | 121.8 ms | 45 ms (64) | 6 ms (6) | 100.3 ms | 808 |
| Switch: Notes (`All -> Reminders`) | FAIL | 16.7 / 50 / 50 ms | - | 73.6 ms | 16 ms (21) | 4 ms (1) | 51.5 ms | 877 |
| Open record (warm): Application from list | FAIL | 16.7 / 99.9 / 116.7 ms | - | 145.6 ms | 86 ms (33) | 9 ms (11) | 153.3 ms | 730 |
| Open record (warm): Contact from list | FAIL | 16.7 / 83.3 / 83.3 ms | - | 104.0 ms | 76 ms (29) | 10 ms (11) | 106.9 ms | 706 |
| Open record (warm): Note from Notes | FAIL | 16.7 / 50 / 50 ms | - | 63.5 ms | 45 ms (23) | 5 ms (8) | 58.0 ms | 435 |
| Type in note: 40 chars in rich Note | PASS | 16.7 / 16.8 / 16.8 ms | key 12.1 / 18.6 / 22.6 ms | 0 ms | 0 ms (0) | 11.5 ms (42) | 222.5 ms | 412 |

### Phone (Pixel 7, 6x CPU throttle, production build)

| Case | rAF med / p95 / worst | Key med / p95 / worst | Worst LoAF | Style (count) | Layout (count) | Script | DOM nodes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Open record (warm): Application from list | 16.7 / 233.3 / 749.9 ms | - | 737.8 ms | 458 ms (40) | 91 ms (11) | 685.7 ms | 583 |
| Open record (warm): Contact from list | 16.7 / 266.7 / 699.9 ms | - | 701.8 ms | 429 ms (48) | 93 ms (12) | 645.1 ms | 560 |
| Open record (warm): Note from Notes | 16.7 / 200 / 333.3 ms | - | 340.1 ms | 194 ms (28) | 32 ms (7) | 352.7 ms | 290 |
| Type in note: 40 chars in rich Note | 16.7 / 16.8 / 33.4 ms | 29.0 / 40.4 / 63.9 ms | 56.8 ms | 0 ms (0) | 50 ms (42) | 848.5 ms | 267 |
| Switch: Calendar `Week -> Day` | 16.7 / 266.6 / 1,599.9 ms | - | 1,605.2 ms | 3,866 ms (109) | 66 ms (16) | 2,011.4 ms | 575 |
| Switch: Calendar `List -> Week` | 16.7 / 383.4 / 1,350 ms | - | 1,357.9 ms | 1,770 ms (206) | 74 ms (11) | 1,325.9 ms | 983 |
| Switch: Calendar `Month -> List` | 16.7 / 199.9 / 1,133.2 ms | - | 1,143.7 ms | 1,065 ms (79) | 35 ms (19) | 1,511.5 ms | 594 |
| Switch: Calendar `Day -> Month` | 16.7 / 250 / 533.3 ms | - | 538.4 ms | 1,201 ms (74) | 37 ms (10) | 651.8 ms | 894 |
| Switch: Saved view (`All -> By stage`) | 16.7 / 33.3 / 533.2 ms | - | 538.5 ms | 465 ms (38) | 23 ms (6) | 232.2 ms | 1,097 |
| Switch: Notes (`All -> Reminders`) | 16.7 / 33.3 / 33.3 ms | - | 158.0 ms | 158 ms (34) | 38 ms (8) | 262.4 ms | 709 |

---

## Changes and Before / After Numbers (biggest gain first)

### Change 1: Restore desktop windowing on Tables and Kanban boards + non-inheriting table measurements

- **Root cause**: `SlidePanel`'s inner `<div data-pager>` (`apps/web/src/components/TabPages.tsx`) lacked `md:min-h-0`, so desktop tables and Kanban boards grew to full content height (`13,538 px` on `/applications`, `27,038 px` on `/interactions`, `15,120 px` on `/pipeline`), causing `@tanstack/react-virtual` to mount all 300-600 rows/cards at once. On every resize and scroll tick, `DataTable` also wrote inherited `--table-gutter-x`, `--table-gutter-y`, and `--table-box` onto `[data-slot="table-frame"]`, forcing full-subtree style recalculation.
- **Fix**: Added `bounded` (`md:min-h-0`) on `SlidePanel` for `EntityList`; registered `--table-gutter-x` and `--table-gutter-y` with `inherits: false`; scoped `--table-box` to `[data-slot="table-add-body"]` only and skipped unchanged writes.

| Case (Desktop 1x) | Before (step med / worst, LoAF, style, DOM) | After Change 1 |
| --- | --- | --- |
| Resize: `/interactions` | 301.3 / 851.7 ms, LoAF 775 ms, style 11,298 ms, 15,664 DOM | 16.9 / 69.1 ms, LoAF 63.9 ms, style 148.9 ms, 1,030 DOM |
| Resize: `/applications` | 210.1 / 529.3 ms, LoAF 479.4 ms, style 7,489 ms, 12,035 DOM | 16.9 / 91.0 ms, LoAF 84.0 ms, style 173.1 ms, 1,487 DOM |
| Resize: `/pipeline` (1440<->1080) | 17.1 / 193.1 ms, LoAF 159.3 ms, style 327 ms, 4,273 DOM | 16.9 / 84.6 ms, LoAF 76.1 ms, style 174.7 ms, 1,453 DOM |
| Switch: Saved view (`All -> By stage`) | rAF worst 1,200 ms, LoAF 1,164.2 ms, style 842 ms, 10,576 DOM | rAF worst 66.7 ms, LoAF 84.7 ms, style 36.8 ms, 1,273 DOM |
| Switch: Applications `Calendar -> Table` | LoAF 1,152.4 ms, style 915 ms, 12,035 DOM | LoAF 104.1 ms, style 53.5 ms, 1,487 DOM |
| Switch: Applications `Table -> Board` | LoAF 243.8 ms, style 930 ms, 4,336 DOM | LoAF 65.8 ms, style 40.7 ms, 1,516 DOM |

### Change 2: Eliminate Calendar Week resize bottlenecks + unused `.container` media rule + universal `:has()`

- **Root cause**:
  - Calendar Week mounted 220 CSS size/inline-size containers across 3 weeks (`5,456-6,470` style recalcs per 40-step resize), rewrote inherited `--calendar-room` on `[data-slot="calendar"]` on every height step (`4,448 ms` style), and re-rendered `WeekCalendar` on every pixel of width change via `useGridScale` + unbounded `headBox` layout reads.
  - Tailwind v4 generated an unused `.container` utility (picked up from JS identifiers named `container`), emitting `@media (width >= 80rem)` (`1280px`) and triggering a 46-70 ms style recalc spike on every page crossing 1280 px.
  - Bare `:has(> [data-slot="record-panel"])` inside `@container main` evaluated against every element on every page at container breakpoints.
- **Fix**:
  - Added `@source not inline("container")` and scoped the record-panel width rule to `[data-slot="record-columns"][data-has-panel]`.
  - Made `--calendar-room` and `--calendar-hour` `inherits: false` on `[data-slot="calendar-grid"]` and sized Calendar items by `%` height.
  - Replaced per-item and per-day size containers with direct attribute toggles (`applyItemFits` and `data-day-*`) in `useGridScale` from cached CSS tokens, keeping React state in `useGridScale` limited to discrete `{ chipCap, minutes, least }` thresholds.
  - Set `content-visibility: hidden` on off-screen `[data-beside]` Calendar panes while not `[data-paging]` (and updated `MonthGrid`'s `useRows` to compute adjacent month rows from `[data-step='0']` in the browser).
  - Scoped `usePager` deferred neighbor drawing by view (`scope: view`) and memoized `WeekCalendar` and `CalendarPage` callbacks.

| Case (Desktop 1x) | Before | After Change 2 |
| --- | --- | --- |
| Resize: `/interactions` | 16.9 / 69.1 ms, LoAF 63.9 ms, style 148.9 ms | **PASS**: 16.9 / 25.9 ms, LoAF 0 ms, style 77.6 ms |
| Resize: `/applications` | 16.9 / 91.0 ms, LoAF 84.0 ms, style 173.1 ms | **PASS**: 17.2 / 30.7 ms, LoAF 0 ms, style 87.9 ms |
| Resize: `/pipeline` (1440<->1080) | 16.9 / 84.6 ms, LoAF 76.1 ms, style 174.7 ms | **PASS**: 16.8 / 29.4 ms, LoAF 0 ms, style 98.1 ms |
| Resize: Calendar Week (W+H, 1440<->960) | 116.5 / 397.0 ms, LoAF 376.3 ms, style 4,448 ms (6,470) | 25.8 / 96.9 ms, LoAF 91.3 ms, style 244 ms (143), >50 frames: 41 -> 1 |
| Resize: Calendar Week (W+H, 1440<->1080) | 118.1 / 378.8 ms, LoAF 363.0 ms, style 4,158 ms (5,479) | 22.0 / 92.7 ms, LoAF 86.0 ms, style 187 ms (117), >50 frames: 41 -> 1 |
| Resize: Calendar Week (W-only, 1440<->1080) | 43.0 / 360.0 ms, LoAF 337.5 ms, style 1,624 ms (5,456) | 18.5 / 97.8 ms, LoAF 85.2 ms, style 158 ms (92), >50 frames: 6 -> 1 |
| Switch: Calendar `Day -> Month` | LoAF 230.7 ms, style 170 ms | LoAF 102.6 ms, style 46.3 ms |
| Switch: Calendar `List -> Week` | LoAF 206.7 ms, style 199 ms (311) | LoAF 123.3 ms, style 77.9 ms (39) |
| Switch: Calendar `Week -> Day` | LoAF 121.8 ms, style 45.3 ms (64) | LoAF 80.3 ms, style 27.7 ms (28) |

### Change 3: Eliminate Dashboard per-pixel resize re-renders and masonry layout thrash

- **Root cause**: `DashboardPage` stored raw `contentWidth` in state, re-rendering every Widget on every resize pixel even though only the integer column count `fit` is used. `useMasonry` unconditionally cleared `minHeight`, rewrote `--card-rows`, and ran two forced layout passes on every card width change. `DashboardFrame` called `getComputedStyle` on every resize pixel.
- **Fix**: Derived `fit` directly in a ref callback (`onContentWidth`) in `DashboardPage`; skipped `useMasonry` `settle` when card block sizes did not change and skipped redundant style writes; cached computed `maxWidth` per `rem` in `DashboardFrame`.

| Case (Desktop 1x) | Before | After Change 3 |
| --- | --- | --- |
| Resize: Dashboard `/` (1440<->960) | 21.6 / 141.2 ms, LoAF 92.4 ms, style 547 ms (234), script 318.8 ms | 18.6 / 107.1 ms, LoAF 70.4 ms, style 172.8 ms (84), script 177.4 ms |
| Resize: Dashboard `/` (1440<->1080) | 17.4 / 101.7 ms, LoAF 86.2 ms, style 360 ms (137), script 236.0 ms | 17.5 / 74.9 ms, LoAF 57.7 ms, style 166.0 ms (61), script 140.0 ms, >50 frames: 2 -> 0 |

---

## Final Results (production build, shipped branch)

For the full post-fix metrics breakdown (including Layout, Script, DOM nodes, and Phone rAF/Key columns), see [119-lighter-screens-after.md](./119-lighter-screens-after.md).

### Desktop (1x CPU, production build)

| Case | Baseline -> Final (rAF med/p95/worst) | Baseline -> Final (Step med/worst) | Baseline -> Final (LoAF) | Baseline -> Final (Style) | Notes |
| --- | --- | --- | --- | --- | --- |
| Resize: `/interactions` | 33.4/400.1/800 -> **16.7/16.8/16.8 ms** | 301.3/851.7 -> **16.7/23.4 ms** | 775.0 -> **0 ms** | 11,298 -> **71.5 ms** | PASS (158x less style) |
| Resize: `/applications` | 16.8/216.6/500 -> **16.7/16.7/16.8 ms** | 210.1/529.3 -> **16.6/27.4 ms** | 479.4 -> **0 ms** | 7,489 -> **69.2 ms** | PASS (108x less style) |
| Resize: `/pipeline` (1440<->1080) | 16.7/16.8/150 -> **16.7/16.8/16.8 ms** | 17.1/193.1 -> **16.8/24.2 ms** | 159.3 -> **0 ms** | 327 -> **106.2 ms** | PASS |
| Resize: `/pipeline` (1440<->960) | 16.7/150/183.3 -> **16.7/16.8/33.3 ms** | 19.5/218.6 -> **16.8/57.1 ms** | 181.9 -> **0 ms** | 600 -> **122.7 ms** | 0 LoAFs; 57 ms step only at 1024px sidebar collapse |
| Resize: Calendar Week (W+H, 1440<->960) | 16.8/150/366.7 -> **16.7/33.3/66.7 ms** | 116.5/397.0 -> **21.4/85.9 ms** | 376.3 -> **81.2 ms** | 4,448 -> **215.3 ms** | >50 frames: 41 -> 1 (1280px side panel dock/undock) |
| Resize: Calendar Week (W+H, 1440<->1080) | 16.8/116.7/349.9 -> **16.7/33.3/66.7 ms** | 118.1/378.8 -> **19.1/84.1 ms** | 363.0 -> **79.7 ms** | 4,158 -> **176.0 ms** | >50 frames: 41 -> 1 (1280px side panel dock/undock) |
| Resize: Calendar Week (W-only, 1440<->1080) | 16.7/66.7/333.3 -> **16.7/33.3/66.7 ms** | 43.0/360.0 -> **19.6/89.6 ms** | 337.5 -> **77.1 ms** | 1,624 -> **152.4 ms** | >50 frames: 6 -> 1 (1280px side panel dock/undock) |
| Resize: Dashboard `/` (1440<->1080) | 16.7/50/66.7 -> **16.7/33.3/33.4 ms** | 17.4/101.7 -> **17.7/60.3 ms** | 86.2 -> **0 ms** | 360 -> **167.7 ms** | 0 LoAFs, 0 rAF > 50 ms; 60 ms step when `fit` remounts zones |
| Resize: Dashboard `/` (1440<->960) | 16.7/66.7/100 -> **16.7/49.9/50.1 ms** | 21.6/141.2 -> **18.5/100.1 ms** | 92.4 -> **62.7 ms** | 547 -> **207.8 ms** | >50 rAF: 6 -> 1 (1024px sidebar + zone change) |
| Type in note: 40 chars | 16.7/16.8/16.8 -> **16.7/16.7/16.8 ms** | key 12.1/22.6 -> **11.3/19.8 ms** | 0 -> **0 ms** | 0 -> **0 ms** | PASS |
| Switch: Saved view (`All -> By stage`) | 16.7/33.3/1,200 -> **16.7/16.8/50.1 ms** | - | 1,164.2 -> **74.5 ms** | 842 -> **30.3 ms** | 15.6x faster |
| Switch: Applications `Calendar -> Table` | 16.7/66.8/66.8 -> **16.7/83.3/83.3 ms** | - | 1,152.4 -> **99.8 ms** | 915 -> **47.1 ms** | 11.5x faster |
| Switch: Applications `Table -> Board` | 16.7/50/50 -> **16.7/16.7/50.0 ms** | - | 243.8 -> **56.8 ms** | 930 -> **32.0 ms** | 4.3x faster, 0 rAF > 50 ms |
| Switch: Applications `Board -> Calendar` | 16.7/66.6/66.6 -> **16.7/33.3/33.4 ms** | - | 80.8 -> **0 ms** | 34 -> **18.1 ms** | PASS |
| Switch: Calendar `Day -> Month` | 16.7/216.7/216.7 -> **16.7/66.7/66.7 ms** | - | 230.7 -> **92.8 ms** | 170 -> **64.4 ms** | 2.5x faster |
| Switch: Calendar `List -> Week` | 16.7/183.4/183.4 -> **16.7/100/100 ms** | - | 206.7 -> **120.8 ms** | 199 -> **70.5 ms** | 1.7x faster |
| Switch: Calendar `Month -> List` | 16.7/116.6/116.6 -> **16.7/116.6/116.6 ms** | - | 134.8 -> **141.7 ms** | 18 -> **19.1 ms** | Flat mount/unmount cost |
| Switch: Calendar `Week -> Day` | 16.7/100.1/100.1 -> **16.7/50.0/50.0 ms** | - | 121.8 -> **72.5 ms** | 45 -> **25.0 ms** | 1.7x faster, 0 rAF > 50 ms |
| Switch: Notes (`All -> Reminders`) | 16.7/50/50 -> **16.7/33.3/33.3 ms** | - | 73.6 -> **54.9 ms** | 16 -> **13.7 ms** | 0 rAF > 50 ms |
| Open record: Application | 16.7/99.9/116.7 -> **16.7/50.1/99.9 ms** | - | 145.6 -> **116.3 ms** | 86 -> **63.8 ms** | Full page + Tiptap mount |
| Open record: Contact | 16.7/83.3/83.3 -> **16.7/33.3/99.9 ms** | - | 104.0 -> **111.1 ms** | 76 -> **65.6 ms** | Full page + Tiptap mount |
| Open record: Note | 16.7/50/50 -> **16.7/50.0/50.0 ms** | - | 63.5 -> **56.5 ms** | 45 -> **42.6 ms** | 0 rAF > 50 ms |

### Phone (Pixel 7, 6x CPU throttle, production build)

| Case | Baseline LoAF | Final LoAF | Baseline Style | Final Style |
| --- | --- | --- | --- | --- |
| Switch: Calendar `Week -> Day` | 1,605.2 ms | **469.8 ms** | 3,866 ms | **1,520.5 ms** |
| Switch: Calendar `List -> Week` | 1,357.9 ms | **776.6 ms** | 1,770 ms | **1,378.5 ms** |
| Switch: Calendar `Month -> List` | 1,143.7 ms | **891.1 ms** | 1,065 ms | **795.7 ms** |
| Switch: Calendar `Day -> Month` | 538.4 ms | **353.0 ms** | 1,201 ms | **694.1 ms** |
| Switch: Saved view (`All -> By stage`) | 538.5 ms | **412.6 ms** | 465 ms | **708.6 ms** |
| Switch: Notes (`All -> Reminders`) | 158.0 ms | **132.4 ms** | 158 ms | **122.1 ms** |
| Open record: Application | 737.8 ms | **560.6 ms** | 458 ms | **334.3 ms** |
| Open record: Contact | 701.8 ms | **486.3 ms** | 429 ms | **313.8 ms** |
| Open record: Note | 340.1 ms | **272.6 ms** | 194 ms | **161.0 ms** |
| Type in note: 40 chars | 56.8 ms | **54.2 ms** | 0 ms | **0 ms** |

---

## Why remaining one-time frames exceed 50 ms

Steady-state window resize on Lists, Kanban, Calendar Week, and Dashboard now runs at 60 fps (`16.7 ms` median rAF, `16.6-21.4 ms` median step) and typing in a rich Note stays at `16.7 ms` with `0 ms` LoAF. The remaining frames above 50 ms are single structural transitions rather than sustained drawing lag:

1. **Responsive breakpoint crossings during resize (`1280 px` on Calendar Week, `1024 px` on Kanban, column-count `fit` change on Dashboard)**:
   - Crossing `1280 px` (`xl`) on Calendar Week mounts or unmounts `CalendarPanel` (Week Goals + Day Tasks side panel) in one synchronous React render (`77-81 ms`, 1 frame out of 40).
   - Crossing a Dashboard `fit` column threshold moves widgets between `<Side>` and `<Grid>`, remounting Sticky Note (Tiptap) and Timeline (`63 ms` on `1440<->960`, 1 frame out of 40; `0 ms` LoAF on `1440<->1080`).
   - Keeping adjacent weeks/months mounted in `CalendarPage` (`content-visibility: hidden`) is required so Prev/Next/swipe transitions and tests for read-ahead beside panes work without behavior changes; deferring them further on desktop would alter that contract.
2. **One-time route mounts and view switches (`55-142 ms` on desktop 1x)**:
   - Opening an Application, Contact, or Note mounts the full record layout, fields, related sections, and an active Tiptap/ProseMirror rich-text editor in one commit (`56-116 ms`, of which `43-66 ms` is Blink style resolution over the newly mounted tree with `@theme static` tokens). Deferring editor mount would alter initial focus/Tab behavior.
   - Switching between completely different view trees (`Calendar Month <-> List <-> Week`, `Table <-> Board`, `Saved view`) synchronously mounts/unmounts ~750-1,500 DOM nodes plus TanStack Query/Router state (`55-142 ms`), down from `207-1,164 ms` before the fixes.
