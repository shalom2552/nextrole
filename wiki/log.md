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

## [2026-11-15] work | record pages get the design's side panel
- ui: "Page width by page kind", "Record page" and "Facts line" (panel at the right, below when narrow; Contact facts are Email and Phone); ui-catalog: `RecordSection`, `LinkedRecordsSection`, `MentionedInSection`.
- Checked from screenshots at 360, 412, 1024 and 1440 wide; a separate reviewer ran on the live app, its tap-area and hover-shift findings fixed.
- Seen, not changed: Details text values are 28px tall inside 44px phone rows, so taps above or below them miss.
- Then linked rows' Edit shows on hover, a section's Add is an icon-only "+", stacked list rows no longer cut an email with room to spare, and number inputs lost their step arrows. ui: "Rows never wrap", "Row actions".
- The user first wanted fewer things in the panel, then kept linked records and Mentioned in there: the main column is for the record's own big content still to come (Activity, Applications). ui: "Record page".

## [2026-11-15] work | softer agent model rule
- engineering "Agents": model and effort matched per task, Opus by default, Fable saved since it is usage-limited.

## [2026-11-16] work | hardening pass: api fixes
- bugs B8 onward: fixes from the api audit of the hardening pass.
- engineering "Consistency": api refusals go through `Refusal`, row updates through `updateChanged`.
- gotchas: dangling custom ids also cover options.

## [2026-11-16] work | hardening pass: web robustness
- bugs B19 to B28: offline, failed and slow requests, swallowed write errors, pickers, invalid in-place values, unsaved drafts.
- ui and ui-catalog: in-place values keep an invalid draft at the field; leaving a record page saves what is being typed; `LoadError` `inline`.
- gotchas: `mutate` callbacks skipped after unmount.

## [2026-11-16] work | hardening pass: api review fix-ups and cleanup
- bugs B29 to B32: Origin check without fetch metadata, value shapes, fill counts, constraint mapping by name.
- engineering "Consistency": the `Refusal` and `updateChanged` lines say what the code does; `check` now also fails on import cycles, undeclared dependencies and floating promises.
- gotchas: value shapes after an undo; pg `query_timeout`. ui-catalog: `HitRow`, `IconMark`, `FieldGoneView`, list parts.

## [2026-11-16] work | hardening pass: web review fix-ups
- bugs B33 to B40: failed refresh over loaded data, typing lost in sheets on Back, opened offline, dev proxy Host, keepalive saves, empty-looking options, Fastify's words, stale field error. B34 also corrects B26's cause.
- ui: "Leaving mid-typing" split out of a `(user)` bullet and scoped; "Data stays on screen". ui-catalog: `Loaded`, the shell guard.
- gotchas: TanStack reconnect defaults, test notification timing, Vite proxy Host.

## [2026-11-16] work | hardening pass: UI polish
- bugs B41 (focus after a dialog), B42 (undo deadlock with an option save); gotchas: Radix dialogs with no Trigger.
- ui: toast wording, values saved in place toast nothing, "Saving…" while leaving waits, "+N" in a row is no control.
- ui-catalog: EmptyState sentence required, `DialogViewBody` `note`, `EntityRecordSkeleton`, skip button.

## [2026-11-16] work | hardening pass: second web review fix-ups
- bugs B43 to B49 (typed value through a closed page, stale cache after a failed refetch or undo, deleted record as stale, failed loads read as empty, page bar not announced, keepalive budget); B37 status reopened, completed by B43.
- ui: "Leaving mid-typing" scoped to what saves in the background; "Data stays on screen" points at `PageStatus` instead of copying its words. ui-catalog: `Loaded` gone rule and `bothLoaded`, `InlineField` `copyKey`.
- gotchas: `invalidateQueries` swallows refetch failures; test waits on the page bar instead of a zero timeout; `cleanup()` and deferred effect cleanups.

