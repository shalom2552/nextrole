# Wiki writing

_Kind: current. Cap: 60 lines._

How to write this wiki, on top of [rules](rules.md); where the two differ, this page wins. Keeps the wiki lean and lists the traps lints found so they are not repeated. (user)

## Index rows

- "Read when" names the task that needs the page (building UI, changing the domain model), not what the page holds. It lives in the index row only, never on the page.
- A page exists for agents only once it has an index row; add the row in the same write that creates the page.

## Decisions

- A decision states only what is in force. When a later decision changes part of an older one, edit the older entry in the same write: drop the changed point, or point at the new entry. No "superseded in part" statuses, no Supersedes chains. (user)
- A fully replaced decision is deleted, not kept as superseded; git keeps it. Its number is never reused. (user)
- Before deleting or renumbering a decision, grep the repo for its ID. Repoint wiki and docs references in the same write; a code comment that cites it is fixed in the next code change.

## Log

- The log keeps only the entries since the last lint; a lint drops the older ones (git keeps them). (user)
- A preference or rule never lives only in the log: it goes on its current page, and the log entry may point there.

## Traps found by lints

- Wrong source cited: a line credited a decision for what an issue had settled. Cite where the fact was actually settled.
- Pointer to something the source lacks: a line sent agents to a doc section for a topic that section never covered. Check the target says it before pointing.
- Copy instead of pointer: a token row repeated docs/agents/development.md "UI". Point at the source and add only what it cannot say.
- One fact on two pages: "shadcn via CLI only" sat in both ui and engineering. Keep it on the page whose "Read when" fits and refer to it elsewhere.
- User preferences recorded only in the log. Put them on a current page when they are said.
- A newer decision changed part of an older one without a link either way. Follow the Decisions rules above.
- Code that breaks a wiki rule is not fixed by editing the wiki. Hand it to the code change that fixes it, outside the wiki.

## Temporary files

- Scratch notes and handoff prompts never appear in the wiki, its log included. (user)
