# Tech debt

_Kind: current. Cap: 60 lines._

- **Undo can be refused by unique keys**: undo reverts updates before deleting rows the change inserted (foreign keys need that order), so a change that renamed A from "x" and inserted a new "x", or an Option list save that swapped two names, cannot be undone (409, no data lost). Unavoidable because the real fix, deferrable unique and foreign key constraints checked at commit, cannot be declared in Drizzle. Needs: deferrable constraints (Drizzle support or hand-written SQL per constraint), then `SET CONSTRAINTS ALL DEFERRED` in undo. `revert` in `apps/api/src/journal/journal.ts`. (2026-11-11)
