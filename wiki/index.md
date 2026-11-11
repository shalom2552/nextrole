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

## Pages

| Page | Kind | Read when |
| --- | --- | --- |
| [rules](rules.md) | current | before your first wiki write in a session |
| [log](log.md) | history | you need what happened when |
| [engineering](engineering.md) | current | before planning, writing or reviewing code |
| [glossary](glossary.md) | current | naming anything in the domain, or reading/writing product docs |
| [decisions](decisions.md) | history | changing the domain model or a settled design choice |

## Open

- Data model details are undecided; stack and deployment settled in decisions D4, database backups in D7. Next is building Phase 0 (issues #7, #8).
- What counts as a "significant" choice needing approval? Proposed: new dependency, new module boundary, data model change, new pattern or convention.