## [2026-11-16] work | hardening pass: UI review fix-ups
- bugs B50 (focus after a dialog), B51 and B52 (undo and gone targets); gotchas: what Radix and Safari leave focused.
- ui: toast wording follows the user's examples, thing first; labels built in `changeLabel`. ui-catalog: Undo toast row.

## [2026-11-16] work | hardening pass: third web review fix-ups
- bugs B53 to B60 (kept value saved over a newer one, by leave, hide or stale cache; copies dropped by another tab or kept for good; deleted record flashing back; out-of-order saves; stale read after a write; leaving waited for the refetch); B37 back to fixed.
- ui: "Leaving mid-typing" says a kept value over a newer one waits for Enter or blur; "Data stays on screen" names the after-undo exception. ui-catalog: `InlineField` `copy`.
- gotchas: the `cleanup()` bullet replaced by the trap it hid: a mutation's `mutationFn` runs some microtasks after `mutate`.

## [2026-11-16] work | hardening pass: final server review fix-ups
- bugs B61 to B67 (undo, record delete, field create and multi-row writes out of lock order; expired change cleanup; lone surrogate halves); gotchas: the lock order trap, and undo leaves only list option ids dangling.
- index Open: two-tab last-write-wins added.

## [2026-11-16] work | hardening pass: final web review fix-ups
- bugs B68 to B83 (in-place field state table, reconnect resend, read since mount, focus return, tooltips on touch, picker keyboard, double create, facts errors, docked Escape, idle row actions); B53, B54 and B82 reopened by later entries.
- gotchas: three library traps (TanStack cache writes, Radix tooltip focus, cmdk focus); tech-debt: hand edit in `tooltip.tsx`.

## [2026-11-16] work | hardening pass: closing
- ui: Keep editing returns to the field being typed in. engineering: agents clean up before reporting. index Open: offline `gcTime` and crash Retry added.
- The option-name refusal is one shared check (`optionNameTaken`, `parseOptionName` with `taken`), run by the web before sending again; B79's fix line predates this.
- A lint is due (19 entries since the last one); the rules leave it to the user to accept.

## [2026-11-16] work | hardening pass: segmented control on Settings
- ui: few fixed choices show as a segmented control; ui-catalog: `SegmentedControl` joins the segmented row.
- gotchas: scripted arrow presses in a Radix radio group.

## [2026-11-16] work | hardening pass: last review fix-ups
- bugs B84 to B87 (kept copy over a fresh save, notes key order, trimmed value as "changed since", unseen row actions taking taps); ui-catalog: `row-idle:unseen`.
- tech-debt: a record delete can deadlock with an undo (503); development.md says what the lock order holds.

## [2026-11-16] work | hardening pass: Settings polish
- bugs B88 (confirm also ran cancel); gotchas: Radix `AlertDialogAction` closes too.
- tech-debt: `Field` nudge scoped to direct children by hand.
- bugs B89 (long setting name cut short).

## [2026-11-16] work | #13 list toolkit: search and sort (on `feat/list-toolkit`)
- decisions D35 changed in place (search and sort outside table features, list state in the URL), not yet answered by the user; ui-catalog: toolbar row, tokens, picker and `DataTable` changes, #13 left the planned line.
- gotchas: new "Lists" section (router JSON params, unstable `columns`, `useQueries`, NFD) plus picker height cap, portaled Tab order, Playwright background tab; tech-debt: toolbar gaps until #14, loose hand-typed URLs.

## [2026-11-16] work | #14 list toolkit: filter and group (on `feat/list-toolkit`)
- decisions D35 (stale filters kept in the URL, dropped on read; not yet answered by the user); ui: list filters, groups and phone Display rules; ui-catalog: filter and group pieces, `SubViews`, picker and token rows, #14 left the planned line.
- gotchas: refused filter drops all, Escape and `SubViews`, unlayered ghost color, Radix hidden radio input; tech-debt: List toolbar gaps entry replaced by `aria-checked`, history Back, number comma and Equals rounding; index Open: Contacts line closed, number wording added.

