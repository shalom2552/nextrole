# Wiki index

_Kind: current. Cap: 60 lines._

Single-user, self-hosted workspace for running a job search end to end: pipeline, network, documents and the week's plan in one place. (user)

Read the pages whose "Read when" matches your task, and only those. On history pages, list the headings first (`grep -n '^## ' <page>`) and read the entries you need. Lines orient you; before a change depends on one, confirm it in the source. Read [rules](rules.md) before writing.

## Sources

| What | Where |
| --- | --- |
| Intent, requirements, decisions | the user |
| Product direction: goals, non-goals, concepts, phases, open questions | [docs/vision.md](../docs/vision.md) |
| Progress by phase and ticket | [docs/roadmap.md](../docs/roadmap.md) |
| Look, feel and behavior of every screen (loose reference) (user) | [docs/design/](../docs/design/README.md) |

## Pages

| Page | Kind | Read when |
| --- | --- | --- |
| [rules](rules.md) | current | before your first wiki write in a session |
| [writing](writing.md) | current | before your first wiki write in a session, after rules |
| [log](log.md) | history | you need what happened when |
| [engineering](engineering.md) | current | before planning, writing or reviewing code |
| [glossary](glossary.md) | current | naming anything in the domain, or reading/writing product docs |
| [ui](ui.md) | current | building, editing or refactoring any UI; creating a reusable component |
| [decisions](decisions.md) | history | changing the domain model or a settled design choice |
| [tech-debt](tech-debt.md) | current | before a change near a listed shortcut; when paying one off |
| [bugs](bugs.md) | history | a test or the app fails in a way that may have happened before |
| [gotchas](gotchas.md) | current | a library, tool or generated file behaves unexpectedly; before working around one |

## Open

- Phase 1 per-entity fields live in the Phase 1 issues. Phases 2 to 5 data models open (#27, #39, #45, #49).
- UI pass follow-ups: whole-range review of `d6cde5e..b4640a2` not yet run; breadcrumb parent lighter than the title and truncating after it; "Empty" fainter than view labels; view-mode notes at body size; card titles styled from one rule, not per call site; one shared dot-trigger for `ColorInput` and PalettePicker.
- App accent color as a user setting (white default, wiki/ui.md Rules): not ticketed yet; fits with #71 theme switch? (user)
- What counts as a "significant" choice needing approval? Proposed: new dependency, new module boundary, data model change, new pattern or convention.
