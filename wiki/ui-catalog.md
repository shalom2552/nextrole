# UI catalog

_Kind: current. Cap: 80 lines._

Every reusable UI piece and design token, with where it lives, so screens reuse instead of re-implement and one change restyles the whole app. (user) How screens are built and reviewed: [ui](ui.md). Each row says where a piece lives and when to use it; how it works is in its code.

## Rules

- A screen composes catalog pieces instead of styling its own copy of a dialog, button, picker or list, so the same thing behaves the same everywhere and a fix lands once. A new reusable piece gets a row here in the same change that creates it; a removed one loses its row. (user)
- Every visual value comes from a named token, never a literal in a component: colors, radius, fonts, type scale, spacing, padding, and the sizes that define the look (bars, rails, dots, hit areas, input widths). One token change restyles every place that uses it; `apps/web/src/lib/tokens.test.ts` fails on a literal. User-facing colors (Stages, Tags, options) come from the Palette (decisions D13), not tokens. (user)
- Every text input takes its native attributes from its kind's entry in `nativeInput` (`apps/web/src/components/native-input.ts`) and a scoped `name` from `inputName`, never per field or per platform. Autofill is off: no field holds the user's own details. No made-up tokens or readonly tricks (`docs/agents/research/chrome-autofill.md`). (user)
- Icons take their stroke from `--stroke-icon` and keyboard focus is one outline (`index.css`, unlayered, over the generated ring); inputs, text areas and select boxes keep the border-and-tint focus. Do not set either per piece. `--stroke-icon` is a plain variable, not a Tailwind class, so it stays out of the merger lists in `lib/utils.ts`.
- Reduce motion puts `data-motion="reduce"` on `html` (`settings/motion.ts`); an unlayered `!important` block at the end of `index.css` zeroes durations, and its biome `noImportantStyles` warnings are accepted.
- shadcn primitives are added by CLI only (docs/agents/development.md "UI"); app-level pieces wrap them under `apps/web/src/components/`.

## Tokens

| What | Where |
| --- | --- |
| Colors, radius, fonts (CSS variables) | `apps/web/src/index.css` |
| Type roles, spacing steps, sizes, opacities, the `row-idle` and `row-rest` variants (row actions faded or hidden until hover or focus; hidden is `row-idle:unseen`, which takes no pointer), `--spacing-choice` (every value edited in place) and `--spacing-input` (form controls, the picker box too), `--spacing-nav-item`, the safe-area insets `--spacing-safe-*`, the list toolbar's `--text-count`, `--text-key`, `--spacing-list-toolbar-y`, `--spacing-list-search`, `--spacing-key-x`, `--radius-key`, `--spacing-display-x` and the header sort arrow's `--spacing-sort-arrow`, `--spacing-sort-gap`; adding a token: docs/agents/development.md "UI"; tokens a generated piece must match: [tech-debt](tech-debt.md) | `apps/web/src/index.css`: `@theme static` holds the app's tokens; the plain `@theme` re-tunes Tailwind's `text-xs`, `text-sm` and shadows |

## Primitives (shadcn, generated)

| Piece | Where | Use for |
| --- | --- | --- |
| AlertDialog | `apps/web/src/components/ui/alert-dialog.tsx` | confirmations that need an answer |
| Button, Toggle, Checkbox, Switch | `apps/web/src/components/ui/` | every button and icon button; on/off buttons in a toolbar; yes/no fields in forms; on/off settings |
| Card, Separator, Skeleton, Table, Tooltip | `apps/web/src/components/ui/` | grouped content (a 1px inner border, `index.css`); dividers; loading placeholders; Table only inside DataTable; Tooltip for icon-button labels and an option list extra's help, also on tap |
| Command, Popover | `apps/web/src/components/ui/` | searchable lists inside pickers (cmdk); floating panels anchored to a trigger |
| Dialog, Drawer | `apps/web/src/components/ui/` | only inside ResponsiveDialog; Drawer also holds the phone's More sheet |
| DropdownMenu, ContextMenu | `apps/web/src/components/ui/` | menus of actions (the `Actions` more menu); a row's menu on long press or right click |
| Field | `apps/web/src/components/ui/field.tsx` | form fields: label, description, error, field sets |
| Input, Textarea, Select, Label, InputGroup | `apps/web/src/components/ui/` | number and date entry; one of more fixed choices than `SegmentedControl` holds; labels outside a Field; inputs with a unit or button attached. One-line text, url, email, phone and integer fields, and the picker search, use `LineInput` (`apps/web/src/components/LineInput.tsx`), a one-row textarea that hides Chrome Android's keyboard buttons (why: [tech-debt](tech-debt.md)); a long url scrolls in the box (user's pick). Its look is bound in `index.css` on `data-slot="line-input"` beside `input`; a new slot joins those lists |
| Sidebar, Sheet, Breadcrumb | `apps/web/src/components/ui/` | app navigation only; the Sidebar from `md` (PhoneNav below); Breadcrumb only inside Page's bar |
| Sonner (Toaster) | `apps/web/src/components/ui/sonner.tsx` | toasts, mounted once by UndoProvider, which sets placement, durations and look; while a Drawer is open (`components/open-sheets.ts`) toasts sit at the top, since the sheet covers the bottom |

