# Log

_Kind: history. One entry per session that wrote to the wiki, newest last. Recent: `grep '^## \[' log.md | tail -5`._

Entries before the 2026-11-20 lint: `git log -p -- wiki/log.md`.

## [2026-11-20] lint | every line against its source; code comments removed; wiki cut to 12 pages
- Every page checked against code and docs; copies, false lines and dead pointers fixed. All code comments deleted but tool directives, their reasons moved to the gotchas pages; `no-comments.test.ts` fails `check` on a new one (user).
- The user asked for the minimum: 22 pages became 12. Dropped: `bugs` (tests and git hold fixes), `questions` (agent choices stand; open ones in index "Open"), `writing` (into rules "Project rules"), `scripts` (usage is in development.md), `speed` (into engineering), the ui and gotchas sub-pages (merged). Old text: `git log -p -- wiki/`.
- Not checked: lines about features not built yet (Interactions, Planner, Archive).

## [2026-11-22] work | ticket #20: kanban view type and Pipeline
- Added D75; glossary (View type, Built-in view), ui-catalog rows, one gotcha each in `gotchas` and `gotchas-web`, Open line for touch drag. Kanban build notes are in docs/agents/development.md.
- To save room, cut seven untagged build-detail lines from `decisions` (D3, D12, D28, D32, D68, D74); each is in development.md or the code.

## [2026-11-22] work | #20 fixes: phone view switch in Display, Pipeline search passing
- `ui` Lists line rewritten: on a phone the view switch is in the Display sheet; Pipeline search is never saved or a change; its Reset and Save end the chips row.

## [2026-11-22] work | #20 board windowing on a phone
- `gotchas-web`: a windowed list with no bounded scroll box at first measure draws every row; two `PickerSurface` bullets merged to stay at cap.

## [2026-11-22] rule | decisions cap 150 to 250
- `decisions` cap raised to 250 lines in its header and in `rules`. (user)

## [2026-11-22] work | test suite review
- `gotchas` "Api tests": test databases dropped together at the end of a run; `drizzle-kit/api` imported only for fixture tables.
- Shared modules between test files (`isolate: false`) went to docs/agents/development.md "Traps", not the wiki.
- `gotchas-css`: lint fails on a warning; `noDescendingSpecificity` is off and why. (user: clean lint output)

## [2026-11-22] rule | view type switch back in the search row
- `ui` Lists: on desktop the Table and Kanban switch ends the search row, after the count. (user)

## [2026-11-23] work | ticket #21: Interactions
- Added decisions D76 to D78 (Interaction links and the delete sweep, computed fields, the fixed-list field kind), glossary Medium, Planned Interaction, Last Contact, Log button, and four ui-catalog rows. Build notes are in docs/agents/development.md.
- `gotchas`: one `relations.hold` per write, link id order. `gotchas-web`: six lines from the review fixes; its sections merged two by two to stay at cap. `glossary`: related terms grouped with no blank line between, to stay at cap.
- `tech-debt`: two shortcuts added, the Undo focus part paid. Open: two pairs merged, Interactions linkability and the #21 calls for the user added.

## [2026-11-23] work | ticket #92: phone Display sheet and the count
- Added decisions D79 (count only on desktop list pages, may change). `ui` Lists: the toolbar and fixed-view lines say where the count and Reset and Save go now.

## [2026-11-23] work | ticket #93: hidden board columns, Hide Empty, card fields
- decisions D75: the Pipeline also saves hidden Stages, Hide Empty and card fields. `ui` Lists: "N hidden" in the count's place and the all-hidden state. (user)
- `ui-catalog`: `CheckSection` row, Kanban row names `boardColumns`. `gotchas-web`: origin column kept still on reveal, sizes dropped on a card shape change, both merged into existing bullets to stay at cap.
- `tech-debt`: default card fields found by starter name.

## [2026-11-23] work | #93 review fixes
- `gotchas-web`: the reveal trap has its own bullet and now says a drop holds the landing column; the vaul `animationend` test trap moved to docs/agents/development.md "Traps" to stay at cap.
- `ui` Lists: "N hidden" and the all-hidden state split from the toolbar line; the `useRecordIdentity` line dropped, since development.md and biome already hold it.