## [2026-11-16] work | #15 list toolkit: saved views (on `feat/list-toolkit`)
- decisions D73 (saved views as rows storing the whole state, read tolerantly; not yet answered by the user), D35 bullets merged, D65 folded into D68; ui: saved views, columns, waiting and touch; glossary: Saved view, View type, Column; ui-catalog: view tabs, scroll edges, tokens, #15 left the planned line (the view type switch moves to #20).
- gotchas: the refused-filter line corrected (one bad entry is dropped alone), deferred state flash, jsdom sheets, popover outside press, navigate promise; tech-debt: stacked error toasts, picker click-through, bare phone values, `saveAsNew` retry, view menu `disabled`.


## [2026-11-16] work | list toolkit restyle (on `feat/list-toolkit`)
- ui: Display panel, second toolbar row, `+` new view, groups by several-option fields; ui-catalog: toolbar, view tabs, scroll edges, DataTable and token rows; gotchas: ghost button `!` pointer repointed.

## [2026-11-16] work | list toolkit layout (on `feat/list-toolkit`)
- ui: list rows, Saving a view, Page bar; ui-catalog: toolbar, view tabs, DataTable pin, scroll edges, Actions, token rows; gotchas: scroll capture, sticky fill.

## [2026-11-16] work | Contact Kind built-in, under the name (on `feat/list-toolkit`)
- decisions D68 (Contact Kind built-in, one value); glossary: Contact; ui: Facts line (Email and Phone moved to Details).

## [2026-11-16] work | phone UI bugs: tab scroll, lock over nav, date edge
- bugs B90 to B92; gotchas: phone tap areas in an `overflow-x-auto` box, `z-10` ties with sticky bars (two older bullets merged to stay at cap).
- ui-catalog: `SegmentedScroller`, `--spacing-segment-touch` (was `--spacing-view-tab-touch`).
- Checked by script and screenshots at 360, 412 and 1440 wide; not on a device.

## [2026-11-16] work | renamed the app JobTracker to NextRole
- Code, packages (`@nextrole/*`), compose project, volumes, Tailscale host and GitHub repo (`shalom2552/nextrole`) renamed; journal error codes now `NR001`/`NR002`. `docs/design/` left as is: it is the design, not the app. (user)
- Old test data, volumes and backups deleted, not moved: the data was test data. (user)

