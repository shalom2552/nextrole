# UI standard

_Kind: current. Cap: 80 lines._

How every screen is built and reviewed: the standards it follows, the formats its text and feedback take, this app's conventions, and a self-check. Builders run the self-check before reporting; reviewers review against it; briefs point here instead of restating it. Pieces and tokens: [ui-catalog](ui-catalog.md).

## Standards

Where these disagree, the user, this page and `decisions` win, then the design reference, then the rest.

- **The goal**: a native, easy, modern, professional, short feel, on a phone first. (user)
- **Look and feel**: the design reference (`docs/design/README.md`). Match the look of every piece; improve on it only where clearly better, and say so. Existing decisions stay until the user approves changing them, even where the reference differs. Where it shows nothing, do what Linear, Attio and Notion do. (user)
- **Everything else**: common usability, platform (Apple HIG, Material 3) and UI writing practice, and WCAG 2.2 AA. The sections below record only where this app chose or differs.

## Formats

Each UI text or feedback takes one shape. Wording in a study, wireframe or brief is a placeholder, not copy; final text follows these formats. (user)

- **Labels**: sentence case, short and generic, the words Notion, Airtable and Attio use ("Type", "Select", "Allow multiple", "Show in table"). No record type spliced in: the page or sheet title gives context. Never a code name (kind, several, labeled); the glossary "UI label" notes say which word shows. (user)
- **Buttons and menu items**: a verb, plus a noun when the verb alone is unclear ("Add field", "Delete list"). The confirm button repeats the action ("Delete", not "OK").
- **Hints**: only when the label is not enough; once, on the field or setting it explains. Pages, sections and cards carry a title only; Fields & lists sections add one short description. (user)
- **Toasts**: one at a time; name the thing and what happened ("Field deleted", `“Founded” is now Text`), never a bare "Saved". Undo only where a change destroys something (deletes, archives, bulk changes, field changes that clear values); Ctrl+Z undoes any change. Plain switches save silently. (user)
- **Toast wording**: the thing first, then what happened, as in the Toasts examples above: "Contact “Amit Levi” added", "“Amit Levi” linked to “Brightwave Labs”", "Kind of “Amit Levi” changed". Text the user gave (a record's title, a custom field's label, their own list's title, an option's name) is in curly quotes, the app's own words (built-in field and list names) are not; at most two lines (longer clamps). The api's change label is the text, so Undo's toast reads the same ("Undone: Kind of “Amit Levi” changed"); every label comes from `changeLabel` (`packages/shared/src/change-labels.ts`). A value saved in place (a record's field, a setting, an option's name or color, a list's title, a link's role) shows itself and toasts nothing; creates, deletes, links and changes that rewrite values toast.
- **Errors**: say what is wrong and how to fix it, at the field. One wording per error: shown from `packages/shared` or api text; the client checks only what the server cannot. (user)
- **Confirm dialogs**: only before a loss Undo cannot restore or the user cannot see coming. Title is a question naming the thing ("Delete Location?"); the body says what is lost. A dialog that says nothing is lost should not exist. (user)
- **Empty, error and not-found states**: `EmptyState`: title, one sentence, the action that fills it.
- **Style**: "Couldn't …" not "Could not"; curly quotes around user text; "…" not "..."; "Built-in"; US spelling. Tests do not pin sentences ([engineering](engineering.md) Consistency). (user)
- **Screen specs** (studies, briefs): purpose, the container chosen and why, states, entry and exit, a copy table marked placeholder.

## Conventions

What this app settled where the standards leave a choice.

