# Engineering guidelines

_Kind: current. Cap: 80 lines._

How all code here is built, whatever the feature or stack. Page types named below are defined in [rules](rules.md).

## Quality

- Production-grade regardless of size or audience; single-user is no reason to cut corners. (user)
- SOLID, separation of concerns, clear boundaries between modules. (user)
- Single source of truth: each value, rule or schema is defined once; everything else derives from it or references it. (user)
- Explicit over implicit: no behavior a reader cannot trace from the code. (user)

## Built to expand

- A new feature slots in with minimal changes to existing code. (user)
- When a feature would need wide edits to existing code, a boundary is missing: propose adding it instead of spreading the change. (user)
- Build each piece finished, even when it holds one item today: the structure, layout and behavior it will have when full, with an obvious place to add the next item. Never a minimal stand-in shaped by today's content. (user)
- Design for the finished app, not the current phase: model now what later phases will need, and assume planned features exist. No interim shapes or "if it exists yet" branches that a later phase must rework. (user)

## Reuse before build

- Use established, maintained libraries and components; build from scratch only when none fits. (user)
- UI building blocks (dialogs, forms, pickers, search, filters, lists) are shared components; screens compose them and never re-implement them, so the same thing looks and behaves the same everywhere. (user) Standard: [ui](ui.md); pieces: [ui-catalog](ui-catalog.md).

## Root causes only

- No patches or workarounds; fix the cause. (user)
- An unavoidable shortcut gets a `tech-debt` entry with the reason, in the same change. (user)
- A fixed bug gets a `bugs` entry: cause and fix. (user)

## The user owns the architecture

- Significant choices are proposed (options, trade-offs, recommendation) and approved before implementation. (user)
- An approved choice is recorded in `decisions` with its reasoning. (user)
- Explain options in plain terms: what each one is, what changes for the user, then a recommendation. The user may not know the tooling. (user)
- A question to the user gives a concrete example in the question itself, not internal terms; the user asked "wdym" otherwise (2026-11-15). (user)

## Phases

- Work in small, reviewable phases. (user)
- Each phase leaves the system working. (user)
- Challenge scope on product grounds only (confusing concepts, overlap, low value). Build effort is no constraint: the app is built with agents, and phases exist for reviewability. (user)

## Consistency

- Follow existing conventions before inventing new ones. (user)
- Before writing a helper, component or class string, search for one that does it (ui-catalog, `packages/shared/src/parse.ts`, `apps/web/src/api/`); a second copy means extract, in the same change. Drift came from copies of the picker trigger, error lines and slug lookups (2026-11-15).
- `check` guards this: Biome fails on unused imports, variables and parameters; `tokens.test.ts` on literal style values.
- A new convention is recorded on the wiki when introduced. (user)
- Code never cites the wiki: no decision IDs (D<n>) or wiki page names in comments. (user)
- Tests sit next to the code they test, as `*.test.ts` or `*.test.tsx`.
- Tests find controls by role and stable name and never assert whole sentences of copy: a pinned sentence let a missing total pass review (2026-11-15). (user)
- US English spelling everywhere: code, UI text, docs, wiki (color, behavior). History pages keep their old wording. (user)
- Commit messages are a subject line only; the one exception is `Closes #<n>` in the body (see Roadmap upkeep). (user)
- Frontend conventions (nav lists, `.browser/` scratch): docs/agents/development.md "UI" and "Browser checks".
- Entity-type registry, its api and web parts, and `baseColumns()` on every table: docs/agents/development.md "Entity types" and "Migrations".
- Settings, undo and web server data: docs/agents/development.md "Settings", "Change journal (undo)" and "Server data (web)".

## Environment

- Setup, run and test are reproducible and behave the same on every machine. (user)
- The steps live in the repo (README, scripts), not the wiki; the wiki points at them.
- What goes in README and what in `docs/agents/`: AGENTS.md "Docs". (user)

## Agents

- Prompts for subagents include "finish the whole task". (user)
- Each accepted study or decision item is copied into the issue's acceptance list when it is recorded (D68 items were lost from #66 otherwise, 2026-11-15). UI briefs and reviews point at `wiki/ui.md` and its self-check. (user)
- Every UI step gets a separate reviewer on the live app at phone and desktop width, checked against `wiki/ui.md` and past complaints, before it is reported done; chained builders with no reviewer shipped a lists sheet the user rejected (2026-11-15).
- Plans list each agent on one line: model, effort, task. Default sonnet at medium effort; opus or high effort only for hard logic, and planned per slice up front, since usage limits cap how many tickets get done (2026-11-15). (user)

## Wiki upkeep

- Decisions, conventions, fixed bugs and lessons learned are recorded as part of the work, not after. (user)

## Roadmap upkeep

- The final commit of a ticket checks its box in `docs/roadmap.md` and has `Closes #<n>` in the body. Done implementing is the trigger, not the issue closing. (user)
- Right after that commit, the agent closes the issue itself (`gh issue close`, per docs/agents/issue-tracker.md "Close"). Why: work happens on phase branches, and GitHub only acts on `Closes #<n>` from `main`. (user)
