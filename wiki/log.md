# Log

_Kind: history. One entry per session that wrote to the wiki, newest last. Recent: `grep '^## \[' log.md | tail -5`._

## [2026-11-10] setup | wiki created
- Wired `AGENTS.md` and `CLAUDE.md` (imports `@AGENTS.md`).
- Seeded purpose and one Open item from the user's idea brief; brief not registered as a source (temporary, hints only).

## [2026-11-10] work | engineering guidelines
- Added `engineering.md` from the user's guidelines.
- Added `bugs` and `tech-debt` page types under Project rules.
- Opened: what counts as a significant choice.

## [2026-11-10] work | vision grilling
- Started glossary from the vision interview.
- Added "Reuse before build" to engineering.
- Wrote docs/vision.md (registered as a source) and decisions D1 to D3.

## [2026-11-11] work | stack decision
- Recorded decisions D4 (stack, serving, Tailscale state) for issue #1.
- Updated vision open questions and index Open to point at D4.

## [2026-11-11] work | docker dev environment
- Added docs/agents/development.md for running and installing in Docker (issue #2).
- AGENTS.md: all npm and node commands run inside Docker. (user)

## [2026-11-11] work | test and lint commands
- Recorded decisions D5 (Biome, Vitest) for issue #3.

## [2026-11-11] work | persistent database
- Recorded decisions D6 (migrations on api start, `.env` credentials, external data volume) for issue #4.

## [2026-11-11] work | memory moved to repo
- engineering: scope is challenged on product grounds only. (user)
- AGENTS.md: learnings go to the wiki, not local agent memory; README is for humans, agent detail in `docs/agents/`. (user)

## [2026-11-11] work | database backups
- Recorded decisions D7 (backup sidecar, `./backups`) for issue #5.
- Verified once: scheduled backups ran, and README restore into a fresh volume brought back data and the migration journal; api healthy.

## [2026-11-11] work | tailnet access
- Tailscale sidecar built for issue #6; traps in docs/agents/development.md. Verified: HTTPS 200 and HMR from tailnet, refused off-tailnet.
- engineering: README steps very short and non-technical; commits subject line only. (user)
- rules: Privacy, no names of the user's other projects or private hosts; D4 reworded to match. (user)

## [2026-11-11] work | roadmap created
- Created `docs/roadmap.md`: phase-based progress tracker with checkboxes for issues #1–#59.
- Added roadmap as a source in index; added roadmap upkeep rule in engineering.

## [2026-11-11] work | app shell
- Issue #8: app shell with TanStack Router, Tailwind and shadcn Sidebar; theme narrowed to dark only on the issue. (user)
- decisions D8 code-based routes, D9 on-demand Playwright `browser` service; detail in docs/agents/development.md.
- engineering: explain options in plain terms. (user)

## [2026-11-11] work | installable PWA
- Issue #7: vite-plugin-pwa with dev SW on, since the stack runs only the dev server; decisions D10 icons from one SVG. Detail in docs/agents/development.md "PWA".
- Verified: Chrome reports no installability errors; SW controls the page; manifest, SW and icons served over tailnet HTTPS; installed on Android, opens standalone with its icon (user).

## [2026-11-11] work | phase 1 data model grilling
- Issue #9: grilling the Phase 1 data model; engineering: design for the finished app, no interim shapes. (user)
- decisions D11 to D19 (D14 supersedes D2); glossary: Follow-up, Calendar, Option list, Palette, Custom field, Widget; new ui page from the user's design-rule note.
- vision, roadmap, issues #60 to #70 created, Phase 1 to 5 issues reworded; Planner renamed Calendar in nav.

## [2026-11-11] work | entity-type registry
- Issue #60: `packages/shared` with the registry (decisions D11) and `baseColumns()` (decisions D12); conventions pointer in engineering "Consistency".
- decisions D20 (`updated_at` via Drizzle), D21 (field properties added per kind when needed).

## [2026-11-11] work | settings store
- Issue #62 done before #61 at the user's call (#61 reads journal retention from settings); decisions D22 (settings declared in shared), D23 (TanStack Query).
- Trap: the dev `api` applies a migration as soon as it is generated; recorded in docs/agents/development.md "Migrations".

## [2026-11-11] work | change journal
- Issue #61: decisions D24 (generic journal trigger, stack undo without redo); undo toast moved to ui "App pieces".
- Traps in docs/agents/development.md: cascade journal order, unjournaled raw writes, Sonner's global toast store in tests.
- User: build each piece finished even with one item (engineering "Built to expand"); Settings reworked to sections, cards and Save (decisions D25); strict journal (decisions D26).
- bugs page created: B1 (test database teardown).
- tech-debt page created: undo and unique keys. decisions D27 supersedes D22 (setting kinds ship complete).

## [2026-11-11] work | option lists and palette
- Issue #63: decisions D28 (one helper and api for every list, colour required, Palette only for now) and D29 (Lists page outside Settings, card Save, Edit list from pickers). (user)

## [2026-11-11] work | page top bar
- decisions D30 (title bar on every page, sidebar toggle stays in the sidebar); ticket written for the implement skill, not filed. (user)
- ui Rules: cards and page width reviewed and kept. index Open: help text amount deferred. (user)

## [2026-11-11] work | page top bar built
- ui: Page owns the top bar and title; AppShell keeps only the sidebar frame. Page has no description.
- US spelling adopted (engineering "Consistency"); current pages, docs and code renamed (colour to color). (user)

## [2026-11-11] work | rich-text notes field
- #64: `richText` field kind, shared TipTap schema, api columns and parse, `RichTextEditor` (decisions D31).
- ui catalog: RichTextEditor, Toggle.

## [2026-11-11] work | organizations
- #10: generic entity engine (decisions D32), all field kinds but relation (D33 supersedes D21), record create, edit and delete UX (D34). (user)
- Link tables renamed `<type>_<field>_links` before commit; dev database migrations reset with the user's approval. (user)
- ui catalog: entity pages, EntityFields, EntityFormCard, field kinds, Table, Checkbox; Page `actions`.

## [2026-11-11] work | new record page fixes
- bugs B2, B3: Cancel on the new record page leaves for the list, guarded; Save returns to the list. (user)
- bugs B4: the Delete icon that wrapped on phones was in the option rows on the Lists page, not the record top bar. (user)
- Dialog Create stays on the list, like the full form Save. (user) Option rows show each extra's label (Can employ); extras and the row button wrap as one group.

## [2026-11-12] work | shared ui patterns
- Page layouts, typed page actions, PageNav, DataTable, OverflowList, ResponsiveDialog with view stack, record read-only view, Lists tabs, Settings rail (decisions D35 to D41). (user)
- Rule: rows never wrap; option rows show extra labels once as column headers; "Add" is a dashed row. (user)

## [2026-11-12] work | shared ui patterns, round 2
- Record actions on the Details card, back arrow on record pages, `Actions` for bar and cards (decisions D42). (user)
- DataTable: bordered frame, whole row opens the record, columns fit (decisions D43). Help text once, on fields (decisions D44). (user)
- Rich-text toolbar: the active format reads clearly (the stock Toggle "on" matched hover). (user)

## [2026-11-12] work | shared ui patterns, review fixes
- Two-axis code review (standards, spec); fixes landed in shared pieces: `ResponsiveDialog` starts each opening fresh, option list extra help opens on tap and describes its controls.
- Decisions D25, D29, D34 to D37 marked superseded in part; `wiki/ui.md` and `docs/agents/development.md` brought in line with the code.

## [2026-11-12] work | ui structure pass planned
- Token rule widened to type scale, spacing, padding and look-defining sizes (`wiki/ui.md` Rules). (user)
- Agreed: inset frame, tokens, sidebar groups, Customize page, record Edit/View, two layout bugs; decisions land with the implementation. (user)

## [2026-11-12] work | type, spacing and size tokens
- Token groups and the app's class merger for generated pieces: decisions D45, `wiki/ui.md` Tokens.
- New page `gotchas`; tech-debt bullet for tokens generated markup must match.

## [2026-11-12] work | inset frame, sidebar groups, config layout
- Inset panel that scrolls itself from `md` (decisions D46); config pages anchored left with a bordered rail (decisions D47).
- Sidebar: separators, header at bar height, entity-type group "Collections". Sideways page scroll fixed (bugs B5).

## [2026-11-12] work | Lists page renamed Customize
- Sidebar entry, page and routes now Customize (decisions D48, supersedes part of D40); tabs keep Lists and Colors.

## [2026-11-12] work | page bar breadcrumb
- Record and new record pages show `<list> / <title>` in the page bar; back arrow removed (decisions D49, supersedes part of D42).

## [2026-11-12] work | record Edit/View toggle and rich-text frame
- While editing, the Details card shows View in Edit's place; rich text shares one frame in view and edit (decisions D50, supersedes part of D36 and D42).

## [2026-11-12] work | URL shows its host; field placeholders
- URL values show the host without `www.` plus an external-link icon, full URL on hover, no underline, in the record and the list. Kind parts may declare a placeholder (URL, email).

## [2026-11-12] work | quieter Option list rows, Palette dots, drag axis
- Row move and delete fade until hover or focus (`row-idle` variant, `--opacity-idle`), delete turns red on hover; name input capped; Palette rows show a `ColorDot` over the native picker, no hex.
- Bug B6 (sideways drag) fixed.

## [2026-11-12] work | ui structure pass closed, follow-ups open
- Final whole-range review stopped by a usage limit; `npm run check` passes on `b4640a2`. Follow-ups in index Open.
- Agent prompts include "finish the whole task"; plans list each agent as model, effort and task on one line; effort high unless the task is small and safe. (user)

## [2026-11-12] work | design reference added
- Claude Design prototype export in `docs/design/reference/`, read-only after setup; reading guide in `docs/design/README.md`; listed in index Sources and AGENTS.md "Docs". (user)
- Screenshots quantized to 256 colors (19 MB to 6 MB), names unchanged; originals only in the user's export.
- Biome excludes `docs/design` via `files.includes`.
