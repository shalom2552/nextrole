# #119 Lighter Screens: After Results

Final drawing-speed measurements on the shipped `perf/119-lighter-screens` production build served from `perf_s` (300 Applications, 200 Contacts, 100 Organizations, 600 Interactions, 101 Notes, 86 Blocks including 10 weekly routines, 300 Tasks). Each case runs 1 warm-up followed by 3 measured runs; tables report the median across runs.

See [119-lighter-screens.md](./119-lighter-screens.md) for the baseline measurements and per-change deltas.

## Environment and Target

- **Desktop**: Headless Chromium, 1440x900, 1x CPU (host Intel i7-6700K @ 4.00 GHz). Resize sweeps run 40 steps: `1440x900 <-> 960x700` (crossing layout breakpoints) and `1440x900 <-> 1080x700` (within desktop).
- **Phone**: Pixel 7 emulation, 412x915, touch, 6x CPU throttle, Slow 4G.
- **Target** (#119): 60 fps (~16.7 ms/frame), no frame over 50 ms on a mid laptop.

---

## Desktop (1x CPU, production build)

| Case | Status | rAF med / p95 / worst (>50) | Step or Key med / p95 / worst | Worst LoAF | Style (count) | Layout (count) | Script | DOM nodes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Resize: Long list `/interactions` (W+H, 1440<->1080) | PASS | 16.7 / 16.8 / 16.8 ms (0) | 16.7 / 19.4 / 23.4 ms | 0 ms | 71.5 ms (58) | 18.3 ms (86) | 28.8 ms | 1,030 |
| Resize: Long list `/applications` (W+H, 1440<->1080) | PASS | 16.7 / 16.7 / 16.8 ms (0) | 16.6 / 23.2 / 27.4 ms | 0 ms | 69.2 ms (58) | 19.4 ms (86) | 31.5 ms | 1,487 |
| Resize: Kanban `/pipeline` (W+H, 1440<->1080) | PASS | 16.7 / 16.8 / 16.8 ms (0) | 16.8 / 19.8 / 24.2 ms | 0 ms | 106.2 ms (46) | 26.6 ms (80) | 23.8 ms | 1,453 |
| Resize: Kanban `/pipeline` (W+H, 1440<->960) | FAIL | 16.7 / 16.8 / 33.3 ms (0) | 16.8 / 46.9 / 57.1 ms | 0 ms | 122.7 ms (64) | 37.3 ms (98) | 36.4 ms | 1,453 |
| Resize: Dashboard `/` (W+H, 1440<->1080) | FAIL | 16.7 / 33.3 / 33.4 ms (0) | 17.7 / 59.2 / 60.3 ms | 0 ms | 167.7 ms (60) | 85.0 ms (89) | 127.3 ms | 1,293 |
| Resize: Dashboard `/` (W+H, 1440<->960) | FAIL | 16.7 / 49.9 / 50.1 ms (1) | 18.5 / 96.2 / 100.1 ms | 62.7 ms | 207.8 ms (94) | 135.1 ms (115) | 233.7 ms | 1,293 |
| Resize: Calendar Week (W+H, 1440<->1080) | FAIL | 16.7 / 33.3 / 66.7 ms (1) | 19.1 / 52.5 / 84.1 ms | 79.7 ms | 176.0 ms (117) | 157.5 ms (98) | 84.7 ms | 2,804 |
| Resize: Calendar Week (W-only, 1440<->1080) | FAIL | 16.7 / 33.3 / 66.7 ms (1) | 19.6 / 55.9 / 89.6 ms | 77.1 ms | 152.4 ms (93) | 139.8 ms (98) | 89.1 ms | 2,804 |
| Resize: Calendar Week (W+H, 1440<->960) | FAIL | 16.7 / 33.3 / 66.7 ms (1) | 21.4 / 54.6 / 85.9 ms | 81.2 ms | 215.3 ms (141) | 226.3 ms (124) | 104.8 ms | 2,804 |
| Type in note: 40 chars in rich Note | PASS | 16.7 / 16.7 / 16.8 ms (0) | key 11.3 / 17.7 / 19.8 ms | 0 ms | 0 ms (0) | 11.8 ms (42) | 239.3 ms | 412 |
| Switch: Applications `Board -> Calendar` | PASS | 16.7 / 33.3 / 33.4 ms (0) | - | 0 ms | 18.1 ms (25) | 2.0 ms (3) | 167.3 ms | 1,656 |
| Switch: Notes (`All -> Reminders`) | FAIL | 16.7 / 33.3 / 33.3 ms (0) | - | 54.9 ms | 13.7 ms (22) | 2.8 ms (1) | 39.8 ms | 877 |
| Switch: Applications `Table -> Board` | FAIL | 16.7 / 16.7 / 50.0 ms (0) | - | 56.8 ms | 32.0 ms (25) | 7.4 ms (3) | 126.7 ms | 1,516 |
| Switch: Calendar `Week -> Day` | FAIL | 16.7 / 50.0 / 50.0 ms (0) | - | 72.5 ms | 25.0 ms (29) | 4.6 ms (7) | 74.8 ms | 808 |
| Switch: Saved view (`All -> By stage`) | FAIL | 16.7 / 16.8 / 50.1 ms (1) | - | 74.5 ms | 30.3 ms (26) | 4.4 ms (3) | 37.5 ms | 1,273 |
| Switch: Calendar `Day -> Month` | FAIL | 16.7 / 66.7 / 66.7 ms (1) | - | 92.8 ms | 64.4 ms (28) | 6.9 ms (6) | 121.4 ms | 2,672 |
| Switch: Applications `Calendar -> Table` | FAIL | 16.7 / 83.3 / 83.3 ms (1) | - | 99.8 ms | 47.1 ms (23) | 6.5 ms (3) | 219.6 ms | 1,487 |
| Switch: Calendar `List -> Week` | FAIL | 16.7 / 100.0 / 100.0 ms (2) | - | 120.8 ms | 70.5 ms (41) | 18.8 ms (9) | 134.5 ms | 2,804 |
| Switch: Calendar `Month -> List` | FAIL | 16.7 / 116.6 / 116.6 ms (1) | - | 141.7 ms | 19.1 ms (28) | 2.6 ms (5) | 146.5 ms | 748 |
| Open record (warm): Note from Notes | FAIL | 16.7 / 50.0 / 50.0 ms (0) | - | 56.5 ms | 42.6 ms (23) | 3.1 ms (8) | 45.8 ms | 435 |
| Open record (warm): Contact from list | FAIL | 16.7 / 33.3 / 99.9 ms (1) | - | 111.1 ms | 65.6 ms (29) | 8.7 ms (11) | 105.7 ms | 706 |
| Open record (warm): Application from list | FAIL | 16.7 / 50.1 / 99.9 ms (2) | - | 116.3 ms | 63.8 ms (33) | 7.3 ms (12) | 109.0 ms | 730 |

## Phone (Pixel 7, 6x CPU throttle, production build)

| Case | rAF med / p95 / worst (>50) | Key med / p95 / worst | Worst LoAF | Style (count) | Layout (count) | Script | DOM nodes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Type in note: 40 chars in rich Note | 16.7 / 16.7 / 33.3 ms (0) | 28.1 / 33.4 / 57.2 ms | 54.2 ms | 0 ms (0) | 51.8 ms (42) | 804.3 ms | 267 |
| Switch: Notes (`All -> Reminders`) | 16.7 / 116.6 / 116.6 ms (1) | - | 132.4 ms | 122.1 ms (31) | 29.6 ms (6) | 204.7 ms | 709 |
| Open record (warm): Note from Notes | 16.7 / 150.0 / 266.7 ms (2) | - | 272.6 ms | 161.0 ms (29) | 25.0 ms (7) | 270.9 ms | 290 |
| Switch: Calendar `Day -> Month` | 16.7 / 133.3 / 333.4 ms (6) | - | 353.0 ms | 694.1 ms (79) | 40.3 ms (15) | 476.7 ms | 894 |
| Switch: Saved view (`All -> By stage`) | 16.7 / 400.0 / 400.0 ms (3) | - | 412.6 ms | 708.6 ms (51) | 22.0 ms (9) | 380.9 ms | 792 |
| Switch: Calendar `Week -> Day` | 16.7 / 166.6 / 450.0 ms (4) | - | 469.8 ms | 1,520.5 ms (85) | 83.0 ms (20) | 635.2 ms | 575 |
| Open record (warm): Contact from list | 16.7 / 183.2 / 483.3 ms (3) | - | 486.3 ms | 313.8 ms (46) | 59.7 ms (11) | 464.5 ms | 560 |
| Open record (warm): Application from list | 16.7 / 199.9 / 550.0 ms (4) | - | 560.6 ms | 334.3 ms (43) | 68.2 ms (11) | 541.3 ms | 583 |
| Switch: Calendar `List -> Week` | 16.7 / 200.0 / 766.6 ms (5) | - | 776.6 ms | 1,378.5 ms (88) | 161.5 ms (19) | 849.0 ms | 2,278 |
| Switch: Calendar `Month -> List` | 16.7 / 183.3 / 883.3 ms (7) | - | 891.1 ms | 795.7 ms (81) | 46.1 ms (21) | 1,191.3 ms | 594 |

## Summary

- **Lists and Kanban resize**: Desktop `/interactions`, `/applications`, and `/pipeline` (`1440<->1080`) run at 60 fps (`16.7 ms` median rAF, `0 ms` LoAF). Style time dropped 158x on `/interactions` (`11,298 ms` -> `71.5 ms`) and 108x on `/applications` (`7,489 ms` -> `69.2 ms`), and DOM nodes dropped from `12,035-15,664` to `1,030-1,487`.
- **Calendar Week resize**: Steady-state resize dropped from `116-118 ms` median step (`41` frames over `50 ms`, `4,158-4,448 ms` style) to `19-21 ms` median step (`1` frame over `50 ms`, `152-215 ms` style). The single remaining frame over `50 ms` (`77-81 ms`) happens once when crossing `1280px` and mounting/unmounting the side panel.
- **Dashboard resize**: `1440<->1080` dropped to `0 ms` LoAF and `0` rAF frames over `50 ms`. `1440<->960` dropped from `6` frames over `50 ms` to `1` (`62.7 ms`, when crossing `1024px` and remounting widgets across zones).
- **View switches and phone**: Saved view switch dropped `15.6x` (`1,164 ms` -> `74.5 ms`), `Calendar -> Table` dropped `11.5x` (`1,152 ms` -> `99.8 ms`), and `Board -> Calendar` passed with `0 ms` LoAF. Every phone case improved over baseline, led by Calendar `Week -> Day` (`1,605 ms` -> `469.8 ms`).