- **Press the thing to edit it**: a value is its own control (Type, list, name), with no separate "Change X" or "Edit X" button. Values save in place, each on its own: Enter or blur saves, Escape reverts, a choice saves at once; no edit mode, no Save button. (user)
- **Leaving mid-typing**: leaving a page or sheet (a link, Back, the app sent to the background) saves a value still being typed, with a saving note in the page bar while it waits; one that cannot be saved (invalid, offline) asks first, and a record's value survives the phone closing the hidden page. A value typed over one that changed since (brought back after the page closed, or changed elsewhere under it) shows unsaved with why and saves only on Enter or an edit, never on blur, leaving (which asks) or hiding. A value or choice whose save got no answer saves again by itself once back online, unless it changed elsewhere meanwhile. The New page asks before dropping its draft and is not saved in the background, and closing the tab asks while anything is unsaved. A choice that failed to save shows why at the field only.
- **Data stays on screen**: a failed refresh never replaces what is shown; the page bar says so in faint text (`PageStatus`, `Page.tsx`) until a refresh works (on reconnect or on return to the app). Only a first load that fails shows its error with Retry, and so does a refresh after an undo (what is shown may be what the undo took back); a refresh that finds the thing deleted shows it as not found. A load that fails never reads as empty (no "0", no missing section or field).
- **Fit the container to the content**: in place, then a menu or popover, then a sheet (`ResponsiveDialog`), then a page. A page holds a collection, a record or a config area; a small thing on its own page sits mostly empty with its title repeated. Lists open in a sheet from their index.
- **No dead ends**: a picker that chooses from a set can also add to it, or leads to where you can; every view has a way back. Option pickers add from their search and end in "Edit list"; list pickers have "New list". (user)
- **Undo over confirm**: act at once and offer Undo; confirm only per the format above. Undo stays clickable over an open sheet.
- **Keyboard on phones**: opens only when typing is the task; a sheet opened to look keeps it down (`ResponsiveDialog` `autoFocus={false}`); Keep editing in the leave prompt goes back into the field the user was typing in, caret at the end (`ConfirmDialog` `cancelToField`), since typing is what they chose.
- **Rows never wrap**: table rows, stacked list rows and editor rows are one line of one height. Text truncates (full value on hover), option lists collapse to "+N" (`OverflowList`), a hint repeated per row becomes a column header shown once. Table widths come from the column, never the content. A stacked row's two sides each take what their text needs and give way in proportion only when they meet, so nothing is cut while the row has room. (user)
- **"+N" in a row**: not a control. The row opens its record on a tap, and the record lists every value; a control inside would be a control inside a control. The hidden names show on hover and to screen readers (`BadgeLine`).
- **Page width by page kind** (`Page` `layout`): `collection` (lists, boards, calendars, Dashboard) is wide, `record` is a main column with a panel at the main panel's right edge, below the main column when the main panel is narrow, `config` (Fields & lists, Settings) has its sections in a raised panel, with a `PageNav` rail beside it or tabs above it when the main panel is narrow; one section per view, as sub-routes. (user)
- **Theme**: dark and light, dark by default. The accent (`--primary`: primary buttons, the app mark, focus rings) is white by default, not the design reference's purple; the user picks it from presets in Settings > Appearance. Density follows the design reference, phones a size up. (user)
- **Phone sizes**: body and values 16px, field labels 14px, inputs 40px tall; a stacked list row holds text only, so a tap anywhere opens the record. In a record's Details every value starts on one edge.
- **Nav by window width**: tab bar and a More sheet below `md`, icon rail from `md`, full sidebar from `lg` (Tailwind's edges, not the design's). Tabs keep the sidebar's names. (user)
- **Page bar**: buttons are a typed list (`Actions`): only the primary is filled with a label, others are bordered icon buttons, extras fold into a menu; no floating action button. On list pages the bar holds the title only; New sits in the list toolbar, as the user asked (user, 2026-11-16). Record pages show a back arrow (history back) and a breadcrumb `<list> > <title>`, title truncating first. (user)
- **Dialogs**: every one but confirmations is a `ResponsiveDialog`: modal from `md`, bottom drawer below; views push, and dismissing goes back one view first. Never an overlay on an overlay. (user)
- **Records**: New opens the record's full page as a draft, no create dialog. Delete acts at once with Undo, asking first only when other records point at it. (user)
- **Record page**: one layout for every type, as the design's Contact and Application pages. Main column: header with name and a facts line of plain values (no badges), the notes box, later the record's own big content as cards (Activity, Applications). Panel: Details with every field (empty ones too) and a "Fields" link, then linked records (Organizations, Contacts) and Mentioned in, as quiet titled sections with no counts. On a phone the panel follows the main column, as the design's phone screens. Actions at the header's top right; Delete in the more menu. (user, 2026-11-15)
- **Row actions**: a linked row's Edit, like a row's Delete, shows on hover or focus where the device can point, and stays faded but visible on touch. A section adds with an icon-only "+" named "Add <thing>" (tooltip too); the dashed "+ Add" stays for chips. Number inputs show no step arrows; arrow keys still step.
- **Facts line**: a type's few most used values, short ones, so the header reads clean (Organization: Kind, Location; Contact: Kind). A link's open button always shows; on a phone the facts stack one per line, each a finger tall. A Contact's Email and Phone sit in Details: the user chose the cleaner header over Call one tap away on a phone (user, 2026-11-16).
- **Fields**: a type change that clears nothing saves at once; one that clears values previews the loss first. A new Select field gets a new list named after it. Deleting an option in use offers "Move to", and "Clear" when the field is optional. (user)
- **Few fixed choices**: shown side by side as the design's segmented control (`SegmentedControl`), so the current one reads at a glance and another is one tap away; more than `segmentedMax` go in a menu. The user asked for it on Settings' Reduce motion (user, 2026-11-16).
- **List rows** (user, 2026-11-16): as the design: tabs and New; search, Filter, Display and the count; chips on their own row. Chips folded into the search row were tried and rejected ("I don't like it"); a wide screen does not drop a row to save space. The Name column stays at the left when the table scrolls sideways (the user chose "Pin Name").
- **List search**: labeled "Search", not "Search <type>" (Labels). It has a clear button and Escape clears; the design shows neither, added for phones and keyboards. Enter blurs it on a phone so the keyboard drops.
- **List filters** (chosen in #14, 2026-11-16; the user had not answered): the list never filters by something its editor is not showing, so a box that reads empty or wrong means no filter (error at the box) and a range with one end is a real filter ("at least", "on or before"). A chip opens its filter's editor; the design has only its remove button. Number conditions read Under, Over, Equals, Between until the user words them.
- **List groups** (same): any field that picks from a list can group (user, 2026-11-16); a several-option field too: a record with two values is a row under each band, a band's count is its rows, the list total stays the record count. Kanban (#20) offers only single-option and checkbox fields, since a card in two columns cannot be dragged. Groups follow the option list's order whatever the sort direction, "No <field>" last. A group band draws its option's color dot only for a colored list.
- **Display** (same, 2026-11-16): one button at every width opens one panel: a Sort box with a direction button, a Group box, the Columns checklist, Reset columns. A box pushes its picker with Back; Escape goes back one view. The button's name says what changed ("Display, grouped by Location").
- **Saved views** (chosen in #15, 2026-11-16; the user had not answered): the URL holds the view's id plus a param per setting that differs from it, and "unsaved changes" means the list differs from its view (spaces at a search's ends do not count). Switching views adds a history entry, so Back returns to the view just left with its unsaved changes and no prompt; every other setting change replaces the entry.
- **Saving a view** (same, 2026-11-16): Reset and Save sit right after the tabs, or on a phone in the status line beside the count, and appear only with unsaved changes ("Save as view" on All makes "View N" and opens its name; "Save" on a changed view updates it). `+` after the tabs makes a new view too. "Save as new view", rename and "Delete view" are in the view's menu, which has no Reset. Delete has Undo and no confirm. The Filter button is the one way to add a filter; the chips have their own row, only with filters.
- **The current view's tab** (same): pressing it again opens its menu, marked by a chevron, plus a dot while changed; there is no separate menu button, because a 22px dot is a poor phone target and a button inside a tablist is invalid ARIA.
- **Columns** (same): shown per view, in field order with the title first, no reordering; a hidden column leaves the phone's stacked rows too; a view whose chosen columns were all deleted shows the title column, and "Reset columns" restores the default.
- **Waiting and touch**: a button waiting on a write stays focusable (`aria-disabled`) and swaps its icon for a spinner; tooltips open only where the device can hover.
- **Option lists**: options show as plain text; color badges only where a list's logic needs color (Stages, Tags). (user)
- **Same everywhere**: one name per thing across screens; one shared piece per pattern ([ui-catalog](ui-catalog.md)); a fix to a pattern goes to every place that has it.

## Self-check

Check at a narrow phone (360 wide), a wide phone (412 wide) and desktop (1440 wide), from screenshots you have looked at; code alone misses what the user sees. Fix what fails, or report it with the reason. Beyond the Formats and Conventions above, the misses that reached the user before:

1. Side by side with the design screen it reads the same (spacing, weight, density, hints), not only has the same parts. (user)
2. Every piece is from the catalog and every visual value a token.
3. The container fits the content: no near-empty page, no title shown twice, no card alone on a page.
4. Empty, loading, error, one-item, many-items and long-text states all work.
5. On a phone: keyboard only when typing, targets at least 44px, nothing under the keyboard, toasts reachable over sheets.
6. Keyboard and screen reader: focus visible and in order, every control named.
7. Every other screen with the same pattern got the same fix.
