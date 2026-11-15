# Log

_Kind: history. One entry per session that wrote to the wiki, newest last. Recent: `grep '^## \[' log.md | tail -5`._

Entries before the 2026-11-15 lint: `git log -p -- wiki/log.md`.

## [2026-11-15] lint | full lint, session notes folded in
- gotchas: `verticalOnly` pointer moved to `SortableRows.tsx`; added Radix toast, TipTap suggestion mount, `.extend` cast, TipTap version pin, Drizzle migration names and edited-migration crash traps.
- ui-catalog: RowDeleteButton row; engineering: UI step reviewer and concrete-example questions; index Open: color dot items merged, journal label thread added.
- Log entries before this lint dropped (writing "Log").

## [2026-11-15] work | codebase cleanup
- engineering: search-before-build rule and the `check` guards; ui-catalog: IconButton, AddButton, ErrorText, LoadError, LinkRows, SwitchRow, picker parts, BadgeLine.
- tech-debt: LineInput's copied look named; development.md: new page saves to the record, Delete always asks.

## [2026-11-15] lint | rules trimmed for agents
- engineering: generic quality lines cut; YAGNI scoped to features, not shape; workaround rule and approval list settled (index Open item closed).
- ui: standards list and self-check cut to what this app chose and what reached the user; writing: "Rules for agents" (reason over bare orders, skip what agents know).
- tech-debt: token couplings as pointers; `LineInput` moved here from index Open.
