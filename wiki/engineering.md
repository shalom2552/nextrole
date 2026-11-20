# Engineering guidelines

_Kind: current. Cap: 80 lines._

How all code here is built, whatever the feature or stack. Page types named below are defined in [rules](rules.md).

## Quality

- Production-grade: single-user is no reason to cut corners. (user)
- Each value, rule or schema is defined once and everything else derives from it, so a change lands in one place. (user)
- The repo holds only what the app needs to run and what people or agents will use again, so nobody reads or maintains leftovers. Before a task is reported done, what it made for itself alone (a one-off script, helper, data fix, flag, fixture, plan) is deleted. What will be used again stays and gets its line in [scripts](scripts.md) in the same change. (user)

## Built to expand

- A new feature slots in with minimal changes to existing code. When it would need wide edits, a boundary is missing: propose adding it instead of spreading the change. (user)
- YAGNI applies to features: build only what the ticket asks. It does not apply to shape: a shared piece or data model is built in the form it takes when full, for roadmap features already planned (`docs/roadmap.md`), so a later phase adds to it instead of reworking it. A speculative feature nobody planned is still out. (user)

## Reuse before build

- Use established, maintained libraries and components; build from scratch only when none fits. (user)
- UI building blocks (dialogs, forms, pickers, search, filters, lists) are shared components; screens compose them and never re-implement them, so the same thing looks and behaves the same everywhere. (user) Standard: [ui](ui.md); pieces: [ui-catalog](ui-catalog.md).

## Root causes only

- Fix the cause, not the symptom, so the bug does not come back elsewhere. When the cause is out of reach (a browser or library bug), a workaround is fine with a `tech-debt` entry saying why, in the same change. (user)
- A fixed bug gets a `bugs` entry: cause and fix. (user)

## The user owns the architecture

- These choices are proposed (options, trade-offs, recommendation) and approved before building: a new dependency, a new module boundary, a data model change, a new code pattern, or reversing a decision. Everything else, decide and build; note the choice in the report. (user)
- An approved choice goes in `decisions` only if it passes the bar in [rules](rules.md) "Project rules"; UI look and behavior go in [ui](ui.md); the rest stays in the report. (user)
- Explain options in plain terms: what each one is, what changes for the user, then a recommendation. The user may not know the tooling. (user)
- A question to the user gives a concrete example in the question itself, not internal terms; the user asked "wdym" otherwise (2026-11-15). (user)

## Phases

- Work in small, reviewable phases. (user)
- Each phase leaves the system working. (user)
- Challenge scope on product grounds only (confusing concepts, overlap, low value). Build effort is no constraint: the app is built with agents, and phases exist for reviewability. (user)

## Consistency

- Follow existing conventions before inventing new ones. (user)
- Before writing a helper, component or class string, search for one that does it (ui-catalog, `packages/shared/src/parse.ts`, `apps/web/src/api/`); a second copy means extract, in the same change. Drift came from copies of the picker trigger, error lines and slug lookups (2026-11-15).
- `check` guards this: Biome fails on unused imports, variables and parameters, import cycles, undeclared dependencies and floating promises; `tokens.test.ts` on literal style values.
- A new code convention no tool enforces goes on this page when introduced; a UI one goes in [ui](ui.md). (user)
- Code never cites the wiki: no decision IDs (D<n>) or wiki page names in comments. (user)
- Tests sit next to the code they test, as `*.test.ts` or `*.test.tsx`.
- Tests find controls by role and stable name and never assert whole sentences of copy: a pinned sentence let a missing total pass review (2026-11-15). (user)
- US English spelling everywhere: code, UI text, docs, wiki (color, behavior). History pages keep their old wording. (user)
- Commit messages are a subject line only; the one exception is `Closes #<n>` in the body (see Roadmap upkeep). (user)
- Speed rules for lists, routes, writes and dependencies: [speed](speed.md).
- Conventions by area live in docs/agents/development.md: "UI" and "Browser checks" (nav lists, `.browser/` scratch), "Entity types" and "Schema changes" (the registry, its parts, `baseColumns()` on every table), "Settings", "Change journal (undo)" and "Server data (web)".
- While the database is development only, the schema has one generated baseline and no migrations, data fixes or backfills: no database exists for them to update. A schema or default-data change regenerates the baseline and resets the dev database (docs/agents/development.md "Schema changes"). This ends when the user says the database holds data to keep. (user)
- Api stores throw a `Refusal` (status, message, optional field errors) and `answerErrors` answers it; a route may answer a request it cannot parse, or a lookup that finds nothing, directly in the same `{ message }` shape. A Postgres constraint refusal is translated by the constraint's name with `refusingViolations` (`apps/api/src/errors.ts`). Per-route catch blocks drifted and missed cases (2026-11-16).
- An api update that may change nothing goes through `updateChanged` (`apps/api/src/db/update.ts`) or skips unchanged rows itself (the option list save, the field reorder), so a save that changes nothing makes no undo step; raw SQL that must keep `updatedAt` says why.

## Environment

- Setup, run and test are reproducible and behave the same on every machine. (user)
- The steps live in the repo (README, scripts), not the wiki; the wiki points at them.
- What goes in README and what in `docs/agents/`: AGENTS.md "Docs". (user)

## Agents

- Prompts for subagents include "finish the whole task". (user)
- Agents clean up what they made before reporting (coverage output, throwaway databases, test records, `.browser/` scratch, stray containers) and list what they could not remove, so the user comes back to a clean tree and their own data. (user)
- Each accepted study or decision item is copied into the issue's acceptance list when it is recorded (D68 items were lost from #66 otherwise, 2026-11-15). UI briefs and reviews point at `wiki/ui.md` and its self-check. (user)
- Every UI step gets a separate reviewer on the live app at phone and desktop width, checked against `wiki/ui.md` and past complaints, before it is reported done; chained builders with no reviewer shipped a lists sheet the user rejected (2026-11-15). After each task the user wants an extra pass for small UI bugs, drift and general critique; plans and tickets are guidance, not a contract (user, 2026-11-18).
- Plans list each agent on one line: model, effort, task. Match the model and effort to the task, set explicitly on each agent: Opus for most work, more effort where the logic is hard, Sonnet or Haiku for mechanical work. Fable is usage-limited and Opus is not, so save Fable for where it is needed (as of 2026-11-15). (user)

## Wiki upkeep

- Durable outcomes (decisions that pass the bar, conventions, fixed bugs, traps) are recorded as part of the work, not after. Routine work writes nothing. (user)

## Roadmap upkeep

- The final commit of a ticket checks its box in `docs/roadmap.md` and has `Closes #<n>` in the body. Done implementing is the trigger, not the issue closing. (user)
- Right after that commit, the agent closes the issue itself (`gh issue close`, per docs/agents/issue-tracker.md "Close"). Why: work happens on phase branches, and GitHub only acts on `Closes #<n>` from `main`. (user)
