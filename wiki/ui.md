# UI catalog

_Kind: current. Cap: 80 lines._

Every reusable UI piece and design token, with where it lives, so screens reuse instead of re-implement and one change restyles the whole app. (user)

## Rules

- Before building UI, check this page; use the listed piece if one fits. (user)
- A screen composes catalog pieces; it never styles a one-off copy of a dialog, button, picker or list. (user)
- A new reusable piece gets a row here in the same change that creates it; a removed one loses its row. (user)
- Colors, radius and fonts come from tokens, never literals in components. User-facing colors (Stages, Tags, options) come from the Palette (decisions D13), not tokens. (user)
- Cards keep the stock Card size and pages keep their width; reviewed for density on 2026-11-11 and left as is. (user)
- shadcn primitives are added by CLI only (docs/agents/development.md "UI"); app-level pieces wrap them under `apps/web/src/components/`.

## Tokens

| What | Where |
| --- | --- |
| Colors, radius, fonts (CSS variables) | `apps/web/src/index.css` |
| Dark mode switch | `apps/web/index.html` (decisions D4; dark only for now) |

## Primitives (shadcn, generated)

| Piece | Where | Use for |
| --- | --- | --- |
| AlertDialog | `apps/web/src/components/ui/alert-dialog.tsx` | confirmations that need an answer |
| Checkbox | `apps/web/src/components/ui/checkbox.tsx` | yes/no fields in forms (settings use Switch) |
| Button | `apps/web/src/components/ui/button.tsx` | every button and icon button |
| Card | `apps/web/src/components/ui/card.tsx` | grouped content with header and footer |
| Command | `apps/web/src/components/ui/command.tsx` | searchable lists inside pickers (cmdk) |
| Dialog | `apps/web/src/components/ui/dialog.tsx` | modal content that is not a confirmation |
| Field | `apps/web/src/components/ui/field.tsx` | form fields: label, description, error, field sets |
| Input, Textarea, Label | `apps/web/src/components/ui/` | text entry (Textarea also inside InputGroup); labels outside a Field |
| InputGroup | `apps/web/src/components/ui/input-group.tsx` | inputs with a unit or button attached |
| Popover | `apps/web/src/components/ui/popover.tsx` | floating panels anchored to a trigger |
| Select | `apps/web/src/components/ui/select.tsx` | picking one of fixed choices |
| Separator | `apps/web/src/components/ui/separator.tsx` | dividers |
| Sheet | `apps/web/src/components/ui/sheet.tsx` | side panels; mobile sidebar |
| Sidebar | `apps/web/src/components/ui/sidebar.tsx` | app navigation only |
| Skeleton | `apps/web/src/components/ui/skeleton.tsx` | loading placeholders |
| Sonner (Toaster) | `apps/web/src/components/ui/sonner.tsx` | toasts; mounted once by UndoProvider; icon colors per type in `index.css` |
| Switch | `apps/web/src/components/ui/switch.tsx` | on/off settings |
| Table | `apps/web/src/components/ui/table.tsx` | record lists |
| Toggle | `apps/web/src/components/ui/toggle.tsx` | on/off buttons in a toolbar |
| Tooltip | `apps/web/src/components/ui/tooltip.tsx` | labels on icon buttons |

## App pieces

| Piece | Where | Use for |
| --- | --- | --- |
| AppShell | `apps/web/src/shell/AppShell.tsx` | the sidebar frame and nav only; no header of its own |
| CardSaveFooter | `apps/web/src/components/CardSaveFooter.tsx` | every card with a Save: error, Cancel, Save |
| Entity pages | `apps/web/src/entities/` | every entity type's list, new and record pages, create dialog and Delete; generic, never per type (decisions D32, D34) |
| EntityFields, useEntityDraft, EntityFormCard | `apps/web/src/entities/` | any form over a record's fields (one row per field, shared validation); EntityFormCard wraps them in a Details card with Save |
| Field controls and cells | `apps/web/src/entities/fields/kinds.ts` | the input and list display of each field kind; add a kind here |
| DiscardChangesDialog | `apps/web/src/components/DiscardChangesDialog.tsx` | asking before unsaved edits are dropped |
| OptionBadge, ColorDot | `apps/web/src/option-lists/OptionBadge.tsx` | showing an option or a Palette color anywhere |
| OptionListEditor | `apps/web/src/option-lists/OptionListEditor.tsx` | editing any Option list or the Palette: card with Save |
| OptionListSheet | `apps/web/src/option-lists/OptionListSheet.tsx` | the editor in a side panel, from a picker |
| OptionPicker | `apps/web/src/option-lists/OptionPicker.tsx` | every option field, single or multi: search, quick-add, Edit list |
| Page, PageSection | `apps/web/src/components/Page.tsx` | every full page: top bar with the title, page buttons (`actions`) and the sidebar trigger below `md` (decisions D30), headed sections |
| PalettePicker | `apps/web/src/option-lists/PalettePicker.tsx` | every color choice |
| PlaceholderPage | `apps/web/src/shell/PlaceholderPage.tsx` | pages not built yet |
| RichTextEditor | `apps/web/src/components/rich-text/RichTextEditor.tsx` | every rich-text field (notes): toolbar, markdown shortcuts; empty reads as null |
| SettingsCard | `apps/web/src/settings/SettingsCard.tsx` | every group of settings; rows by kind, Cancel and Save |
| Undo toast | `apps/web/src/undo/undo.tsx` | every write: `useUndoableMutation` shows the toast; `UndoProvider` binds Ctrl+Z |
| UnsavedChangesGuard | `apps/web/src/components/UnsavedChangesGuard.tsx` | any form with a Save: asks before leaving the page with edits |

## Planned shared pieces

Built once by the issue named, then reused everywhere. Move a row up to "App pieces" when it lands.

- @mention completion in RichTextEditor: #65
- Relation picker and shared record search: #12
- Generic link display: #28
- List toolkit (search, sort, filter, group, saved views, view switch): #13, #14, #15
- Kanban view: #20
- Dashboard Widget base: #68
- Calendar component: #29
