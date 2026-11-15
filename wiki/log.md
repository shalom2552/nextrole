# Log

_Kind: history. One entry per session that wrote to the wiki, newest last. Recent: `grep '^## \[' log.md | tail -5`._

Entries before the 2026-11-15 lint: `git log -p -- wiki/log.md`.

## [2026-11-15] lint | pointers, IDs and caps after the cleanup
- References to deleted decisions repointed in wiki and docs (D26, D27, D33, D42, D43, D45, D64, D73); development.md: stale `OptionPicker` props line fixed.
- Checked by script: every path, symbol and decision ID named on a current page exists; caps and index rows hold. Not re-read line by line against behavior.
- Code brought back to decisions D34 (record delete asks only when referenced) and create dialogs ask before dropping typed text (`useDialogDraft`), both the user's pick. Log entries before this lint dropped (writing "Log").

## [2026-11-15] work | config pages follow the design again
- decisions D56: raised panel at every width, tabs above it when narrow (index page dropped); ui-catalog: `RowsCard`, `SegmentedNav`.
- AGENTS.md: deleting files the work leaves unused needs no asking (user).
- decisions D62 (no Color switch), D65 (no Contact methods), D68 (core built-in fields only, one Fields section); glossary: Contact, "About"; dev data reset and reseeded with the user's OK.

## [2026-11-15] work | polish pass, phone first
- ui: "Phone sizes" convention; ui-catalog: `AddRow`; decisions D56: one section shows no nav.
- Checked from screenshots at 360, 412 and 1440 wide (every page, sheets, pickers, menus), not on a device; no separate reviewer ran.

## [2026-11-15] work | config pages always show their nav
- decisions D56: one-section bullet dropped; Settings shows its rail or tabs with one section. The user: not every choice is a decision. (user)

## [2026-11-15] work | docked side panel for fields and lists
- ui-catalog: ResponsiveDialog `side` and `heading`, LinkRowList, ListTitleField.
- Picked from a scratch demo outside the repo (`/tmp/list-panel-demo`).
- Follow-ups: a field row's lock and table marks open the row; Escape on the rows closes the panel.

## [2026-11-15] work | New opens the full page
- decisions D34: New opens the record's full page; the create dialog and `quickCreate` are gone (user). D67 and ui-catalog follow.

## [2026-11-15] work | decisions get a bar and a cap
- rules "Project rules": decisions only for data model, stack, architecture or costly product choices; UI goes in `ui.md`; cap 150 (user).
- engineering: approved choices and conventions no longer all go to decisions (user).
- decisions pruned to 29 entries (user's OK): UI entries moved into `ui.md` conventions; D9 and D58 dropped too (cheap to reverse; nav now in `ui.md`); D72 trap moved to gotchas; references repointed.

## [2026-11-15] work | softer agent model rule
- engineering "Agents": model and effort matched per task, Opus by default, Fable saved since it is usage-limited.
