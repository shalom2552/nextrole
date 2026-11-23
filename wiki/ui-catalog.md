# UI catalog

_Kind: current. Cap: 80 lines._

Which shared piece to reach for, so screens reuse instead of re-implement and a fix lands once. (user) Find a piece by name under `apps/web/src/`; its props and behavior are in its file.

## Rules

- A new reusable piece gets a row here in the same change that creates it; a removed one loses its row. (user)
- Every visual value is a named token (`apps/web/src/index.css`), never a literal in a component. Colors a user picks (Stages, Tags, options) come from Colors, not tokens. (user)
- shadcn primitives (`components/ui/`) are added by CLI only (docs/agents/development.md "UI"); hand edits to them are listed in [tech-debt](tech-debt.md).
- Use the app piece, not the primitive under it: `ConfirmDialog` over AlertDialog, `ResponsiveDialog` over Dialog and Drawer, `DataTable` over Table, `IconButton` over Tooltip, `SettingRow` over Field, the undo toast over Sonner.
- A menu page (`PickerSurface` popover or sheet, `SubViews` page) has one scroll area, a `PickerList` or `MenuScroller`: its header and search stay fixed and the panel itself never scrolls. A second scroller inside it, or a min height on one, brings back nested scroll and the empty panel.
- Text inputs take their native attributes from `nativeInput` and a scoped name from `inputName`, never per field: autofill stays off ([gotchas-css](gotchas-css.md) "Browsers"). (user)

## Pieces

