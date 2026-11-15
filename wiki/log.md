# Log

_Kind: history. One entry per session that wrote to the wiki, newest last. Recent: `grep '^## \[' log.md | tail -5`._

Entries before the 2026-11-12 lint: `git log -p -- wiki/log.md`.

## [2026-11-12] lint | full lint and cleanup
- Every page checked against its sources; untagged lines fixed; superseded decisions removed, partly changed ones rewritten to what is in force (user). New page `writing` with the lint traps (user).
- ui Rules: look at the design reference before building or restyling a screen, may improve on it, decisions stay until the user approves a change (user).
- New engineering rule: code never cites the wiki (user).
- Theme: dark and light mode, dark by default (user), replacing dark only from issue #8.

## [2026-11-12] work | design reference features ticketed
- User approved design features as issues #71 to #85 and folded smaller ones into open issues; roadmap and vision updated (user).
- Decisions: D17 narrowed, D51 Planner page, D52 Archive (user). Glossary: Planner, Archived, Notification; re-applying is a new Application (user).

## [2026-11-12] work | UI aligned with the design reference
- User approved: back arrow on record pages (D53, replacing D49), design density (D54), the phone tab bar and More sheet (D58; D30 points at it), inline editing (D59; D29 loses its card Save), record pages laid out like the design with Delete in the page bar menu (D60 replaces D36, D50 and D55, deleted; D34 and D42 rewritten).
- Config pages: D56 (icon rail, raised panel) replaces D47, deleted; D39 points at it; the Colors tab gets a section title; only the panel's content scrolls, D46 points at D56 (user).
- Toasts: D57 (one at a time, bottom center, Undo only on deletes, archives and bulk changes); D15 and D24 point at it; D24 gains linear redo on Ctrl+Shift+Z (user).

## [2026-11-12] work | shell nav levels
- D61: three nav levels by window width (tab bar, icon rail, full sidebar) from Tailwind's `md`/`lg`, asked in JS by the same media query; config rail placement by the main panel's width (user). D30, D39, D41, D56, D58 point at it.
- Gotchas: `innerWidth` against media queries, Biome and named container variants. Tech-debt sidebar line rewritten.

## [2026-11-12] work | record header and picker like the design
- User asked: record facts as plain text, a small-label fields card, the record's `⋯` at the header's top right with primary actions to its left, the picker's "Search or create" on top with an optional Edit list button per use (user). D29, D42 and D60 edited.

## [2026-11-13] work | form dialogs hang near the top on phones
- User approved: phone dialogs drop the bottom drawer for the top modal like confirmations. D38 first point rewritten (user); ui.md rows follow.

## [2026-11-13] work | per-list Color switch
- decisions D62: Palette-colored lists get a Color switch, off by default, stored as derived settings.
- ui: OptionBadge and OptionListEditor rows point at it.

## [2026-11-13] work | list card header hint, move handle on the right
- decisions D44: an Option list's card may carry a short hint in its header row (user asked, design parity).
- ui: OptionListEditor and TitledCard rows follow.

## [2026-11-13] work | full form is the record page as a draft
- decisions D34: "Full form" opens the record page as a draft, saved with Save (user approved the edit).
- ui: Entity pages and InlineField rows follow; EntityFields row merged in.

## [2026-11-13] work | option picker search only for 7+ options
- decisions D13, D29: search and quick-add only with 7+ options; every picker ends in "Edit list" (user approved). ui OptionPicker row follows.

## [2026-11-13] work | inputs get scoped names and labels for Android autofill
- ui native-input rule: every text input gets an `inputName` name and a label.

## [2026-11-13] work | Organization types renamed to Organization kinds
- glossary, decisions D-entries on option lists, link table names and list colors say "kind" (user approved the rename).

## [2026-11-13] work | Organization field is Kind, singular
- field key and label `kind`; link table `organizations_kind_links`; the list keeps plural names (user).

## [2026-11-13] work | Organization Kind is one option
- `kind` is a singleOption like `location`; migrations 0014 to 0016 convert and drop `organizations_kind_links`; its undo rows are deleted.

## [2026-11-13] work | Fields & lists tabs: Fields, Lists, Colors
- Fields tab: per entity type, locked built-in fields then its owned lists; Lists tab: shared lists (decisions D63).

## [2026-11-13] work | Android autofill chips researched
- ui native-input rule corrected: Chrome ignores autocomplete=off as a type hint; the accessory buttons have no web-side opt-out. Findings in `docs/agents/research/chrome-autofill.md`.

## [2026-11-13] work | Fields & lists tabs: Lists, Colors, Built-in
- Built-in is its own tab with a locked card per entity type; Lists holds every list; sections carry a description (decisions D63).

## [2026-11-13] work | LineInput: one-row textarea for app text fields
- Tries the textarea workaround for Android accessory buttons (ui, `docs/agents/research/chrome-autofill.md`); unverified on a device.

## [2026-11-13] work | Round 9d UI consistency
- One nav item look, one in-place and one form height, field labels faint, left and right safe-area insets (ui Tokens).

## [2026-11-13] work | Round 9e cleanup and scratch-file items
- Deleted unused `CardSaveFooter`; settings save text in development.md fixed. Open thread: drag handle side. Gotcha: old undo rows (api).
- ui: `--stroke-icon` stays out of the merger lists; LineInput url clip. index Open: Chrome line confirmed on Android.

