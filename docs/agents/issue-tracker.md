# Issue tracker: GitHub

Issues and specs live as GitHub issues in this repo, through the `gh` CLI (2.94 or newer). "Publish to the issue tracker" means create an issue; "fetch the ticket" means `gh issue view <n> --json number,title,body,labels,comments`.

## Conventions

- **New feature or extra scope**: fold a small feature into the open issue it extends (new acceptance criteria); create a new issue only for something that stands on its own. Body sections: `## What to build` (opens with the phase), `## Acceptance criteria`, and `## Design` listing its screens in `docs/design/reference/screens/` when the design shows it.
- **Sub-issue**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>`.
- **Blocking**: GitHub's native issue dependencies. `gh issue create --blocked-by <n>,<n> ...` or `gh issue edit <child> --add-blocked-by <blocker>`. A ticket is unblocked when every blocker is closed.
- **Count open blockers**: `gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by` (0 means startable). `gh issue view <n> --json blockedBy` also lists closed blockers.
- **Close**: comment the explanation, then `gh issue close <n>`. On an already-closed issue, `gh issue close --comment` drops the comment and still exits 0.

**PRs as a request surface: no.**

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labeled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: a sub-issue of the map. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Frontier query**: list the map's open sub-issues, drop any with an open blocker or an assignee; first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.
