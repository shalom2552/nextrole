# Lists page: layout options

> [!WARNING]
> The user chose option C (decisions D70: Used by as quiet pills, no options preview on rows). Where they differ, the decisions win. Decision numbers below that are no longer in `wiki/decisions.md` moved to `wiki/ui.md`.

Date: 2026-11-15. Branch feat/phase1, working tree. Read-only study. Measured with Playwright against the live app at 1280x800 and 390x844 (`.browser/lists-options/look.mjs`, screenshots beside it). Wireframe labels are placeholders, not copy (`wiki/ui.md` Formats).

## 1. What feels wrong today

Data today: 7 lists, 48 options (4 to 12 each). Every list is used by a built-in field, so every list shows a lock.

1. The list page is a card on an empty page. The page itself has no heading of its own; the card holds the title, hint and options, so the frame is doubled. "Industries" shows three times on desktop: breadcrumb, card title, and the rail still marks "Lists".
2. "Used by" floats above the card as a loose line of links, cut off from what it describes. On phone, Roles' two users wrap to 3 lines (116px); options start at y=280 of 844. Industries starts options at y=208.
3. The links go to the whole record type page, not to the field (sweep item 8).
4. The lock reads "can't edit", yet the options are editable; only the list's name and existence are fixed. With every list locked, the icon carries no information.
5. A whole page hop to see 4 to 12 options. The phone index hides "Used by", so on phone you open each list to learn anything about it.
6. Field sheet "Edit list" navigates to `/fields/lists/<slug>` and closes the sheet (`FieldSettings.tsx:86`, `FieldSheet.tsx:162`), while the record picker's "Edit list" pushes the editor in place (`OptionPicker.tsx:63`). Two behaviors for one action.
7. No list actions yet (New list, rename, delete); planned R11.

What is fine: the index rows (one line, count, used by, chevron, search over options), the option rows themselves (drag, rename in place, delete, add at the bottom).

The design reference (`screens/fields/lists--default--*.png`) stacks every list as a full card on one page. Fine at 2 lists, no search, and it already broke on phone (study `fields-and-lists-ux.md` problem 5).

## 2. How others do it

