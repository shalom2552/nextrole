# Fields & lists UX sweep (#66 screens)

> [!WARNING]
> Input to decisions D69 and the Formats in `wiki/ui.md`; where they differ, those win. The copy table's rewrites are proposals, not approved copy, and section 5's prevention steps are folded into `wiki/ui.md`. Decision numbers below that are no longer in `wiki/decisions.md` moved to `wiki/ui.md`.

Date: 2026-11-15. Branch `feat/phase1`, working tree. Read-only sweep: code, live app (desktop 1440 and Pixel 7, seed data), the design reference and the CRM conventions from `fields-and-lists-ux.md`. Rules checked against: decisions D67, D68, D69; `wiki/ui.md`.

The yardstick, from the user: native, easy, modern, professional, short. In D69 terms: press the value to edit it, call a field's kind its Type, and use generic CRM labels.

## 1. Interaction drifts (most noticed first)

| # | Screen | Now | Should | Why |
| --- | --- | --- | --- | --- |
| 1 | Field sheet, Type | "Kind" row shows muted "Number" and an outline "Change kind" button that pushes a view with a 3-column grid of type buttons and a second "Change kind" button (`FieldSheet.tsx:86-95`, `ConvertView.tsx`) | The Type value itself is the control: "Number ⌄". Pressing it opens the type menu (as OptionPicker does). A pick that loses nothing saves at once with an Undo toast. A pick that would clear values pushes the preview view, which has the confirm button | D69. The design's `custom-fields--type-menu-open` shows a type menu under the value. Airtable, Notion and Attio change the type from the type control. The list, Min and Max settings in this same sheet already work this way (save, or push the preview only when values would be lost) |
| 2 | Field sheet footer | "Filled on 7 of organizations": the total is missing (`FieldSheet.tsx:57`), and `FieldSheet.test.tsx:70` asserts the broken text | "7 of 16 filled", or just "7 filled" as on the row | Visible on every custom field. The listing has no total, so the count alone is the cheap fix |
| 3 | Field sheet layout | Three row styles in one sheet. Name and Kind put the label left in a 96px column with the value right. The list settings put a small muted "List" label, the select and the "Several" switch on one line that wraps (`FieldSettings.tsx:73,98`). Min and Max sit side by side with small labels. "Show in…" puts the switch before its label | One row per setting: label left, control right, one height, like `SettingsRows`. So Type, List, Allow multiple, Min, Max, Include time and Show in table are each their own row | App pattern (SettingsRows, Settings > Appearance). The "rows never wrap" rule. HubSpot and Attio field panels use one control per row |
| 4 | Field sheet, list field | A custom list field has no path to its options. You have to leave for Lists and find the list. A built-in list field has an "Edit options" link that navigates away to `/fields/lists/<slug>` and closes the sheet (`FieldSheet.tsx:173-179`) | Press the list's value or its option preview, and the list editor (`OptionListDialogView`) opens inside the sheet, as the picker's "Edit list" already does | D69 (press the value, no "Edit options" button). OptionPicker pushes the editor in its dialog (D38). Notion, Airtable and Attio edit options inside the field's settings |
| 5 | Field sheet on open | The Name box gets focus as soon as the sheet opens. It shows a bordered, ringed input in the screenshot. On phones this likely raises the keyboard on every field opened (not checked on a device) | Open with nothing focused, or focus on the sheet itself. Name reads as plain text until pressed (InlineField look) | App pattern: record pages never autofocus a value. Opening a field is mostly for looking |
| 6 | Record page | The more menu holds only "Delete". There is no way from a record to its fields (`EntityDetailPage.tsx:77`) | Add an "Edit fields" menu item, opening `/fields/<type>` | D68 (an agent's call, not built). The design has a **Fields** button on custom fields. Attio has "Manage attributes" in every view |
| 7 | Industry, Size | Seed Industry is a custom Text field (sheet: Type "Text"). There is no Size | Built-in list fields, Size and Industry | D69 scope. The user will see "Industry: Text" in the field rows |
| 8 | List page, "Used by" | Links such as "Organizations · Location" go to the whole type page (`usage.ts:17-22`) | Open that field's sheet on the type page, for example `/fields/organizations?field=…` | Study 3.9. Clicking a link to a field should land on the field |
| 9 | Field rows | The column icon (`Columns3Icon`) has no tooltip, and its accessible name is "Shown in the list" (`FieldRows.tsx:142`) | A tooltip "Shown in table", or drop the icon until saved views (#15) arrive | An unlabeled glyph. Every other icon in this app explains itself with a tooltip |
| 10 | Lists index | No "New list". An empty search shows only "No list matches" | A "New list" action, and a "Create list "xyz"" row when nothing matches | D68: users make lists inside #66. Study 3.8. The picker's "Search or create" pattern |
| 11 | New field sheet, Type | A 3×3 grid of outline text buttons. The picked one is barely marked (`KindFields.tsx:24-38`) | The same type menu as #1, or a list with icons and a check on the picked type | Attio, Twenty and HubSpot pick a type from a list with icons. The design uses one type menu. One control for create and edit |
| 12 | Change-type view | The current type shows as a disabled button with no "current" mark | Once #1 is built, the menu marks the current type with a check | OptionPicker puts the check on the right |
| 13 | New field errors | Every create failure, network ones too, shows under Name (`NewFieldSheet.tsx:48`) | Only name errors go under Name. Others go to a form-level alert or a toast | A misleading spot for the error |
| 14 | Built-in field sheet | A lock note, then a read-only "Name" row that repeats the title, then Kind. For the field named Kind it reads "Kind / Kind / List: Organization kinds" | Lock note, then Type and List rows only. The title already says the name | Short. D69 removes the clash |
| 15 | Delete confirm | `Delete Employees?` has no quotes, while record and option deletes say `Delete "X"?` (`FieldSheet.tsx:142`) | `Delete "Employees"?` | The app's own pattern |
| 16 | Settings, phone | The index page lists one section, "Appearance", so getting to it costs an extra tap | See question 4 | |

## 2. Copy table

Paths are under `apps/web/src/` unless they start with `apps/api` or `packages`.

| Current | Proposed | file:line |
| --- | --- | --- |
| Kind (sheet row) | Type | custom-fields/FieldSheet.tsx:86 |
| Kind (built-in sheet row) | Type | custom-fields/FieldSheet.tsx:170 |
| Kind (picker label, new and change) | Type | custom-fields/KindFields.tsx:22 |
| Change kind (button) | remove; press the value (D69) | custom-fields/FieldSheet.tsx:93 |
| Change kind of {name} (view title) | Change type | custom-fields/FieldSheet.tsx:91 |
| Change kind / Change and clear N (confirm) | Change type / Change and clear N | custom-fields/ConvertView.tsx:54 |
| Change {name} (title, settings loss view) | Change {name} (keep) | custom-fields/FieldSheet.tsx:41 |
| Save / Save and clear N | keep | custom-fields/ConvertView.tsx:54 |
| Every value can be kept. | No values will be lost. | custom-fields/ConvertView.tsx:112 |
| This value can't be kept and will be cleared: / These N values… | 1 value will be cleared: / N values will be cleared: | custom-fields/ConvertView.tsx:114-115 |
| Checking values... | Checking… | custom-fields/ConvertView.tsx:103 |
| Pick a kind. (api) | Pick a type. | packages/shared/src/fields/custom-fields.ts:212,237 |
| Show in the {organizations} list | Show in table | custom-fields/FieldSheet.tsx:102 |
| Shown in the list (icon aria) | Shown in table | custom-fields/FieldRows.tsx:142 |
| Table must be on or off. (api) | Show in table must be on or off. | packages/shared/src/fields/custom-fields.ts:210,234 |
| Filled on N of {organizations} | N filled | custom-fields/FieldSheet.tsx:57 |
| N filled (row) | keep | custom-fields/FieldRows.tsx:141 |
| Delete field | keep | custom-fields/FieldSheet.tsx:61 |
| Delete {name}? | Delete "{name}"? | custom-fields/FieldSheet.tsx:142 |
| Its value on N {organizations} is deleted too. | Its values on N {organizations} will be deleted too. | custom-fields/FieldSheet.tsx:143 |
| This field was deleted. | keep | FieldSheet.tsx:136, ConvertView.tsx:46 |
| Built in. The app relies on it, so it can't be renamed, changed or deleted. | Built-in field. It can't be changed or deleted. | custom-fields/FieldSheet.tsx:165 |
| Built in (lock aria) / Built in: the app relies on it (tooltip) | Built-in / Built-in field | custom-fields/FieldRows.tsx:123,127 |
| Built in list (aria) | Built-in list | option-lists/ListPage.tsx:28 |
| Edit options (link) | remove; press the list value (D69) | custom-fields/FieldSheet.tsx:176 |
| List (setting label) | List | custom-fields/FieldSettings.tsx:77 |
| Option list (new-field label) | List | custom-fields/KindFields.tsx:55 |
| Pick a list (placeholder) | Choose a list | custom-fields/KindFields.tsx:59 |
| Pick an option list. (web and api) | Pick a list. | NewFieldSheet.tsx:40; packages/shared/src/fields/custom-fields.ts:134 |
| Several | Allow multiple (D67 called it Several; check with the user) | custom-fields/FieldSettings.tsx:93 |
| Several must be on or off. (api) | follows the label | packages/shared/src/fields/custom-fields.ts:135,149 |
| Min / Max | keep | custom-fields/FieldSettings.tsx:19 |
| Min must be at most max. / Max must be at least min. | Min can't be above Max. / Max can't be below Min. | custom-fields/FieldSettings.tsx:24; shared custom-fields.ts:122 |
| Include time | keep (Notion, Airtable) | custom-fields/FieldSettings.tsx:106 |
| Name | keep | FieldSheet.tsx:71, NewFieldSheet.tsx:76 |
| New {organization} field | New field | custom-fields/NewFieldSheet.tsx:19 |
| Give the field a name. / Every field needs a name. (api) | Name is required. (one text, both places) | NewFieldSheet.tsx:39; shared custom-fields.ts:166 |
| Could not create it. / Could not save. | Couldn't create field. / Couldn't save. (the app also says "Couldn't load") | NewFieldSheet.tsx:48; FieldRows.tsx:17; FieldSheet.tsx:16; ConvertView.tsx:16 |
| Creating... / Create | Creating… / Create field | custom-fields/NewFieldSheet.tsx:60 |
| Add field | keep | custom-fields/FieldRows.tsx:98 |
| Text, Long text, Number, Date, Checkbox, URL, Email, Phone, List, Relation | keep, or Select if question 1 goes that way | custom-fields/kind-labels.ts:5-14 |
| List: {list} / Relation: {types} (row type text) | keep, or Select: {list} | custom-fields/kind-labels.ts:20-21,29 |
| List of values (Contact methods type) | Labeled values | custom-fields/kind-labels.ts:31 |
| Rich text (Notes type) | keep | custom-fields/kind-labels.ts:33 |
| The fields every {organization} has. | Fields on every {organization}. | option-lists/FieldsPage.tsx:24 |
| Fields & lists sections (nav aria) | keep | option-lists/FieldsPage.tsx:51 |
| The choices offered in menus. Renaming a value updates every record that uses it; removing one moves those records to another value. | Choices for list fields. A rename shows on every record. | option-lists/ListsIndex.tsx:39 |
| Search lists | Search lists and options | option-lists/ListsIndex.tsx:45-46 |
| No list matches "q" | No lists match "q" (straight quotes; RelationPicker uses curly) | option-lists/ListsIndex.tsx:52 |
| N options / Has "x" / Not used | keep | option-lists/ListsIndex.tsx:16,62,64 |
| {Organizations} · {Location} (used-by text) | Location (Organizations) | option-lists/usage.ts:17,19,22 |
| Contact links · Role | Organization role (Contacts), see section 3 | packages/shared/src/option-lists/registry.ts:72 |
| Used by / Not used | keep | option-lists/ListPage.tsx:29,31 |
| List not found / No list has this address. | List not found / Back to lists (link) | option-lists/ListPage.tsx:47-48 |
| Colors (section) + "Every colored list picks from these. Change one here and it changes everywhere it is used." | keep one description: "Colors that lists pick from." | option-lists/FieldsPage.tsx:63 |
| Palette (card title) + "The colors every list picks from." | drop the card hint (it repeats the section description) | packages/shared/src/option-lists/registry.ts:5-6 |
| Color (list switch) | keep | option-lists/OptionListEditor.tsx:17 |
| Add option (placeholder) | keep | option-lists/OptionListRows.tsx:291 |
| Toast: Added field "X" / Edited field "X" / Deleted field "X" | keep | apps/api/src/custom-fields/routes.ts:82,96,135 |
| Toast: Reordered Organizations fields | Reordered organization fields | apps/api/src/custom-fields/routes.ts:124 |
| Error: This field was deleted since the page was loaded. Reload and try again. | This field was deleted. Reload the page. | apps/api/src/custom-fields/routes.ts:20 |
| Error: The fields changed since the page was loaded. Reload and try again. | Fields changed elsewhere. Reload the page. | apps/api/src/custom-fields/routes.ts:33 |
| Error: That name is taken. | A field with this name exists. | apps/api/src/custom-fields/routes.ts:35 |
| Retry | keep | custom-fields/FieldRows.tsx:82 |

## 3. Naming clashes beyond Kind

1. "List" means five things: the type (`List`), the setting (`List: Locations`), the Lists section, "Option list" (the new-field label and glossary), and "list" for the record table ("Show in the organizations list"). The picker also says "Edit list" while the sheet says "Edit options". Conventional CRMs call this type Select or Multi-select (Notion, Airtable, Attio, Twenty), or Dropdown select (HubSpot). See question 1.
2. "Colors" (section and nav) and "Palette" (the card title, and the glossary term) name one thing. Pick one in the UI.
3. "Contact links · Role" leaks the code's link-table name. Users know it as the Role on a contact's organization (LinkedRecordsCard).
4. "Built in" and "Built-in" are both used. As an adjective it is "Built-in".
5. "Several" is the schema word (`several`) shown as a label. No CRM uses it.
6. "Organizations" appears in the sidebar (records) and in the Fields & lists nav (fields), with the same icon. That is fine on the page, but on the phone index it reads like a second way to the records. Group the index under "Record types" (study 3.3).
7. "List of values" (the Contact methods type) is the code's `labeledValues`.
8. "value" and "option" both name an item of a list (the Lists description against "N options" and "Add option").

## 4. Open questions for the user

1. **Select or List as the type name.** I recommend Select. Example rows: "Industry · Select: Industries" and "Other offices · Select: Locations". The sheet would read "Type: Select", "List: Locations", "Allow multiple". The other option keeps List: "Type: List", "List: Locations". The word List then shows twice, and the Lists page adds a third.
2. **Several → "Allow multiple"?** (You named it Several in D67.) I recommend "Allow multiple", which is close to Attio's and Airtable's wording. Another option is splitting the type into Select and Multi-select, as Notion and Twenty do. That hides the switch but makes a type change for what is really a setting.
3. **What pressing a list field's list value does.** (a) It opens the options editor in the sheet, and switching to another list moves to a small "Use another list" row. (b) It opens a picker to switch lists, with an "Edit list" row at the bottom, like OptionPicker. I recommend (b): one familiar picker, and editing the options is one row away.
4. **Settings index on phones with one section.** I recommend skipping the index while there is only one section (go straight to Appearance) and bringing it back at two. The other option keeps it for consistency with Fields & lists.
5. **Type control in New field.** I recommend the same type menu as in the sheet (one control). The other option keeps a grid with icons, which shows every type at once for a first-time pick.

## 5. Root causes and prevention

1. **The study prescribed buttons.** `fields-and-lists-ux.md` 3.4 says "Kind row is a button, not a select: it pushes the Change kind view" and shows "Change >", "Edit options >" and "Show in the Organizations list". 3.6 names the view "Change kind of Salary". The build followed it word for word. D69 overrode it, but the study still reads as current.
   Prevent: put a banner at the top of the study saying D69 supersedes 3.4 to 3.7 for buttons and wording. Rule for future studies: wireframe labels are placeholders, not copy.
2. **No copy rules in `wiki/ui.md`.** The page covers tokens, pieces and "text stays lean", but not tone, generic and CRM labels, hyphenation, quote marks, contractions ("Could not" against "Couldn't"), or "…" against "...". So each file made up its own.
   Prevent: a short "Copy" block in `wiki/ui.md`. Labels are generic and match what Notion, Airtable and Attio call the thing. No record type spliced into a label. "Built-in". `Couldn't …`. Curly quotes around user text. "…". The D69 example.
3. **Code names leak into the UI.** `CustomFieldKind`, `kind-labels.ts`, `KindPicker`, `several`, `labeledValues` and the "Contact links" label in `listUsersOutsideFields` all became visible text. The glossary lists domain terms ("Option list") without saying which word the UI shows.
   Prevent: the glossary gets a "UI label" note where it differs from the term. Every field-settings label comes from one module (as `kind-labels.ts` does for types). A cheap `check` grep fails on JSX text `>Kind<` or `"Change kind"` under `custom-fields/`.
4. **Tests pin copy, bugs included.** `FieldSheet.test.tsx:70` asserts "Filled on 4 of organizations", so the missing total passed review.
   Prevent: tests find controls by role and stable name, and avoid asserting whole sentences. Review reads the sheet in a browser, not only in jsdom.
5. **Template labels.** `Show in the ${plural} list`, `Filled on ${n} of ${plural}` and `New ${singular} field` grow long and break when a value is missing.
   Prevent: the copy rule from point 2 (fixed generic labels; the context is already in the page or sheet title).
6. **One-off rows instead of the catalog piece.** `SheetRow`, `SwitchSetting` and `SettingLabel` re-implement setting rows in three styles, because `SettingsRows` is tied to the settings registry. That breaks "compose catalog pieces" and "rows never wrap".
   Prevent: lift the SettingsRows row (label left, control right) into a generic `SettingRow` in `components/`, list it in `wiki/ui.md`, and have the field sheet use only it.
7. **Error text written twice.** The client and `packages/shared` word the same errors differently ("Give the field a name." against "Every field needs a name."; "Pick an option list.").
   Prevent: the client shows the shared or api error text, and checks only what the server cannot.
8. **Agent calls dropped.** D68's "Edit fields" menu item, New list, and the used-by links to fields sit in the decision or the study but not in a #66 checklist.
   Prevent: copy each accepted study item into the issue's acceptance list when the decision is recorded.