## [2026-11-13] work | Round 10 deletes, clearing, accent, settings, phone dialogs
- Record delete always confirms (shared `ConfirmDialog`), Undo after. Single pickers get "None", dates a clear button.
- Accent derived from `--primary`; Settings > Appearance picks one of 8 swatches (migration 0017). Settings sections are sub-routes (decisions D64). Config pages scroll the main area or document, not the card.
- Phone: confirmations centered, form dialogs a bottom drawer. D38 now says desktop dialogs hang near the top, as built (user approved).

## [2026-11-14] work | Journal retention fixed at 24 hours
- "Keep undo history" setting removed (migration 0018); retention is a constant in `journal.ts`. Settings now has only Appearance. D15 and D19 edited with approval (user).

## [2026-11-14] work | Reduce motion setting, record name wraps
- Reduce motion: System, On, Off (migration 0019); `data-motion` on `html` (ui Rules). Record name wraps with `field-sizing` (ui RecordLayout).

## [2026-11-14] work | Table link label, hover icon, plain option text
- `linkLabel` and the `row-rest` icon in URL cells; list cells show options of a color-off list as plain text (D62 first bullet edited with approval, user).

## [2026-11-14] work | Fields & lists: one surface
- Config sections no longer sit in a raised panel; badge preview only when a list's color is on. D56 and D59 edited with approval (user); ui.md config and PageNav lines follow.

## [2026-11-14] work | Copy pass: add row, full page, picker, notes
- D59 add-row copy now "Add option" (user approved the edit). Dialog button is "Open full page"; `docs/agents/development.md` follows.

## [2026-11-14] work | Decisions prune
- Deleted D10, D23, D25, D30, D40, D41, D46 and 19 detail bullets or Supersedes lines; fixed D34, D39 wording and references in development.md, ui.md, bugs.md (user).

## [2026-11-14] work | Open threads from the design-align rounds
- Index Open: tap-area overlap, dialog focus, Android quirks, light theme checks. Rejected: bullets on D53, D58, D60, D62 so rejected directions are not redone.

## [2026-11-14] work | Contacts (#11)
- D65: fixed Email and Phone plus a Contact methods list; `labeledValues` kind noted on D33. Glossary: Contact method. Docs: development.md fields and entity types, ui.md field kind parts.

## [2026-11-14] work | Contact Types renamed to Kind
- D65 dated line: Kind field and Contact kinds list (migration 0023). Glossary, index Open and vision.md use the new names.

## [2026-11-14] work | Pickers, record search and linked-record cards (#12)
- ui.md: `PickerSurface`, `PickerSearch`, RelationPicker (`exclude`, own width token) and `LinkedRecordsCard` rows; RelationPicker dropped from Planned; confirm and unsaved-changes rows merged, Planned intro folded into its bullet, to stay under cap.
- ui.md: `count` on TitledCard; linked-card titles are the type's plural label (Contacts, not the design's People).
- Glossary Contact: undated links to Organizations, optional Role from the Roles list.

## [2026-11-14] work | #28 moved to Phase 2
- Generic entity links moved before #32: nothing in Phase 1 uses them, since @mentions keep their own table (D18). (user)

## [2026-11-14] work | @mentions and backlinks (#65)
- decisions D66: live names, greyed when deleted, no create from the @ list, "Mentioned in" card.
- ui.md: MentionedInCard row; RichTextEditor row covers mentions and the @ list.
- glossary: Mention.

## [2026-11-15] work | Custom fields (#66)
- Design calls settled with the user: decisions D67.
- S9 done: migration 0028_starter_custom_fields moved Website, LinkedIn page, Location (Organizations) and Location (Contacts) into custom fields with fixed ids and their data. Location left the record header facts and the quick-create dialog; custom list fields are now searchable by option name.

## [2026-11-15] work | Field sheet for custom fields (#66)
- ui.md: CustomFieldSheet row, FieldRows row updated; built-in rows open nothing until the built-in sheet.

## [2026-11-15] work | New field sheet (#66 R5)
- Add field row opens NewFieldSheet; AddField removed. Relation kind left out of the grid until it has a target setting.

## [2026-11-15] work | Change kind view (#66 R6)
- ConvertDialog became ConvertView, pushed in the field sheet; KindPicker and ListPicker shared with NewFieldSheet. Text to list does not yet add distinct values as options (api only clears non-matching).

## [2026-11-15] docs | Copy rules after #66 drift
- ui: Copy and press-to-edit rules; dropped the deleted CountTabs and Tabs mentions; merged rules to stay at the cap. glossary: UI label. engineering: tests by role, study items into acceptance lists. Banner on fields-and-lists-ux.md (D69 supersedes). From fields-ux-sweep.md section 5 (user).

## [2026-11-15] work | Field sheet rework (#66 B1)
- ui: SettingRow lifted from SettingsRows; field sheet uses it with ChoiceField (press Type or List to pick). A save that clears values toasts with Undo; settings always preview.

## [2026-11-15] work | Copy pass and phone index (#66 B2)
- Copy per fields-ux-sweep.md; one wording per custom-field error (shared parser and api, client shows it). New field uses the sheet's Type menu. `ResponsiveDialog` `autoFocus`; Settings skips its phone index with one section; `useBelowRail` follows the main panel; locks on Lists index rows.

## [2026-11-15] work | Relation custom field, api and shared (#66 R12a)
- D72: ids in JSONB, `Relations` in `apps/api/src/entities/relations.ts`, delete strips, `related` on records. Web has a placeholder `RelationControl`; the picker is the next step.

## [2026-11-15] work | #66 final review fixes
- User list `hint` dropped end to end, migration 0027 regenerated (0028 snapshot re-chained); relation target now checked against `linkableTypes`; list Color switch saves silently with errors shown.
- Left: journal label is fixed before the lock (`journal.record` takes a string); needs a label callback.
