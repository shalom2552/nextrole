# Log

_Kind: history. One entry per session that wrote to the wiki, newest last. Recent: `grep '^## \[' log.md | tail -5`._

Entries before the 2026-11-20 lint: `git log -p -- wiki/log.md`.

## [2026-11-20] lint | every line against its source; code comments removed; wiki cut to 12 pages
- Every page checked against code and docs; copies, false lines and dead pointers fixed. All code comments deleted but tool directives, their reasons moved to the gotchas pages; `no-comments.test.ts` fails `check` on a new one (user).
- The user asked for the minimum: 22 pages became 12. Dropped: `bugs` (tests and git hold fixes), `questions` (agent choices stand; open ones in index "Open"), `writing` (into rules "Project rules"), `scripts` (usage is in development.md), `speed` (into engineering), the ui and gotchas sub-pages (merged). Old text: `git log -p -- wiki/`.
- Not checked: lines about features not built yet (Interactions, Planner, Archive).
