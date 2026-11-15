# Fields & lists: whole-area UX study

> [!WARNING]
> Input to decisions D68 to D72; where they differ, the decision wins. D69 replaces the buttons and wording in 3.4 to 3.7 (settings are press-to-edit, the kind is "Type"); D70 replaces the page per list in 3.8 and 3.9 with a sheet; D71 drops the confirm when a type change loses nothing (3.6). Wireframe labels are placeholders, not copy: final text follows the Formats in `wiki/ui.md`. Decision numbers below that are no longer in `wiki/decisions.md` moved to `wiki/ui.md`.

Date: 2026-11-15. Branch feat/phase1 with the uncommitted #66 work. Read-only study; nothing in the app or its data was changed. Measurements come from Playwright against the live app (desktop 1440x900, Pixel 7 at 412 wide, and 360 and 393 wide), scripts in `.browser/fields-study/`.

## Summary

Organize the page by record type, like every mature CRM does: one page per type listing all its fields (built-in ones locked, custom ones editable) in record order. A tap on a field opens one sheet that holds everything about it: name, kind, kind settings, list options, column, delete. Kind changes go through one "Change kind" view that shows what happens to the values before anything is saved. Lists become an index (search, counts, where each list is used) with a page per list, and the user can make their own lists, also from inside a field. On phones the page nav becomes an index page instead of a sideways bar.

## 1. Problems today, ranked

| # | Problem | Evidence |
| --- | --- | --- |
| 1 | A field can only ever be Text. New fields are created as Text (`CustomFieldsTab.tsx` `AddField` sends `kind: "text"`), the row shows the kind as plain text with no control, and the api refuses any kind change (`apps/api/src/custom-fields/routes.ts`: "Changing a field's kind is not supported yet."). So there is no way today to make a number, date, list or any other field. This is the user's "How to change the type of a field, I can't". | Custom fields tab, Type column, both widths |
| 2 | The user cannot make a list. Option lists are declared in code (`packages/shared/src/option-lists/registry.ts`); a list field can pick only from the 5 shipped lists (Organization kinds, Locations, Contact kinds, Contact methods, Roles). Tracking "Work mode: Remote / Hybrid / On-site" on anything needs a code change, against the vision's "Configure, don't code". | `customFieldLists` in `packages/shared/src/fields/custom-fields.ts` |
| 3 | One record type's fields are split over two tabs (Custom fields with sub-tabs, Built-in with a card per type), and lists sit on a third with no link between a field and its list, or a list and the fields that use it. To answer "what does a Contact have?" the user visits two tabs and matches them up. | `FieldsPage.tsx` tabs; `BuiltInFields.tsx` |
| 4 | Phone layout breaks. At 360 wide: the page nav needs 399px in 344px, so "Built-in" is cut by 55px with no scroll cue (scrollbar hidden). Still 3px short at 412 (Pixel 7). The fields grid needs 345px in 328px, so it scrolls sideways (17px) and the delete button is cut. "LinkedIn page" is clipped (text 112px in a 94px box). Column headers sit 8px left of the cell text ("Field" at x=72, the name's text at x=80: the input's 7px padding plus border). The settings line mixes sizes: "List" and "Several" labels 12px, the "Locations" select 16px on phones (13px on desktop). | `/fields/custom` at 360, 393, 412 |
| 5 | Lists do not scale. All lists render as full cards on one page: 2463px tall on a phone for 5 lists and 35 options. No search, no per-option usage count (the design shows "3 used"), no "used by which field", no way to spot unused lists. At 30 lists this is a long scroll of everything. | `/fields/lists` phone |
| 6 | Kind settings live on a cramped second line under a one-line row, so the "rows never wrap" rule (wiki/ui.md) is already broken by design, and each new kind (relation next) adds to it. | Location row, 2 lines tall |
| 7 | "Table" switch duplicates #15, whose criterion says "Choose which fields (built-in and custom) show as columns; the choice is saved with the view". Built-in fields have no such switch, so the two will disagree. | #15 acceptance criteria |
| 8 | States are thin. A failed load is red text with no Retry; a failed reorder or delete shows its error under the whole table, not at the row; nothing tells you a field was deleted elsewhere. | `CustomFieldsCard` |
| 9 | Stray bar at the end of the sub-tabs. Not reproduced in emulation: with 2 tabs the strip fits (scrollWidth 204 = clientWidth 204); the muted strip's 3px padding past the last tab is the likely "bar", or a scrollbar on the user's device font. Moot if sub-tabs go (section 2). | `CountTabs` |
| 10 | No path from data to its definition: the record page and list have no "edit fields" entry. Minor: on the record page a list value (Location) starts 8px left of URL values. | Organization record, phone |

