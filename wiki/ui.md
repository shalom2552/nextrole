# UI catalogue

_Kind: current. Cap: 80 lines._

Every reusable UI piece and design token, with where it lives, so screens reuse instead of re-implement and one change restyles the whole app. (user)

## Rules

- Before building UI, check this page; use the listed piece if one fits. (user)
- A screen composes catalogue pieces; it never styles a one-off copy of a dialog, button, picker or list. (user)
- A new reusable piece gets a row here in the same change that creates it; a removed one loses its row. (user)
- Colours, radius and fonts come from tokens, never literals in components. User-facing colours (Stages, Tags, options) come from the Palette (decisions D13), not tokens. (user)
- shadcn primitives are added by CLI only (docs/agents/development.md "UI"); app-level pieces wrap them under `apps/web/src/components/`.

## Tokens

| What | Where |
| --- | --- |
| Colours, radius, fonts (CSS variables) | `apps/web/src/index.css` |
| Dark mode switch | `apps/web/index.html` (decisions D4; dark only for now) |

## Primitives (shadcn, generated)

| Piece | Where | Use for |
| --- | --- | --- |
| AlertDialog | `apps/web/src/components/ui/alert-dialog.tsx` | confirmations that need an answer |
| Button | `apps/web/src/components/ui/button.tsx` | every button and icon button |
| Card | `apps/web/src/components/ui/card.tsx` | grouped content with header and footer |
| Field | `apps/web/src/components/ui/field.tsx` | form fields: label, description, error, field sets |
| Input | `apps/web/src/components/ui/input.tsx` | single-line text entry |
| InputGroup | `apps/web/src/components/ui/input-group.tsx` | inputs with a unit or button attached |
| Label | `apps/web/src/components/ui/label.tsx` | labels outside a Field |
| Select | `apps/web/src/components/ui/select.tsx` | picking one of fixed choices |
| Separator | `apps/web/src/components/ui/separator.tsx` | dividers |
| Sheet | `apps/web/src/components/ui/sheet.tsx` | side panels; mobile sidebar |
| Sidebar | `apps/web/src/components/ui/sidebar.tsx` | app navigation only |
| Skeleton | `apps/web/src/components/ui/skeleton.tsx` | loading placeholders |
| Sonner (Toaster) | `apps/web/src/components/ui/sonner.tsx` | toasts; mounted once by UndoProvider; icon colours per type in `index.css` |
| Switch | `apps/web/src/components/ui/switch.tsx` | on/off settings |
| Textarea | `apps/web/src/components/ui/textarea.tsx` | multi-line text entry (also used by InputGroup) |
| Tooltip | `apps/web/src/components/ui/tooltip.tsx` | labels on icon buttons |

## App pieces

| Piece | Where | Use for |
| --- | --- | --- |
| AppShell | `apps/web/src/shell/AppShell.tsx` | the page frame and sidebar nav |
| PlaceholderPage | `apps/web/src/shell/PlaceholderPage.tsx` | pages not built yet |
| SettingsCard | `apps/web/src/settings/SettingsCard.tsx` | every group of settings; rows by kind, Cancel and Save |
| Undo toast | `apps/web/src/undo/undo.tsx` | every write: `useUndoableMutation` shows the toast; `UndoProvider` binds Ctrl+Z |
| UnsavedChangesGuard | `apps/web/src/components/UnsavedChangesGuard.tsx` | any form with a Save: asks before leaving with edits |

## Planned shared pieces

Built once by the issue named, then reused everywhere. Move a row up to "App pieces" when it lands.

- Option list editor and Palette picker: #63
- Rich-text editor: #64; @mention completion: #65
- Relation picker and shared record search: #12
- Generic link display: #28
- List toolkit (search, sort, filter, group, saved views, view switch): #13, #14, #15
- Kanban view: #20
- Dashboard Widget base: #68
- Calendar component: #29
