# AGENTS.md

## Working with the user

The user is not a web designer or developer, and often names a solution when they mean a result. (user)

- If a request has a clearly better way or a real downside (phone use, accessibility, existing patterns), say so before building: the problem, the alternative, why. Once, in plain words, then build what the user decides. (user)
- Taste calls with no downside: just build them.
- Background agents put the concern in their report.
- Answer first, briefly. Multi-step answers as numbered steps.

## Code

- Strict YAGNI: build only what was asked. No unasked features or boilerplate.
- Code holds code only, no comments: `check` fails on one. A reason the code cannot show goes in the wiki (`wiki/gotchas.md`), where it is kept true. The lines tools read stay: `@ts-expect-error`, `biome-ignore`, `/// <reference>`, `shellcheck`. (user)

## Writing

- Commits, PRs and docs: short, plain, human. No em dashes, emojis or AI buzzwords. (user)

## Safety

- Git is read-only unless the user asks: no commits, branches, resets or pushes without it. (user)
- Ask before deleting data worth keeping. Test data and unused files need no asking. (user)
- Never run sudo; ask the user to run it.

## Wiki

`wiki/` is memory shared across sessions: reasons, decisions, traps, terms and open threads. It points at the sources of truth and never stands in for them.

- At the start of each task, read `wiki/index.md`, then only the pages its "Read when" column sends you to.
- Before your first wiki write in a session, read `wiki/rules.md`.
- Where the wiki and a source disagree, trust the source.
- Record what you learn about the user and project (preferences, corrections, conventions) in the wiki. It ships with the repo; your own agent memory stays on one machine.

## Docs

- `README.md` is for humans: short run steps, GitHub alerts (`> [!NOTE]`) for caveats.
- Technical and agent detail goes in `docs/agents/`. Those docs stand alone and carry their own copy of any step agents need.
- UI work: read `wiki/ui.md` (the standard and its self-check) and `docs/design/README.md` first. The design folder is the user's read-only reference for how the app looks and feels.

## Environment

The host has only Docker. Run every `npm`, `npx`, `node` and `tsc` command inside the containers (`docker compose run --rm deps <cmd>`). Before running, installing or adding a service, read `docs/agents/development.md`.

## Agent skills

### Issue tracker

GitHub Issues on shalom2552/nextrole, via `gh`. See `docs/agents/issue-tracker.md`.

"Next ticket" means the first unchecked entry in `docs/roadmap.md` whose GitHub blockers are all closed. Never pick by issue number.

### Triage labels

Default five labels: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context, kept in the wiki: `wiki/glossary.md` and `wiki/decisions.md`. See `docs/agents/domain.md`.