The design reference does not solve the phone case either: its own phone mockup of Custom fields stacks the column headers into three rows and wraps each field into three lines (`custom-fields--default--mobile.png`). Its "Built-in" tab also means something else: fixed meanings (Interaction types, Stage categories), not a type's fields.

## 2. Proposed structure

### Mental model

"I want to track X on Contacts" starts from Contacts. Every tool checked starts there too:

- HubSpot: Properties settings with a "Select an object" switch, a search box and filters by group and field type; a property opens an editor with Details, Field type, Usages tabs. ([HubSpot](https://knowledge.hubspot.com/properties/create-and-edit-properties))
- Attio: Workspace settings > Objects > object > attributes; system attributes in the same list, locked (name, configuration and options); custom ones get edit, duplicate, archive from a row menu; "Manage attributes" also reachable from any table view; new attribute is name first, then type. ([Attio](https://attio.com/help/reference/managing-your-data/attributes/create-manage-attributes))
- Twenty: Settings > Data model > object, standard and custom fields in one list, a row menu per field; standard fields cannot be deleted, only deactivated; also reachable from a table's "+" > Customize fields. ([Twenty](https://docs.twenty.com/user-guide/data-model/capabilities/fields))
- Pipedrive: Data fields, per entity, default and custom together; type cannot change after creation. ([Pipedrive](https://support.pipedrive.com/en/article/changing-the-field-type-of-a-custom-field))
- Airtable and Notion edit a field from its column header; Airtable changes type in place, converts what it can and relies on undo. ([Airtable](https://support.airtable.com/docs/customizing-the-field-type), [Notion](https://notion.com/help/database-properties))
- Folk lets some type changes and blocks others (number and date cannot change). ([Folk](https://help.folk.app/en/articles/4991006-custom-fields))
- Linear labels, the closest to shared Option lists: one settings page with search, usage per label (how many issues, last applied), merge duplicates, groups. ([Linear](https://linear.app/docs/labels))

None of them keeps "built-in fields" and "custom fields" on separate pages. Options are per field in all of them except Linear; this app's shared lists (D13, D67) are a real strength (one Locations list for Organizations and Contacts) worth keeping, as long as making a list is as easy as typing options into a field.

### The structure

```
Fields & lists
  Organizations        one page per record type: every field, built-in locked, custom editable
  Contacts
  (Applications, Interactions, ... as they ship, from entityTypes)
  ---
  Lists                index of all Option lists, then a page per list
  Colors               the Palette
```

- Routes: `/fields/organizations`, `/fields/contacts`, `/fields/lists`, `/fields/lists/<slug>`, `/fields/colors`. `/fields` opens the first type on desktop, the index on phones.
- A field opens in a **field sheet** (a `ResponsiveDialog`: dialog from `md`, bottom drawer below; D38). One place for everything about a field, the same on desktop and phone. Rows stay one line.
- Option lists live in both places: owned by nobody, listed under Lists, and reachable from every field that uses them ("Edit options" in the field sheet pushes the list editor, as pickers already do).
- Fixed meanings (Stage categories, Interaction kind and direction, `can_employ`) show where they apply: as a locked extra column in the list (Stages) or as a locked field's values in its sheet. No separate Built-in tab.

### Rejected alternatives

| Alternative | Why not |
| --- | --- |
| Keep tabs by kind of thing (Lists, Colors, Custom fields, Built-in) and polish them | Fixes problem 4 only. A type's fields stay split, and every new type adds a sub-tab to an already overflowing strip. |
| Keep sub-tabs per type inside one Custom fields tab | Two levels of tabs on a phone (page nav plus sub-tabs) is what overflows now; built-ins stay apart. |
| Inline row editing (the design's table, kind settings on a second line) | Fine on 1440px, breaks at 360px (measured above), and gets worse with every kind setting (relation target, list options preview). A sheet holds any setting without breaking the row. |
| A field detail page per field (HubSpot style) | More navigation for a handful of settings; a sheet keeps the list in view on desktop and is native on phones. |
| Options typed per field, no shared lists (Notion, Airtable) | Already rejected in D67 (sharing, colors). "New list" from a field gives the same speed. |
| Lists only inside fields, no Lists page | Built-in lists (Stages, Contact kinds) and lists used by several fields need a home; search across lists needs one place. |
| Colors moved to Settings > Appearance | Possible, but the Palette is data the lists use, and moving it buys nothing now. Keep. |

## 3. Screens and flows

Widths: desktop is the config panel capped at `--spacing-panel` (760px) beside the rail; phone is 360 to 412.

### 3.1 Record type page, desktop

```
+-------------+---------------------------------------------------------------+
| Organiz.  * |  Organizations                                  [+ Add field] |
| Contacts    |  The fields every organization has. Tap one to change it.     |
| ----------- |                                                               |
| Lists       |  +-----------------------------------------------------------+|
| Colors      |  |    Name             Text                  locked       > ||
|             |  |    Kind             List: Organization k. locked       > ||
|             |  |    Notes            Rich text             locked       > ||
|             |  | :: Website          URL           16 filled  [col]     > ||
|             |  | :: LinkedIn page    URL           12 filled  [col]     > ||
|             |  | :: Location         List: Locations 16 filled [col]    > ||
|             |  |    + Add field                                          ||
|             |  +-----------------------------------------------------------+|
+-------------+---------------------------------------------------------------+
```

- Rows in record order: built-ins first in code order (D67), then custom ones in their saved order.
- Built-in row: a lock icon where the drag handle would be (tooltip "Built in: the app relies on it"), kind, no count. Custom row: drag handle at the left (as option rows, round 4k6b), name, kind (for list and relation: "List: Locations", "Relation: Contacts", truncating), "N filled", a quiet column icon when it shows as a list column, chevron.
- A click anywhere on the row opens its field sheet (like DataTable rows). Rename is not inline on the row: one place to edit, and no input padding to misalign headers.
- No column header row: the kind and count read on their own. Removes problem 4's misalignment outright.
- "Add field" at the top right (page actions, D37) and as the last row.

### 3.2 Record type page, phone

```
+------------------------------------+
| <  Fields & lists > Organizations  |
|------------------------------------|
| Organizations          [+ Add]     |
| The fields every organization has. |
|                                    |
| [lock] Name                 Text > |
| [lock] Kind                 List > |
| [lock] Notes           Rich text > |
| ::     Website               URL > |
| ::     LinkedIn page         URL > |
| ::     Location             List > |
|        + Add field                 |
+------------------------------------+
```

- Rows at phone height (44px, `--spacing-picker-item-phone`), one line: icon, name (takes the width, truncates), kind, chevron. "N filled" and the list's name move into the sheet. No sideways scroll at 360.
- The drag handle stays (touch drag is #84; until then reorder works by keyboard or desktop). If that is not enough, the sheet can carry "Move up / Move down" for phones only; D28 rejected up/down as the main way, not as a phone fallback. Ask only if it bites.

### 3.3 Fields & lists index on phones (PageNav below `rail-beside`)

```
+------------------------------------+
| Fields & lists                     |
|------------------------------------|
| RECORD TYPES                       |
| [icon] Organizations     6 fields >|
| [icon] Contacts          7 fields >|
| LISTS AND COLORS                   |
| [icon] Lists             6 lists  >|
| [icon] Colors                     >|
+------------------------------------+
```

- Below the `rail-beside` container width, `/fields` is this list instead of a sideways bar; each section page gets the back arrow and breadcrumb (D53). It scales to any number of types and never cuts an item.
- The same change fits Settings (D56), which has the same sideways bar. Doing both at once keeps one pattern.

### 3.4 Field sheet, custom field

Desktop dialog and phone drawer have the same content; rows look like `SettingsRows` (name left, control right).

```
+--------------------------------------------+
| Location                                 x |
|--------------------------------------------|
| Name        [Location                    ] |
| Kind        List                 Change >  |
| Options     Locations                   v  |
|             Berlin  Remote  Online  +5     |
|             Edit options >                 |
| Several     [ ]  Pick more than one        |
| Column      [x]  Show in the Organizations |
|                  list                      |
|--------------------------------------------|
| Filled on 16 of 16 organizations           |
| [trash] Delete field                       |
+--------------------------------------------+
```

- Every control saves on its own (D59): Name on Enter or blur, switches and pickers at once. Errors show at the control (`InlineField`). Each save is one journal change, Ctrl+Z undoes.
- Kind row is a button, not a select: it pushes the Change kind view (3.6). Changing kind is rare and can lose data; it deserves its own step.
- Kind settings by kind, all in this sheet:
  - List: Options (a list picker: every list, searchable from 7, a last row "New list" that creates a list named after the field and pushes its editor), a preview of the first options as `OverflowList` badges, "Edit options" pushing `OptionListDialogView` (D38), Several switch. Changing Options to another list on a field with values goes through the same loss check as a kind change (values match by option name).
  - Number: Min and Max side by side, same size text as their labels.
  - Date: Include time switch.
  - Relation: Links to (record type picker) and Several. Set at create; changing target later is a kind change.
  - Text, Long text, URL, Email, Phone, Checkbox: no settings.
- Column: until #15 ships this is the per-field Table flag. When saved views land, column choice moves to the list's toolbar (as #15 says) and this row goes away. Built-ins get column choice there too.
- Delete: a red text button at the bottom. With values, `ConfirmDialog`: "Delete Location? Its value on 16 organizations is deleted too." Then a toast with Undo (D57, a delete).
- A field deleted elsewhere: the sheet shows "This field was deleted" with Close.

### 3.5 Field sheet, built-in field

```
+--------------------------------------------+
| Kind                                     x |
|--------------------------------------------|
| [lock] Built in. The app relies on it, so  |
|        it can't be renamed, changed or     |
|        deleted.                            |
| Kind        List                           |
| Options     Organization kinds             |
|             Employer  Academy  Course  +2  |
|             Edit options >                 |
+--------------------------------------------+
```

- Read-only except what really is editable: the options of its list. That is how a built-in field leads to its list, and the answer to "how do I add an Organization kind?" from the place the user is looking.
- One line of help, once (D44), only in this sheet.

### 3.6 Change kind (a view pushed in the sheet)

```
+--------------------------------------------+
| <  Change kind of Salary                   |
|--------------------------------------------|
| Kind        [Number                    v ] |
| Min / Max   [      ]   [      ]            |
|                                            |
| 12 values become numbers.                  |
| 3 values can't and will be cleared:        |
|   Acme            about 100k               |
|   Globex          ask later                |
|   Initech         80-90k                   |
|                                            |
|              [Cancel]  [Change and clear 3]|
+--------------------------------------------+
```

1. User taps Kind > Change. The view lists the 10 kinds (icon and label; relation disabled when the field has values, since a value cannot become a link to a record).
2. Picking a kind shows its settings right there (a list needs its list, a relation its target), so the change is never half done.
3. Under them, a live preview from the server: how many values carry over, how many are cleared, and up to 5 examples with the record name, "+N more" after. `convert.ts` already computes `lost` per value; the api needs a dry-run endpoint and the real change (slice S8).
4. Button reads what will happen: "Change kind" when nothing is lost, "Change and clear 3" when something is. No second confirm dialog: the preview is the warning.
5. After: toast "Salary is now Number". With lost values the toast has Undo, like a delete (amends D57). Ctrl+Z works either way.
6. Text to List: values that match an option name (ignoring case and spaces) carry over; others are either added as new options or cleared. HubSpot creates an option per distinct text value. Question 4 asks which default.

### 3.7 New field

```
+--------------------------------------------+
| New Organizations field                  x |
|--------------------------------------------|
| Name        [Size                        ] |
| Kind        [Text] [Long text] [Number]    |
|             [Date] [Checkbox] [URL]        |
|             [Email] [Phone] [List]         |
|             [Relation]                     |
| (settings of the picked kind)              |
| Column      [ ]  Show in the list          |
|                                            |
|                          [Cancel] [Create] |
+--------------------------------------------+
```

- Name first (autofocus), kind second, defaulting to Text, as Attio does; kinds as a grid of icon tiles that wraps to the sheet width (3 per row on phones). A create flow keeps its form and Create button (D59).
- List kind: Options picker defaults to "New list: Size" (a new list named after the field, empty, opened for options after Create). The user can pick an existing list instead. This is the Notion speed with shared lists behind it.
- After Create the sheet stays open on the new field (now the edit sheet), ready for options or settings.
- Replaces the inline "New field name" input, which only made Text fields and led straight into problem 1.

### 3.8 Lists index

Desktop:

```
Lists                                               [+ New list]
The choices offered in menus.
[ Search lists                              ]
+----------------------------------------------------------------+
| Contact kinds     [lock]  8 options   Contacts: Kind         > |
| Contact methods   [lock]  6 options   Contacts: Contact meth.> |
| Locations                 12 options  Organizations: Location +1 >|
| Organization kinds[lock]  5 options   Organizations: Kind    > |
| Roles             [lock]  7 options   Contact links: Role    > |
| Work mode                 3 options   Not used               > |
+----------------------------------------------------------------+
```

Phone: one line per list, name and option count, chevron; "Used by" moves to the list page.

- Sorted A to Z; search filters by list name and by option name ("Berlin" finds Locations, with the match shown). When nothing matches: "No list matches 'xyz'" and "Create list 'xyz'".
- Lock marks lists a built-in field uses: their name and existence are fixed, their options are not.
- "Not used" in muted text marks lists no field uses, so cleanup is easy.

### 3.9 List page `/fields/lists/<slug>`

```
< Lists
+----------------------------------------------------------------+
| Locations   Cities, countries, or remote.     Color [ ]   [...] |
| Used by Organizations: Location, Contacts: Location             |
|----------------------------------------------------------------|
| [ Search options ]                 (from 15 options)           |
| :: Berlin, Germany                               3 used    [x] |
| :: Remote                                        9 used    [x] |
| :: Online                                        0 used    [x] |
|    Add option                                                  |
+----------------------------------------------------------------+
```

- The existing `OptionListEditor` card and `OptionListRows`, plus: a per-option usage count (the api already counts usages for delete), "Used by" links that open each field's sheet, an options search from 15 options.
- More menu (`Actions`, `inMenu`): Rename and Delete, user lists only. Delete is refused while a field uses the list, naming the fields ("Change Location first"); an unused list deletes at once with an Undo toast.
- Deleting an option in use keeps today's replacement flow (D13).

### 3.10 Record page

- Fields stay mixed in Details, built-ins first, no visual split (D60, D67). The user does not care which is which while filling them in.
- The record's more menu gets "Edit Organization fields", which opens `/fields/organizations`. Cheap, and it answers "where do I change this?" from where the question comes up.
- Optional, question 7: an "Add field" row at the end of Details that opens the New field sheet.

### 3.11 States

| State | Where | Behavior |
| --- | --- | --- |
| Loading | type page | Built-in rows render at once (from the registry); custom rows as `Skeleton` rows |
| Load failed | type page, lists | `EmptyState` error with Retry, loaded rows kept on a failed refetch (as DataTable) |
| Empty | type page | Built-ins, then a muted "No fields of your own yet" row and Add field |
| Empty | lists search | "No list matches", Create list row |
| Save failed | sheet | at the control, value kept for retry |
| Reorder failed | type page | rows snap back, toast with the error |
| Gone | sheet | "This field was deleted", Close |
| Undo | all | each change one journal entry; Undo button on field delete, list delete, kind change that clears values, option delete in use |

### 3.12 Scale

- Many types: the rail and the phone index grow by one row per type; no sub-tabs anywhere.
- Many fields per type: one-line rows; add a field search on the type page once a type passes about 15 fields (not now).
- Many lists: index with search and counts; a list page loads only its own options.
- Many options: options search from 15; pickers already search from 7 (D29).
- Export (#26): definitions and lists export with their labels; nothing here changes that.

### 3.13 New reusable pieces (rows for wiki/ui.md when built)

| Piece | Use for |
| --- | --- |
| FieldRows | a record type's fields as one-line rows, built-in locked and custom sortable; built on `SortableRows` |
| FieldSheet | one field's sheet (custom editable, built-in read-only), with the New field and Change kind views; on `ResponsiveDialog` |
| KindPicker | the 10 field kinds as icon tiles (create) or a menu (change); one icon per kind, reused by FieldRows |
| ListPicker | picks an Option list, searchable, with a "New list" row; on `PickerSurface` like `RelationPicker` |
| ListIndex | searchable rows of lists with counts and "used by" |
| PageNav index mode | below `rail-beside`, the nav as a list page; shared with Settings |

Retired: `CountTabs` and the generated `ui/tabs.tsx` (if nothing else uses them), the Custom fields grid, `BuiltInFields`.

## 4. Built-in or custom: the rule, field by field

### Rule

A field is built-in when at least one holds:

1. **Logic reads or writes it**, now or in a roadmap ticket: waiting and Quiet, stats, Calendar date roles, pipeline, a picker's rule, job-URL fill (#86), links.
2. **It needs something custom fields cannot be**: the record's name, rich text, labeled values, salary's amount plus period, links with a role, files.
3. **A decision already fixed it** and nothing above argues against it.

Otherwise it is custom. "Most users want it" alone makes it a **starter** custom field: seeded, but the user can rename, change or delete it. Custom fields already work everywhere built-ins do (search, filter, sort, group, columns, export: D14), so being custom costs the user nothing; being built-in costs them the freedom to remove or reshape it. A trap with starters: code must never depend on them, even by their fixed ids, because the user can delete them.

### Applied

| Type | Field | Verdict | Why |
| --- | --- | --- | --- |
| Organizations | Name | built-in | 2 (name) |
| | Kind | built-in | 1 (`can_employ` decides who can employ in #17) |
| | Notes | built-in | 2 (rich text, mentions) |
| | Website | starter custom | no ticket reads it |
| | LinkedIn page | starter custom | no ticket reads it |
| | Location | starter custom | no ticket reads it; #17 gives Applications their own Location |
| Contacts | Name, Notes | built-in | 2 |
| | Kind | built-in | the glossary defines a Contact by its kinds (3); filters work either way |
| | Email, Phone | built-in | 3 (D65); likely read by #74 message templates and quick contact actions |
| | Contact methods | built-in | 2 (labeled values) |
| | Organizations with Role | built-in | 2 (links with role) |
| | Location | starter custom | no ticket reads it |
| Applications (#17, #18, #19, #44, #67) | Role title, Organization, Stage, Source channel and referrer, Follow-up, People, CV version, Salary, Notes | built-in | 1 or 2 (pipeline, waiting, stats by Source and CV, salary kind, `can_employ` rule) |
| | Posting link, Location, Work mode | built-in | 1: #86 fills them from the job URL; #17 seeds Work mode. If #86 is dropped they would be starters |
| Interactions (#21) | Kind, Direction, Occurred at, Medium, links, Notes | built-in | 1 (waiting, Quiet, last contact, response stats) |
| Interview steps (#46) | Type, Date, Outcome, Notes, total count | built-in | 1 (Calendar, Dashboard, #81) |
| Documents (#40) | Kind, file, versions | built-in | 1 (CV links, kind guess on upload) |
| Projects (#50) | Description, Links, Talking points | decide in #49 | by the rule: Notes built-in, the rest starters unless #51 reads them |
| Tasks, Blocks (#33, #29, #35) | title, date or time, done, Target, links | built-in | 1 (Calendar, Targets) |
| any taggable type (#52) | Tags | built-in | 1 (tag filter #53) |

### Location, Website, LinkedIn page

Recommendation: **keep all three as starter custom fields.** No ticket reads them; the job location the user cares about for filters and stats is the Application's own Location (#17, built-in, same Locations list). As custom fields they already search, filter, sort and show as columns. Revisit Website only if a ticket appears that reads it (a logo from the domain, or matching an Organization by domain when #86 fills an Application).

Cost of moving them back: one slice, about what 0028 cost. A new migration that adds the columns back (and the Locations foreign keys), copies values out of `custom` by the fixed ids, rewrites `change_rows` the same way 0028 did so undo history still applies, and deletes the 4 definitions; the fields return to `organizations.ts` and `contacts.ts`; the starter-fields test and record-page tests change. 0027 and 0028 are uncommitted, but the user's database already ran them (16 organizations hold values), so editing 0028 is not enough: it has to be a forward migration. Cheaper now than after more history piles up.

## 5. Decisions and code

### Decisions

| Decision | Verdict |
| --- | --- |
| D13 Option lists, one table each | Stays for code lists. Amended: user-made lists live in one generic table with a list id. The reason D13 rejected that (a foreign key cannot prove a Stage is a Stage) does not apply: custom field values are ids in JSONB, with no foreign key either way |
| D14 custom fields | Stays |
| D15 undo | Stays |
| D28 lists declared in `packages/shared` | Stays for built-in lists; user lists are data, not declarations |
| D29 lists on Fields & lists as cards | Changes: an index plus a page per list; still editable from every picker |
| D38 ResponsiveDialog view stack | Stays; the field sheet uses it (Change kind, Edit options pushed) |
| D44 help once | Stays |
| D48 name Fields & lists | Stays; routes change to `/fields/<type>`, `/fields/lists`, `/fields/colors` |
| D56 config page rail | Stays from `rail-beside`; amended below it: an index page, not a sideways bar (needs the user's OK; Settings too) |
| D57 Undo only on deletes | Amended: also on a kind change that clears values |
| D59 in place saves | Stays; the sheet saves each control, New field keeps Create |
| D60 record page | Stays; adds "Edit fields" to the more menu |
| D62 Color switch | Stays, on the list page header |
| D63 tabs Lists, Colors, Built-in | Superseded by record-type pages plus Lists and Colors |
| D67 custom fields | Partly superseded: sub-tabs go; kind settings move from the row's second line to the sheet; the Table switch moves to views at #15. Stays: a list field picks an Option list plus Several, custom after built-ins, built-ins locked, "URL" label, starter fields, Details only |

### Code

| Code | Verdict |
| --- | --- |
| api `custom-fields` routes and store, `filled` counts, reorder | reuse |
| shared `custom-fields.ts` parse, `resolveEntityType`, `convert.ts` | reuse; `convert.ts` powers the preview |
| web `custom-fields/api.ts` hooks | reuse; add preview and kind change |
| `CustomFieldsTab.tsx` | rework into FieldRows and FieldSheet; `BoundField`, `SwitchSetting` logic moves to the sheet; the grid, header row and `AddField` go |
| `BuiltInFields.tsx` | throw away (merged into FieldRows) |
| `FieldsPage.tsx`, `nav.tsx`, `sections.ts` | rework: tabs from `entityTypes` plus Lists and Colors |
| `CountTabs.tsx`, `ui/tabs.tsx` | throw away (ask before deleting) |
| `OptionListEditor`, `OptionListRows`, `useOptionListDraft`, `OptionListDialogView`, `PalettePicker`, `DeleteOptionDialog` | reuse; add usage counts and options search |
| `SortableRows`, `InlineField`, `ConfirmDialog`, `ResponsiveDialog`, `PickerSurface`, `OverflowList`, `TitledCard`, `EmptyState` | reuse |
| `PageNav` | rework for the phone index mode |
| option-lists api | add per-option counts and "used by" in the list read; later user lists |

## 6. Questions for the user

1. **One page per record type?** Today, to see everything an Organization has, you open Custom fields (Website, LinkedIn page, Location) and then Built-in (Name, Kind, Notes). Proposed: tap "Organizations" and see all six in one list, the app's own ones with a lock. Recommendation: yes.
2. **Your own lists?** Say you want "Work mode: Remote, Hybrid, On-site" on Contacts. Today you can't: a list field can only use one of the 5 lists the app ships with. Proposed: make new lists on the Lists page, or straight from a new field ("New list: Work mode"), and share them between fields. Recommendation: yes. It is the largest piece of work here (new tables and api).
3. **Location, Website, LinkedIn page: yours or the app's?** As yours you can rename, delete or reshape them; as the app's they are locked like Name. Nothing in the app needs them, and Applications get their own Location. Recommendation: keep them yours. Moving back is about one ticket slice.
4. **Text to list.** If a text field "Industry" holds "Fintech", "fintech" and "Health" and you turn it into a list on a new list, should the app add "Fintech" and "Health" as options (case ignored) or clear values not already in the list? Recommendation: add them, and say how many in the Change kind view.
5. **Phone menu of this page.** Today the tabs are a sideways strip that cuts "Built-in" off on your phone. Proposed: on phones, opening Fields & lists shows a short list (Organizations, Contacts, Lists, Colors), each opening its page with a back arrow. Same for Settings? Recommendation: yes, both.
6. **"Show in list" switch.** Saved views (#15) will let you pick columns on the list itself, for every field. Keep the switch on each field until then, then remove it? Recommendation: yes.
7. **Add a field from a record.** On an Organization, an "Add field" link at the end of Details that opens the same New field sheet. Recommendation: yes, after the sheet exists; skip if you want the record page lean.
8. **Deleting a list a field uses.** Block it and name the fields ("Change Location first"), or delete the list and clear those fields? Recommendation: block.

## 7. Build order

Each slice is one component or screen. "Heavy" means planning and review need deep reasoning (opus or high effort); the rest are routine.

1. **Kind change on the api** (preview dry run plus the change in one journaled write, list-to-list matching by name). Heavy.
2. **Record type pages**: routes from `entityTypes`, FieldRows read-only (built-in and custom), drop Custom fields and Built-in tabs. Routine.
3. **FieldSheet, custom**: name, settings per kind, column, delete, gone state. Routine.
4. **FieldSheet, built-in** with Edit options pushed. Routine.
5. **New field** sheet with KindPicker (name, kind, settings, Create). Routine.
6. **Change kind view** on the sheet, preview, loss list, Undo toast. Heavy.
7. **PageNav index mode** on phones, Fields & lists and Settings (after question 5). Routine, check every config page.
8. **Lists index**: search over names and options, counts, used by, Not used (api adds counts and used by). Routine.
9. **List page**: per-option usage, options search, Used by links. Routine.
10. **User-made lists, data**: definitions plus generic options table, journal, usage in JSONB, color setting per list (D62 is per declared list today, so this needs a new home). Heavy.
11. **User-made lists, UI**: New list, rename, delete rules, ListPicker with "New list" in the field sheet and New field. Routine after 10.
12. **Relation kind** settings (target, Several) in the sheet (planned S10). Heavy on the api side, routine in UI.
13. **Record page "Edit fields"** menu entry; optional Add field row (question 7). Routine.
14. **Location, Website, LinkedIn page back to built-in**, only if the user says so (question 3). Heavy (migration plus journal rewrite).

Slices 2 to 5 fix everything the user saw on the phone and give kind choice at create; 1 and 6 give kind change; 10 and 11 answer "how do we manage lists".