## App pieces

| Piece | Where | Use for |
| --- | --- | --- |
| AppShell, PhoneNav | `apps/web/src/shell/` | the app frame and nav, from one `Nav` (`nav.ts`) at the level `useShellLevel` gives ([ui](ui.md) "Nav by window width"); the content panel is the `main` container (`@container/main`) pages lay out by, and the target of the shell's "Skip to content" button |
| Actions | `apps/web/src/components/Actions.tsx` | every row of buttons (page bar, card header, record header): typed list, overflow menu |
| InlineField | `apps/web/src/components/InlineField.tsx` | every value edited in place: reads as plain text until pointed at or focused, saves on Enter or blur (`saveOn="change"`: at once), Escape reverts; a refused or failed value stays as typed, in its box, with the reason at the field (linked for screen readers) until fixed (`check` re-runs as the user edits; Enter on a value it refuses keeps the field) or reverted; `copy` keeps the typed value through a page closed while hidden; what each state does on each event is the table in its comment |
| DataTable | `apps/web/src/components/DataTable.tsx` | every list of records: table from `md`, stacked rows below, a row click opens it; takes `groups`, `sort` and `onSort` and only draws (decisions D35); keeps its header row when empty; its toolbar slot adds no padding, the toolbar owns it; `sortDirectionFaces` is the one direction word and icon. Pass stable `columns`, `rowId` and `rowLink` (gotchas) |
| ListToolbar, ToolbarMenu, ToolbarMenuButton, DisplayButton, SearchField, `sortMenu` | `apps/web/src/lists/` | the list toolkit's toolbar: search and one `ToolbarMenu` per control, each a `face` and a `Body`; a new one joins `menus` in `ListToolbar.tsx`; a phone puts `display` menus in one Display sheet. Controls share `ListControls`; a change built from the current state passes `onChange` a function, or two quick changes lose the first |
| EmptyState | `apps/web/src/components/EmptyState.tsx` | every empty, error and not-found message: icon, title, a sentence (required), action |
| Entity pages | `apps/web/src/entities/` | every entity type's list (`EntityList` in `apps/web/src/lists/`: data, URL state, toolbar, `DataTable`), new and record pages and Delete; generic, never per type (decisions D32); a record page loads in its own shape (`EntityRecordSkeleton`) |
| Field kind parts | `apps/web/src/entities/fields/kinds.ts`, `list-parts.ts` | each field kind's control, save timing and width; its list cell and column width in `list-parts.ts`; add a kind in both |
| OptionBadge, BadgeLine, ColorDot | `apps/web/src/option-lists/OptionBadge.tsx` | showing an option, any neutral chip, badges on one line with "+N", or a Palette color |
| OptionListEditor, OptionListDialogView | `apps/web/src/option-lists/OptionListEditor.tsx` | editing any Option list or the Palette, on `useOptionListDraft` and `OptionListRows` (each edit saves at once) |
| ListsIndex, ListSheet, ListTitleField, NewListDialog | `apps/web/src/option-lists/` | the Lists index at `/fields/lists`; a list opens in `ListSheet`; a user list's name as its sheet's title; New list |
| OptionPicker | `apps/web/src/option-lists/OptionPicker.tsx` | every option field: popover, or a bottom sheet below `md` outside a dialog; search for 7+ options; "Edit list" row (decisions D13) |
| PickerSurface, PickerTrigger, PickerSearch, PickerMenu parts | `apps/web/src/components/picker/` | every picker: the box it opens from, popover or phone sheet (`usePickerSheet`), cmdk search as a `LineInput`, list (`PickerList` needs a `label`), empty line, Create row, footer action; the popover is named by its title, Tab leaves it in order, and `sheetLists` lifts the list's height cap in a sheet |
| RelationPicker | `apps/web/src/components/RelationPicker.tsx` | every pick of an existing record, with an optional `Create <type> “q”` row (`onCreate`) |
| HitRow | `apps/web/src/search/HitRow.tsx` | every record search hit in a picker or the `@` list: icon, title, subtitle |
| FieldRows | `apps/web/src/custom-fields/FieldRows.tsx` | a record type's fields as one-line rows on Fields & lists, ending with "Add field" (decisions D68) |
| Field sheets | `apps/web/src/custom-fields/` (`FieldSheet.tsx`, `NewFieldSheet.tsx`, `ConvertView.tsx`, `ChoiceField.tsx`, `ListPicker.tsx`, `FieldGoneView.tsx`) | a field's settings as `SettingRow`s in a `ResponsiveDialog`, each saved alone; type changes preview loss in `ConvertView` (decisions D68); `FieldGoneView` once the field is deleted |
| SortableRows | `apps/web/src/components/SortableRows.tsx` | every drag-to-reorder list of editor rows (`useSortableRow` gives the row props and handle) |
| IconMark | `apps/web/src/components/IconMark.tsx` | a faint icon marking a state (built-in, shown in table), named for screen readers, its tip on hover |
| IconButton, RowDeleteButton, AddButton | `apps/web/src/components/` | every icon-only button with its tooltip (Back, Open, Clear, a section's Add); a row's delete, faded or hidden until the row is hovered or focused; the dashed Add beside a set of chips |
| ErrorText, LoadError, Loaded | `apps/web/src/components/` | every error line at a field, row or form; every failed load, with Retry (`inline`: one line, for a panel section or popover); `Loaded` picks data, loading or the failure for a query, so a failed refresh keeps the data unless it found it gone (`loadFailure` in `apps/web/src/api/query-client.ts` for screens with their own failure look; `bothLoaded`, `allLoaded` for a screen that needs several loads) |
| RowsCard, AddRow, LinkRows, LinkRowList | `apps/web/src/components/` | every card of ruled, edge-to-edge rows (fields, lists) and its last row that adds one ("Add field", "New list"), never a button in the page bar; one whose rows each open something (Lists index), the open one filled; `LinkRowList` for those rows inside another card (Used by) |
| OverflowList | `apps/web/src/components/OverflowList.tsx` | items on one line: as many as fit, then "+N" |
| Page, PageSection | `apps/web/src/components/Page.tsx` | every full page: `layout`, top bar with title or back arrow and breadcrumb, typed `actions`; a `record` page's `panel` sits beside its main column once the main panel is `record-panel-beside` wide, else below it |
| RecordLayout, RecordSection, RecordProperties | `apps/web/src/components/RecordLayout.tsx` | every record's page: header and notes in the main column; each part of its panel a `RecordSection` (small title, a control beside it), Details as `RecordProperties` with its "Fields" link |
| LinkedRecordsSection, LinkedRecordRow | `apps/web/src/links/` | every panel section of linked records, both sides, with an icon-only Add; a row naming a record (Mentioned in too), its Edit shown on hover |
| MentionedInSection | `apps/web/src/mentions/MentionedInSection.tsx` | "Mentioned in" in every record's panel, hidden when empty |
| TitledCard | `apps/web/src/components/TitledCard.tsx` | every card with a title: header bar, optional footer, `flush` rows |
| PageNav, SegmentedNav, SegmentedControl | `apps/web/src/components/PageNav.tsx`, `SegmentedNav.tsx`, `SegmentedControl.tsx` | a config page's sections: a rail once the main panel is `rail-beside` wide, else a row of tabs; a bordered row of sibling views inside one section (Fields' record types); one of a few fixed choices, a radio group whose thumb slides to the choice (a `select` setting up to `segmentedMax` options, `settings/controls/SelectControl.tsx`; its row's `wrap` layout puts it under the name when both do not fit) |
| PalettePicker, PlaceholderPage | `apps/web/src/option-lists/PalettePicker.tsx`, `apps/web/src/shell/PlaceholderPage.tsx` | every color choice; pages not built yet |
| ResponsiveDialog | `apps/web/src/components/ResponsiveDialog.tsx` | every dialog but confirmations: modal from `md`, bottom drawer below, view stack (going back focuses what pushed the view); `side` docks it in a config page's side panel from `xl` (`useSidePanelSlot` in `Page.tsx`); `heading` puts a control (a name edited in place) where the title sits; a view with typed text calls `useDialogDraft` so closing asks first; `autoFocus={false}` for sheets opened to look, so a phone keyboard stays down; footer text before the buttons (a count, a refusal) goes in `DialogViewBody` `note`, which lines it up with the body |
| RichTextEditor | `apps/web/src/components/rich-text/` | every rich-text field (notes), mentions and the `@` list (`MentionList.tsx`, decisions D66) |
| SettingRow, SwitchRow, SettingsRows | `apps/web/src/components/`, `apps/web/src/settings/SettingsRows.tsx` | every setting's row, field sheets too: label left, control right, one line; an on/off row; a Settings section's rows by kind (`settings/controls/controls.ts`) |
| Undo toast | `apps/web/src/undo/undo.tsx` | every write: `useUndoableMutation` shows one toast in the change label's words (`changeLabel`, `packages/shared/src/change-labels.ts`) unless the value shows itself (`toastLabel: () => null`), Undo when `undoable`; Ctrl+Z and Ctrl+Shift+Z (decisions D24) |
| ConfirmDialog, UnsavedChangesGuard, DiscardChangesDialog | `apps/web/src/components/` | every confirmation; asking before leaving or dropping unsaved edits (one guard in the shell sees every `InlineField` draft and a dialog's typed text, saves the drafts on leaving and asks only when one cannot be saved; the New page nests its own, which asks) |

## Planned shared pieces

- Built once by the issue named, then reused everywhere; when one lands, it gets an "App pieces" row and leaves here: #28 generic link display; #14 and #15 list toolkit (filter, group, saved views, view switch) in the list toolbar; #20 Kanban view; #68 Dashboard Widget base; #29 Calendar component.