## [2026-11-23] work | ticket #94: board menus and Stage order from the board
- `ui`: Move Left and Move Right as the approved exception to drag-only reorder; the page menu ends a fixed view's search row, no Add Stage on the board. (user)
- `ui-catalog`: `MenuKanban` row, `MoreMenu` and `DraftDeleteDialog` named. `gotchas-web`: focus from a menu item goes in `afterClose`; a late hook refetches unless `refetchOnMount` is off, both merged into existing bullets to stay at cap.

## [2026-11-23] work | #92 to #94 final fixes
- `gotchas-web`: the menu focus bullet again says to open the next thing from `onCloseAutoFocus`; the `refetchOnMount` trap has its own bullet; new bullet on the delete preview and `boardOrder`. Two test-only traps moved to docs/agents/development.md "Traps" to stay at cap.

## [2026-11-23] work | #92 to #94 user feedback fixes
- `ui` Lists: the hidden count says "N columns hidden" (user delegated). `ui-catalog`: `CheckSection` takes a title action and fixed rows.
- `gotchas-css`: a wrapped `max-content` toast stays as wide as its max width; `fitToLines` narrows it.

## [2026-11-23] work | #92 to #94 review fixes
- `gotchas-css`: mandatory snapping re-snaps after a layout change; the phone board stops snapping while a card is dragged.

## [2026-11-23] work | #92 to #94 Display and error toast redesign
- `ui-catalog`: `CheckSection` row says where a section's bulk action sits and names `bleed`.
- `ui-writing`: errors fit a 2-line toast at 360 (user); stale reasons end "Reload."

## [2026-11-23] work | #95 date filters relative to today
- `decisions` D80: date boxes hold `{ days }` from today, read on the browser's local day; the user's editor and days-only choices, and what review changed.
- `gotchas-web`, `gotchas-css`, `gotchas`: the date editor's focus, `{ days: 0 }`, unit label, still phone sheet and UTC day math; four merges kept `gotchas-web` at cap. `tech-debt`: the `-`/`+` draft, two "N days" sources, kanban card age.
- `ui-catalog`: `useToday`, `segmentedFill`, `numberBoxSize`. Index Open: no applied date, #95 left for the user, two items merged to stay at 10.

## [2026-11-23] work | #96 Applied date
- `decisions` D77: Applied joins the computed fields, read from Stage history; its picker edits the entry (user). `glossary`: Applied.
- Index Open: applied date item closed; Applied added to the date shortcuts line. `tech-debt`: card defaults now `list.cardFields`.

## [2026-11-23] work | #22 Waiting on Me, Waiting on Them, Quiet
- `decisions` D81: a Contact's Waiting reads every Interaction with it, superseding D16's Contact part; activity, optional features, planned and clear-on-log lines. `glossary`: Waiting, Follow-Up, Quiet, Relevance.
- `ui-catalog`: toast `offer`, `FixedValueMark`, blank cells, `useRefetchWhenDue`. `gotchas`: day-only Follow-Up zone. `tech-debt`: kanban card age paid.
- Index Open: #22 left for the user; two items merged to stay at 10.

## [2026-11-23] work | follow-up round: date Clear overlap, quick log direction
- `gotchas-css` Browsers: Android draws date inputs with an arrow through `appearance`, under the Clear X.
- `glossary` Log button: one per kind, in the chosen direction.

## [2026-11-23] work | follow-up round: dormant Contacts, phone row day
- `decisions` D81: a Contact with nothing logged for Quiet After plus 30 days has no state (user delegated). Index Open: the #22 "states never end" part closed.
- `ui`: a date field groups by month (user delegated).

## [2026-11-23] work | follow-up round fixes: quick log line, date boxes, phone row day
- `gotchas-css` Browsers: every date box drops its native look; Clear's room is kept at rest. `ui-catalog`: `DateBox`.
- `glossary` Log button: the direction line, a Meeting always yours. Index Open: real-phone check of the date boxes.

## [2026-11-23] work | menu shell: one scroller per page, real phone sheet header
- `ui-catalog`: one scroll area per menu page; `MenuScroller`, `SheetBody`, `CheckSections`, `SubViewHeader`. `gotchas-css`: `UncappedLists`; a picker sheet keeps its height from the first sub-page.
- `tech-debt`: the Columns `fieldset` shortcut paid off.

## [2026-11-24] work | menu shell fixes: phone sheet heights, outside press
- `gotchas-css`: a phone picker sheet sizes per page, animated, and never shrinks while a page shows (replaces the held height). `gotchas-web`: a popover swallows the click that closes it.
- `tech-debt`: outside click through a picker popover paid off.