## [2026-11-17] work | #16 Stages settings (on `feat/stages-settings`)
- decisions D3 (category per row, coordinator's reading), D28 (fixed lists, `ownSection`, flag list cut); D20 dropped to stay at cap, its trap moved to `docs/agents/development.md` "Traps"; bugs B93, B94.
- ui-catalog: TitledCard, OptionListEditor, FixedListsSection, SortableRows, Select, Tooltip; glossary: Fixed list, Fields & lists; gotchas: portal event bubbling, textarea `scrollWidth` (Playwright tab line dropped, development.md holds it).
- index Open: last Stage and the #17 seam, #16 not-checked list; two pairs of older items merged to stay at 10.

## [2026-11-17] work | #16 closing decisions
- User: no can-employ flag, any Organization can employ; Stage category stays per row. decisions D3, D28, glossary, index Open, `docs/vision.md` updated.

## [2026-11-17] work | #17 Applications (on `feat/applications`)
- decisions D1, D3, D12, D32 (agent choices, user not yet asked), D51 (took D17); D17 dropped to stay at cap, no references; glossary: Work mode.
- gotchas: fixture list slugs, bare Drizzle columns, entity-types import cycle, tap-area checks (four older pairs merged to stay at cap); index Open: Stages question answered, #17 questions added.

## [2026-11-17] work | #67 fixes
- glossary: Hiring role.

## [2026-11-17] work | #67 People on an Application
- decisions D12 and D32 (agent choices, user not yet asked); D28 and D73 lines merged to stay at cap.
- ui: long names wrap in full on phones, linked rows, single pickers open on the current option, 44px typed values; ui-catalog: LinksSection, PickerItemName, PickerMore; gotchas: shadcn overrides, link fixture sides; index Open: #67 questions.

## [2026-11-17] work | #18 Source channels and Application Source
- decisions D12 (Source columns, referrer delete, removed-from count; agent choices, user not yet asked); ui: Details labels wrap, relation picker checks current, Referred applications; ui-catalog: ApplicationsSection pair; gotchas: `source_channels` in the Palette test trap.
- bugs B95 (delete count), B96 (Stage badge cut); index Open: #18 questions.

## [2026-11-17] work | Record header and linked rows polish
- ui: record actions in the page bar, facts in one row on phones, card rows ruled off, press fill (user asked); index Open: closed the record actions question; ui-catalog: ApplicationsSection.

## [2026-11-17] work | Stage and colored option look
- ui: Option lists line, a colored value is a dot and its name (the design won over "color badges" for the polish run).

## [2026-11-17] work | Record pages polish F1
- ui: `recordName` names an Application everywhere, typed facts read as choices, picked names and Details values wrap, empty panel sections, notes box, one focus ring; index Open: dropped the stale Stages count clause.

## [2026-11-18] work | Record menu moves to the name line
- ui: the more menu left the page bar for the right end of the name's line; reverses the 2026-11-17 bar rule.

## [2026-11-18] work | Application core fields
- decisions: D68 now lists an Application's four built-ins and the preinstalled custom fields (user), Salary as a custom type, #90; D12 points to it for Source.
- ui, ui-catalog, glossary, gotchas: Referred applications gone, Mentioned in lists relation holders, Work mode and Source no longer built in, drizzle CASCADE trap; index Open: Source line and relation filter items reworded, vision.md drift added.

## [2026-11-18] work | Stage history (#19)
- decisions: D74 (Stage is the newest entry, merge time, usage, label callback); dropped D5 and D8 for room. glossary: Stage history, Merge quick Stage changes.
- gotchas: Stage lock, `installJournal` in older-migration tests, anchor positioning fallback, TZ in tests. index Open: label callback half done, #19 questions. ui: pick-only exception, in-place edit toast, row as edit button.

## [2026-11-18] work | Settings and Fields & lists redesign
- ui: new Config pages bullet, Hints rule, 14px phone help, accent dropdown (user: modern, organized, shared components). ui-catalog: RowGroup and stale rows fixed, new tokens. index Open: redesign questions.
- engineering: the user wants an extra pass after each task for small UI bugs, drift and critique; plans and tickets are guidance (user).

## [2026-11-18] work | Starter fields (#90)
- decisions: D68 bullet (declared once, installed in migrate, `installed_starter_fields`). glossary: Starter field (Work mode term dropped for room). ui: field delete without confirm, empty date color.
- gotchas: entity_type check, seed by label, date box flex-basis, migrate installs starters; two merged, TZ bullet dropped. index Open: #90 questions, #17 and #19 merged. roadmap #90 checked.

## [2026-11-19] work | UI sweep (`feat/ui-polish`)
- ui: Sizes and edges, States and motion, History bullets; `recordIdentity` naming, no config panel on a phone, header action by main column width, New page Save and Cancel in the header and a phone bar; view switching replaces (user); self-check at five widths, alignment, true hints, `ui-check` last. Merged short bullets for room.
- ui-catalog: rows for `ActionRow`, `MoreMenu`, `CardRow`, `HiddenNames`, `showErrorToast`, history layers and trail; removed tokens dropped, new ones added. gotchas: TanStack history batching; tap-area bullets merged.
- tech-debt: Button sizes and Tooltip arrow edits, the history blocker, the Columns `div` group; the "Back with a sheet open" entry paid. index Open: #19 Stage history card item closed. glossary: Stage history is a card.

## [2026-11-19] work | Role as a list, side panels, facts order
- decisions D1: an Application's Role picks from the shared Roles list, no Job title field (user). glossary: Role; Merge quick Stage changes folded into Stage history.
- ui: panels beside a main column scroll on their own (user), Skip to content, centered main column on wide windows (coordinator, open to overrule), facts order and gap (user), `useRecordIdentity` naming, option delete counts records and links. ui-catalog: fact and panel tokens, `page-scroller`, `useRecordIdentity`, `suggest.tsx` gone.
- gotchas: Drizzle runs by `when` only, option name cap in migrations (two tiptap bullets merged). docs/agents/development.md: naming through `useRecordIdentity` and `Subtitles`, seed Roles. index Open: delete menu width, mixed Roles list.

## [2026-11-19] work | Starter fields reworked
- decisions D68: the starter set the user chose (core in the table, extras off it, Selects for recurring values, Referring organization dropped). glossary: Role, Source.
- index Open: #90 questions trimmed (How we met and dropped Last talked settle two), fields in the main column floated. docs/agents/development.md: the 0052 drop, test database lists.
- ui "Data stays on screen": failed loads come back once the server answers any read (the page's other Retry used to leave them up). docs/agents/development.md: the same, under `createQueryClient`.

## [2026-11-19] work | Bulk actions (#73)
- docs/agents/development.md: the three bulk routes, `bulkLimit`, the partial failure rule, lock order for a delete of several. ui: Bulk actions and the phone row exception, the choices all the coordinator's. ui-catalog: bulk bar, selection, registry, delete confirm hook, `--control-edge`.
- tech-debt: Checkbox edit, bulk set per record, bulk delete in the deadlock entry, `removedFrom` for a set. bugs B97, B98. index Open: #73 questions.

## [2026-11-19] work | UI writing rules (Apple voice)
- ui-writing: new page with the voice, capitals, patterns, descriptions, where text lives and fit (user). Server refusals keep their own exact wording (user).
- ui: "Formats" keeps only the behavior rules and points at ui-writing; Fields & Lists, Built-In and List field renamed. index: ui-writing row.

## [2026-11-19] work | UI text: final editor pass
- ui-writing: comma before the last of three, "doesn’t exist" for a missing thing, the short reason in a failure toast, how to change a text, the strict hard-coded text check. glossary: Merge Stage Changes, `terms.select`.
- Old names (Palette, Select, About, Fields & lists, Built-in as a place, sentence-style labels) replaced in ui, ui-catalog, decisions, gotchas, index and `docs/agents/development.md`, which gains a Text section. index Open: the "name exists" item closed.

## [2026-11-20] work | Speed rules
- speed: new page, six rules from the speed run (statement counts, memoized rows, root custom properties, write refetch, no needless waits, measure per ticket). engineering and index point at it.
- docs/agents/development.md: "Speed checks".

## [2026-11-20] work | List windowing
- speed: the `content-visibility` rule became the windowing rule; decisions D35 records `@tanstack/react-virtual` and the find in page loss.
- docs/agents/development.md: "Fields and records" says how rows are drawn and how tests size them.

## [2026-11-20] work | Phone list gap
- bugs B99: a stale row measurement cache drew a gap above a phone list's first row.

## [2026-11-20] work | Select all stops at the bulk limit
- ui "Bulk actions": Select all picks the first `bulkLimit` rows (user), where it picked every row and left the actions off. At the limit on a longer list the bar reads "500 of 1600 selected" beside "500 at most" (user).

## [2026-11-20] work | List picker search
- ui-catalog "Field sheets": `ChoiceField` `search` and its create row; the List picker of a field uses both (user).

## [2026-11-20] work | migrations replaced by a baseline, leftovers removed, scripts page
- engineering "Quality" and "Consistency": leftovers go before a task is done; one baseline, no migrations, while the database is development only (user). decisions D6, D68.
- New page [scripts](scripts.md): every kept script and when to run it (user).

## [2026-11-20] work | louder group titles, leaner Settings text
- ui "Config pages": group titles a step over row names, on the card edge; Settings drops section and group descriptions and needless hints (user).
- ui-writing: examples swapped for copy that still exists.
