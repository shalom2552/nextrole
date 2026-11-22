# Engineering

_Kind: current. Cap: 80 lines._

How all code here is built. How each code area works: docs/agents/development.md.

## Quality

- Production-grade: single-user is no reason to cut corners. (user)
- Each value, rule or schema is defined once and the rest derives from it. (user)
- Fix the cause, not the symptom. When the cause is out of reach (a browser or library bug), the workaround gets a `tech-debt` entry in the same change. (user)
- A fixed bug gets a test that fails without the fix; a trap that can recur elsewhere gets a `gotchas` bullet.
- The repo holds only what the app runs on and what will be used again. What a task made for itself alone (script, helper, data fix, flag, fixture, plan) is deleted before the task is reported done. (user)
- A script that stays has its usage in docs/agents/development.md, added in the same change. (user)
- Setup, run and test behave the same on every machine. (user)

## Shape

- A new feature slots in with few changes to existing code. When it needs wide edits a boundary is missing: propose it. (user)
- YAGNI covers features, not shape: a shared piece or data model takes the form that planned roadmap features need (`docs/roadmap.md`), so a later phase adds to it. (user)
- Use maintained libraries; build from scratch only when none fits. (user)
- UI building blocks are shared components that screens compose and never re-implement: [ui-catalog](ui-catalog.md). (user)
- Before writing a helper, component or class string, search for one; a second copy means extract, in the same change.
- Follow existing conventions before inventing one. A new convention no tool enforces goes on this page, a UI one in [ui](ui.md). (user)

## The user owns the architecture

- Proposed (options, trade-offs, recommendation) and approved before building: a new dependency, module boundary, data model change or code pattern, or reversing a decision. Everything else: decide, build, note it in the report. (user)
- Explain options in plain terms with a concrete example: what each is, what changes for the user, then a recommendation. The user may not know the tooling. (user)
- Challenge scope on product grounds only (confusing, overlapping, low value). Build effort is no constraint: phases exist for reviewability. (user)
- Work in small, reviewable phases, each leaving the system working. (user)

## Conventions

- Tests find controls by role and stable name and never assert whole sentences of copy: a pinned sentence let a missing total pass review. (user)
- US English spelling everywhere (color, behavior). (user)
- Commit messages are a subject line only, plus `Closes #<n>` in the body of a ticket's last commit. (user)
- While the database is development only, the schema is one generated baseline with no migrations, data fixes or backfills (docs/agents/development.md "Schema changes"). This ends when the user says the database holds data to keep. (user)
- Api stores throw a `Refusal` and `answerErrors` answers it; a Postgres constraint refusal is translated by the constraint's name (`refusingViolations`). Per-route catch blocks drifted and missed cases.
- An api update that may change nothing goes through `updateChanged`, so a save that changes nothing makes no undo step.

## Speed

A count that grows with the number of records is a bug. How to measure: docs/agents/development.md "Speed checks".

- A read or write on N records takes a fixed number of statements, not N.
- A statement over many rows goes through `inBatches`: Postgres caps the parameters of one statement.
- A call does not wait on another it does not depend on.
- A list row is memoized and gets stable props. A list cell never calls a query hook: the list reads once and hands the data down.
- No runtime write to a CSS custom property on `:root` while a page is in use: it restyles every element.
- In CSS, never put `[data-slot=...]`, `[role=...]` or a class every row carries right after a `:has()`: one row's change then restyles them all. Give the target its own hook attribute.
- Record lists draw only the rows near the screen (`DataTable`), short lists too, so there is one code path.
- A write's refetch names only the query keys it can change.
- A ticket that adds a list, route, write or dependency measures it with the harness at both data sizes and reports the counts.

## Agents

- Subagent prompts include "finish the whole task". (user)
- Plans list each agent on one line: model, effort, task, set explicitly. Opus for most work, Sonnet or Haiku for mechanical work; Fable is usage-limited, so save it (as of 2026-11-15). (user)
- Agents clean up before reporting (coverage output, throwaway databases, test records, `.browser/` scratch, stray containers) and list what they could not remove. (user)
- Each accepted study or decision item is copied into the issue's acceptance list when recorded; items were lost otherwise. (user)
- Every UI step gets a separate reviewer on the live app at phone and desktop width before it is reported done: chained builders with no reviewer shipped a sheet the user rejected. (user)
- After each task the user wants one more pass for small UI bugs and drift; plans and tickets are guidance, not a contract. (user, 2026-11-18)
- A ticket's last commit checks its box in `docs/roadmap.md`; right after it the agent closes the issue itself, since GitHub acts on `Closes #<n>` only from `main` and work happens on phase branches. (user)
