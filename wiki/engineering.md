# Engineering

_Cap: 80 lines._

How all code here is built. How to run and check it: docs/agents/development.md.

## Quality

- Production-grade: single-user is no reason to cut corners. (user)
- Each value, rule or schema is defined once and the rest derives from it. (user)
- Fix the cause, not the symptom. A workaround for a cause out of reach gets a `tech-debt` entry in the same change. (user)
- A task deletes what it made for itself alone (scripts, data, plans) before it reports done. (user)
- A script that stays has its usage in docs/agents/development.md. (user)

## Shape

- When a new feature needs wide edits, a boundary is missing: propose it. (user)
- YAGNI covers features, not shape: shared pieces and data models take the form the roadmap's planned features need. (user)
- Use maintained libraries; build from scratch only when none fits. (user)
- A second copy of a helper, component or class string means extract it, in the same change.

## The user owns the architecture

- Proposed with options and a recommendation, and approved before building: a dependency, module boundary, data model change, code pattern, or reversing a decision. (user)
- Explain options in plain terms with a concrete example; the user may not know the tooling. (user)
- Challenge scope on product grounds only; build effort is no constraint. (user)

## Conventions

- US English spelling everywhere. (user)
- Commit messages are a subject line only, plus `Closes #<n>` in the body of a ticket's last commit. (user)
- Api stores throw a `Refusal`, which `answerErrors` answers: per-route catch blocks drifted and missed cases.
- An api update that may change nothing goes through `updateChanged`, so it makes no empty undo step.

## Speed

A count that grows with the number of records is a bug. How to measure: docs/agents/development.md "Speed checks".

- A read or write on N records takes a fixed number of statements.
- A statement over many rows goes through `inBatches`: Postgres caps a statement's parameters.
- A call does not wait on another it does not depend on.
- A list cell never calls a query hook: the list reads once and hands the data down.
- A write's refetch names only the query keys it can change.
- Record views seed `initialData` from list caches, never `placeholderData`: that is dropped when the read fails, with what the user typed. Frequent actions (tick, dismiss, archive, delete) update optimistically, keeping interactions under 400 ms.
- No runtime write to a CSS custom property on `:root` while a page is in use: it restyles every element.
- Never `[data-slot=...]`, `[role=...]` or a per-row class right after `:has()`: one row's change restyles all.
- A ticket that adds a list, route, write or dependency measures it at both data sizes and reports the counts.

## Agents

- Subagent prompts include "finish the whole task". (user)
- Plans set each agent's model and effort explicitly: Opus for most work, Sonnet or Haiku for mechanical work. (user)
- Agents clean up before reporting (databases, test records, `.browser/` scratch, containers) and list what they could not. (user)
- Each accepted study or decision item goes into the issue's acceptance list. (user)
- Every UI step gets a separate reviewer on the live app at phone and desktop width. (user)
- After each task, one more pass for small UI bugs and drift; tickets are guidance, not a contract. (user)
- A ticket's last commit checks its box in `docs/roadmap.md`; then the agent closes the issue, since `Closes` acts only from `main`. (user)