| Need | Piece |
| --- | --- |
| A full page, its sections, its bar | `Page`, `PageSection`; a new area that scrolls gets its own attribute in `page-scroller.ts` |
| App frame and nav | `AppShell`, `PhoneNav`, drawn from one `Nav`; `PlaceholderPage` for a page not built yet |
| Buttons side by side, with an overflow menu; a menu with a choice group or a step after it closes | `Actions`, `ActionRow`, `MoreMenu` |
| An icon-only button; a row's delete; an add beside chips; a faint state icon | `IconButton`, `RowDeleteButton`, `AddButton`, `IconMark` |
| A value edited in place | `InlineField` |
| A one-line text, url, email, phone or integer box; a number box sized to its digits | `LineInput` (why not `<input>`: tech-debt); `numberBoxSize` |
| A dialog; one with typed text | `ResponsiveDialog`; `useDialogDraft` so closing asks first |
| A confirmation; asking before unsaved edits are dropped | `ConfirmDialog`; `UnsavedChangesGuard`, `DiscardChangesDialog` |
| Something opened from state that must hand focus back | `useReturnFocus` |
| An overlay phone Back must close; going back to a list as it was left | `useBackCloses`; the history trail (`history-trail.ts`) |
| An empty, error or not-found message | `EmptyState` |
| An error line; a failed load with Retry; data, loading or failure for a query | `ErrorText`, `LoadError`, `Loaded` |
| Any write, and its toast; a second toast line and button beside Undo | `useUndoableMutation`, its `offer` (`ToastOffer`, buttons in `ToastButtons`); `showErrorToast` for a failure with no field to show at |
| Any picker: trigger, popover or phone sheet, search, rows, Create row; a sheet body in a pushed dialog view | `PickerSurface`, `PickerTrigger`, `PickerSearch`, the `PickerMenu` parts; `SheetBody` |
| Picking an option; picking a record; a record search hit | `OptionPicker`; `RelationPicker`; `HitRow` |
| An option's value, a neutral chip, a color choice | `ColorOption`, `OptionBadge`, `BadgeLine`, `ColorDot`, `PalettePicker` |
| A fixed value with a toned dot (Waiting); what cards and phone rows leave out | `FixedValueMark` and `fixedListMarks`; `leftOffCards` (`fixed-lists/marks.tsx`). `DotName` is the shell it shares with `ColorOption` |
| Items on one line, then "+N" | `OverflowList`, `HiddenNames` |
| One of a few fixed choices (text or icons), `segmentedFill` to fill its row; sibling views; a config page's sections | `SegmentedControl`, `SegmentedNav`, `PageNav` |
| A row that scrolls sideways; a menu page's scroller with fades | `useScrollEdges`, `useSidewaysWheel`, `SegmentedScroller`; `MenuScroller` (`PickerList` is the cmdk one) |
| A card of rows on a config page; its add row; drag to reorder | `RowGroup`, `RowsCard`, `CardRow`, `AddRow`, `LinkRows`, `SortableRows` |
| A setting's row, field sheets too | `SettingRow`, `SwitchRow`, `SettingsRows` |
| A rich-text field with mentions | `RichTextEditor` |
| A list of records; an empty cell drawn blank, not a dash | `DataTable`; it only draws (decisions D35); `none: ""` on a column |
| Windowed rows that keep the focused row drawn; rows under count bands in a card | `useFocusKeptWindow` (over `useListWindow`; `DataTable` and `TimelineRows` use it); `TimelineRows` |
| A record's Interactions, with log buttons and its Follow-Up line | `InteractionsSection`, in a type's `cards`; `FollowUpControl` is the one Follow-Up control |
| Refetching when a shown record's Follow-Up comes due | `useRefetchWhenDue` |
| A value that follows the clock by the minute; today's local day, for anything that changes by the day | `useMinuteClock`; `useToday` |
| Days since a date on a kanban card | `cardAge` in `entityLooks`; `calendarDaysSince`, `formatDays` in `day.ts` |
| Records as draggable cards in columns | `Kanban`; it only draws, `EntityKanban` feeds it the columns `boardColumns` builds (hidden ones marked) and `useCardMoves` writes a move |
| A board column's menu (rename, category, move, hide, delete, edit the list) and header drag | `MenuKanban` (`BoardColumnMenu.tsx`), between `EntityKanban` and `Kanban`; `editListAction` for an Edit List item |
| Checkbox rows under a sticky title in a panel (Columns, a board's columns, Card Fields), with its bulk action (Show All, Reset) at the title's end in the accent; a scroller or sticky head that reaches a panel's edges | `CheckSection` in `CheckSections`; `bleed` (`PickerMenu.tsx`) |
| Choosing a list's view type (Table, Kanban) | `ViewTypeSwitch`, in `ListToolbar` |
| An entity type's list, New and record pages | the generic pages in `entities/` and `EntityList`, never per type (decisions D32) |
| Deleting a record, alone or in bulk | `useDeleteConfirm`, `lossText` |
| A one-line name of a record | `useRecordIdentity`, `useRelatedRecord`; undefined until loaded, so show a skeleton meanwhile |
| A date, time or date-time box (its picker icon on touch, Clear's room) | `DateBox` (`controls.tsx`) |
| A field kind's control and list cell | `entities/fields/kinds.ts` and `list-parts.ts`: add a kind in both; `day.ts` words every date and time |
| A record page and its panel parts; a main-column card | `RecordLayout`, `RecordSection`, `RecordProperties`; `TitledCard` |
| A panel section of linked records | `LinksSection`, `LinkedRecordRow`, `MentionedInSection` |
| A list page's toolbar and Display panel | `ListToolbar`, `FilterButton`, `DisplayButton`, `SearchField`; `SubViews` for a view swapped in place with Back, `SubViewHeader` its title (on a phone the sheet's own head) |
| A new filter type | a `ListFilter` variant, a `filterKinds` entry (shared) and a `filterUis` entry |
| Saved views; a widget reading one | `useViewTabs`, `ViewMenu`, `useViews`; `useSavedViews` with `resolveListState`, no URL hook |
| A new bulk action | a `BulkAction` in `lists/bulk/registry.ts`; `BulkBar` names none |
| Editing an Option list or Colors; deleting an option in use; the Built-In section | `OptionListEditor`, `ListSheet`, `NewListDialog`; `useOptionListDraft` with `DraftDeleteDialog`; `FixedListsSection` |
| A record type's fields and a field's settings | `FieldRows` and the field sheets in `custom-fields/` |

## Planned

- Built once by the issue named, then given a row: #28 generic link display; #68 Dashboard Widget base; #29 Calendar component.