| Product | Where options are edited | Shared sets | Where used | Notes |
| --- | --- | --- | --- | --- |
| Notion | In the cell: type to create, `•••` on an option to rename, recolor, delete; drag to reorder ([Notion](https://www.notion.com/help/database-properties)) | No | n/a | Options live with the property; no settings page |
| Airtable | Field config menu: drag to reorder, color, alphabetize ([Airtable](https://support.airtable.com/docs/single-select-field)) | No | n/a | Edited from the column header, never a separate page |
| Attio | Attribute settings, "Options" panel: create, drag, color, remove ([Attio](https://attio.com/help/reference/managing-your-data/attributes/create-manage-attributes)) | No | n/a | Opened from the attribute, in a panel |
| HubSpot | Settings > Properties > property > Field type tab: options table, add, merge, archive, Archived tab; separate Usages tab ([HubSpot options](https://knowledge.hubspot.com/properties/manage-enumeration-property-options), [HubSpot properties](https://knowledge.hubspot.com/contacts/manage-your-properties)) | No | Usages tab per property | Edit panel over the list |
| Salesforce | Setup > Picklist Value Sets: list of sets, detail page with values and "Fields Where Used" ([Salesforce](https://help.salesforce.com/s/articleView?id=platform.fields_creating_global_picklists.htm&language=en_US&type=5), [blog](https://developer.salesforce.com/blogs/developer-relations/2016/12/global-picklists-define-globally-use-locally)) | Yes, global value sets | On the set's detail page | The closest model to ours; classic admin UI, heavy |
| Monday | Click a cell > "Edit labels": order, text, color, add; used labels can only be deactivated. Managed columns share one label set across boards ([Status](https://support.monday.com/hc/en-us/articles/360001269685-The-Status-Column), [Managed](https://support.monday.com/hc/en-us/articles/23053834284690-The-Managed-Column)) | Yes, managed columns | n/a | Edited from where it is used |
| Linear | Settings > Labels: one page, labels as rows, groups nest one level, right-click menu, merge duplicates, archive, descriptions ([Linear](https://linear.app/docs/labels), [changelog](https://linear.app/changelog/2025-10-09-label-descriptions-and-archiving)) | Yes, workspace labels | Rules they affect | Rows with a menu; labels mostly created from an issue |
| GitHub labels | Repo Labels page: search, New label, Edit opens an inline form on the row ([GitHub](https://docs.github.com/en/issues/using-labels-and-milestones-to-track-work/managing-labels)) | Per repo | n/a | One flat page, edit in the row |

What users actually do:

- Options are made where they are used: typed into the cell (Notion, Airtable, Monday) or the field's settings (Attio, HubSpot). Here too: `OptionPicker` has "Search or create", so most new options never touch the Lists page.
- The central page is for rare cleanup: rename, reorder, merge or remove, check where a set is used. Monthly at most for one person.
- Nobody gives a set its own full page except Salesforce, the oldest admin UI of the lot. The modern ones open a panel or sheet over the list, or edit in the row.
- Phone: Notion and Monday edit options from the cell on phone; the settings pages (HubSpot, Linear, Attio) are desktop-first. So on phone the jobs are "add or fix an option while filling a record", already covered by the picker.

## 3. Who and what

One person, self-hosted, phone and desktop. Jobs, most frequent first:

1. Add an option while filling a record: picker, done.
2. Fix an option (typo, order, remove a stale one): from the field sheet or the picker's Edit list.
3. Scan a list's options, find which list holds "Berlin": the index.
4. See what uses a list; delete a list nobody uses (R11).
5. Create a list: from a field (New field, List picker) far more than from the index.
6. Built-in lists: name fixed, options editable.

## 4. Options

### A. Master-detail split (desktop), stack on phone

```
Desktop
| rail      | Lists                [Search]   [+] | Industries          Color [o] [...] |
| Orgs      | Company sizes      7           | Used by Industry (Organizations)    |
| Contacts  | Contact kinds      5           | :: Software                     [x] |
|>Lists     |>Industries        12           | :: Finance                      [x] |
| Colors    | Locations          6           | ...                                 |
|           | Roles              6           |    Add option                       |

Phone: index -> list page, as today (Option D's page)
```

- Search, create on the list column; used by and lock in the detail header.
- Pros: scan lists and edit with no page hop; uses the empty desktop width; Linear and macOS Settings feel.
- Cons: three nav columns next to the app sidebar (sidebar, rail, list column) at 1280 is crowded; below `lg` it must collapse anyway, so two layouts to keep; config pages are capped at `--spacing-panel` (47.5rem), so this breaks D56's config width.
- Cost: medium-high. New two-pane layout in `Page`, selection in the URL, a narrow mode that still needs today's list page.

### B. One page of expandable lists (accordion)

```
Desktop and phone
Lists                                        [+ New list]
[ Search lists and options                     ]
> Company sizes           7 options   Size (Organizations)
v Industries             12 options   Industry (Organizations)
    :: Software                                     [x]
    :: Finance                                      [x]
    ...
       Add option
    Used by Industry (Organizations)   Color [o]   [...]
> Locations               6 options   Location +3
```

- Search filters rows and opens the list that holds a matching option. Lock and used by on the row; actions inside the open list.
- Pros: closest to the design reference (all lists on one page) but compact; no hop.
- Cons: on phone a tall open list pushes the others away and you lose your place; drag inside an accordion inside a scrolling page is fiddly on touch; nested collapsibles is what the user doubted; deep links need `?open=`. Two sources of truth if the field sheet also edits lists.
- Cost: medium. Collapsible rows around `OptionListRows`, open state, scroll into view.

### C. Lists open in a sheet, edited from the field too (recommended)

```
Desktop: index stays, a row opens a sheet over it
Lists                                        [+ New list]
[ Search lists and options                     ]
| Industries   Software Finance Healthcare +9    Industry (Organizations) > |
| Locations    Berlin Remote London +3           Location +3              > |
...
          +---------------------------------------------+
          | Industries                         [x]      |
          | Color                               [o]     |
          | :: Software                          [x]    |
          | :: Finance                           [x]    |
          |    Add option                               |
          |---------------------------------------------|
          | Used by Industry (Organizations)  Delete    |
          +---------------------------------------------+

Phone: same index (name, options preview, chevron); the sheet is a bottom drawer.

Field sheet: List row "Industries v" -> menu of lists ... | Edit list
             Edit list pushes the same editor view inside the field sheet.
```

- One editor view (`OptionListDialogView`) everywhere: index, field sheet, record picker. Same as fields: a row opens a sheet (D68).
- Search and New list on the index. The index shows an options preview (`OverflowList` of names) so scanning needs no tap. Used by and Delete sit in the sheet footer, like the field sheet's filled count and Delete. A built-in list says so in the footer instead of a lock on every row; Rename is not offered.
- `/fields/lists/<slug>` opens the index with that sheet open, so links keep working.
- Pros: matches how Attio, HubSpot, Airtable, Monday work (edit in a panel from where you are); one behavior for "Edit list" everywhere; no empty page or doubled card; native bottom sheet on phone; least new UI.
- Cons: a 50-option list scrolls inside a sheet (fine with the planned options search from 15); a modal hides the index while editing; drag in the phone drawer must not fight its swipe-to-close (the picker already pushes this view in a drawer, so check it there first).
- Cost: low. `OptionListDialogView` and the push already exist; `ListPage` becomes the index plus an open sheet; footer for used by and delete; option preview on index rows; field sheet `Edit list` switches from a link to a push.

### D. Keep the page, make it a real page

```
Desktop
< Lists  Industries                          Color [o]  [...]
Software, finance, healthcare.
:: Software                                             [x]
:: Finance                                              [x]
...
   Add option
Used by  Industry (Organizations)

Phone: same, one column; used by under the options
```

- Page header carries title, hint, Color and the menu (rename, delete). Options sit on the page as ruled rows, no card. Used by moves under the options, as a quiet footer line. Index becomes a table-ish list with an options preview column.
- Pros: smallest step from today; Salesforce-style detail page with "where used"; good deep links.
- Cons: still a page hop to see a few options; still a link out of the field sheet; on desktop most of the page stays empty for short lists; does not fix the two "Edit list" behaviors.
- Cost: low. Rework `ListPage` and `OptionListEditor` layout only.

## 5. Recommendation: C

- Lists are small (4 to 12 options) and edited rarely; a page per list is too much frame for that, which is the "empty page" the user sees.
- Every modern tool checked edits options in a panel opened from where you are, mostly from the field. C does that and makes the index a light place to find and clean up.
- It matches the app's own pattern: field rows open a sheet (D68); the picker already pushes this exact editor view (D38). One component, three entry points.
- Cheapest of the four, and it removes code (`ListPage` layout, the "Used by" strip) rather than adding a layout.
- Collapsible lists on phone (B): agree with the user's doubt. Accordion plus drag plus a page scroll is fiddly on touch and loses your place.

## 6. User's calls

1. Pick C, or another option.
2. Index row on phone: name plus options preview, or name plus count as today?
3. Built-in lists: drop the lock on every row and say "Built-in" once in the sheet? Today all 7 lists carry it.
4. Should a list sheet's "Used by" names open that field's sheet (a jump from one sheet to another), or just show as text?
5. Design reference parity: it shows all lists on one page. C keeps the look (rows, ruled cards) but not that layout; fine?
