# UI catalog

_Kind: current. Cap: 80 lines._

Every reusable UI piece and design token, with where it lives, so screens reuse instead of re-implement and one change restyles the whole app. (user)

## Rules

- Before building UI, check this page and use a listed piece if one fits; before building or restyling a screen, look at the design reference (`docs/design/README.md`); you may improve on it. (user)
- Every text input takes its native attributes (type, inputmode, autocomplete, autocapitalize, autocorrect, spellcheck, enterkeyhint) from its kind's entry in `nativeInput` (`apps/web/src/components/native-input.ts`), never per field or per platform. Autofill is off: no field holds the user's own details. Each also gets a scoped `name` from `inputName` and a real label, because Chrome ignores autocomplete=off as a type hint and guesses from name, id, label and placeholder. Android's keyboard-accessory buttons (key, card, address) ignore attributes and show on every plain text input, with no web-side switch. Workaround as of 2026-11-13 (05adaf5): single-line text, url, email, phone and integer fields are `LineInput`, a one-row textarea, which Chrome skips (981bcde added integer); decimal number, date and picker search stay inputs. No made-up tokens or readonly tricks (`docs/agents/research/chrome-autofill.md`, index Open). (user)
- Existing decisions stay until the user approves changing them, even where the design reference differs. (user)
- A screen composes catalog pieces; it never styles a one-off copy of a dialog, button, picker or list. (user)
- A new reusable piece gets a row here in the same change that creates it; a removed one loses its row. (user)
- Every visual value comes from a named token, never a literal in a component: colors, radius, fonts, type scale, spacing, padding, and the sizes that define the look (bars, rails, dots, hit areas, input widths). One token change restyles every place that uses it. User-facing colors (Stages, Tags, options) come from the Palette (decisions D13), not tokens. (user)
- Dark and light mode, dark by default. (user)
- The accent (`--primary`: primary buttons, the app mark, focus rings) is white by default, not the design reference's purple; the user picks it from 8 presets in Settings > Appearance (2026-11-13). (user)
- Density follows the design reference (decisions D54). (user)
- Icons take their stroke from `--stroke-icon` and keyboard focus is one outline (`index.css`, unlayered, over the generated ring); inputs, text areas and select boxes keep the border-and-tint focus. Do not set either per piece. `--stroke-icon` is a plain variable read by CSS rules, not a Tailwind class, so it stays out of the merger lists in `lib/utils.ts`.
- Page width comes from the page's kind, the `layout` of `Page`: `collection` (lists, boards, calendars, Dashboard) is wide, `record` fits two field columns, `config` (Fields & lists, Settings) is a `PageNav` rail beside a raised panel holding the sections, the rail above it when the main panel is narrow (decisions D56). Below `lg` the others are one column (decisions D39). (user)
- Text stays lean: pages, sections and cards carry a title only (Fields & lists tabs add one short description under the section title, decisions D63); help text sits once, on the field or setting it explains, and only when its label is not enough (decisions D44). (user)
- Rows never wrap: table rows, stacked list rows and editor rows are one line of one height. Text truncates (full value on hover), option lists collapse to "+N" (`OverflowList`), a hint repeated per row becomes a column header shown once. Widths come from the column, never the content. (user)
- shadcn primitives are added by CLI only (docs/agents/development.md "UI"); app-level pieces wrap them under `apps/web/src/components/`.

## Tokens

| What | Where |
| --- | --- |
| Colors, radius, fonts (CSS variables) | `apps/web/src/index.css` |
| Type roles, spacing steps, sizes, opacities; the `row-idle` variant fades a `data-row` element's actions, `row-rest` hides them until hover or focus (a tap on touch); one height for every value edited in place (`--spacing-choice`) and one for form controls (`--spacing-input`, the picker box too); the sidebar's and `PageNav`'s items share `--spacing-nav-item` and keep their weight when current; the safe-area insets `--spacing-safe-top`, `-bottom`, `-left` and `-right` (`viewport-fit=cover` in `index.html`; the shell and tab bar pad all four); adding a token: docs/agents/development.md "UI"; tokens a generated piece must match: [tech-debt](tech-debt.md) | `apps/web/src/index.css`: `@theme static` holds the app's tokens (decisions D45); the plain `@theme` re-tunes Tailwind's `text-xs`, `text-sm` and shadows (decisions D54) |
| Theme (dark only today) | `apps/web/index.html` |

## Primitives (shadcn, generated)

| Piece | Where | Use for |
| --- | --- | --- |
| AlertDialog | `apps/web/src/components/ui/alert-dialog.tsx` | confirmations that need an answer |
| Button, Toggle, Checkbox, Switch | `apps/web/src/components/ui/` | every button and icon button; on/off buttons in a toolbar; yes/no fields in forms; on/off settings |
| Card, Separator, Skeleton | `apps/web/src/components/ui/` | grouped content with header and footer (a 1px inner border, not the generated ring: `index.css`); dividers; loading placeholders |
| Command, Popover | `apps/web/src/components/ui/` | searchable lists inside pickers (cmdk); floating panels anchored to a trigger |
| Dialog, Drawer | `apps/web/src/components/ui/` | only inside ResponsiveDialog; Drawer also holds the phone's More sheet |
| DropdownMenu, ContextMenu | `apps/web/src/components/ui/` | menus of actions (the `Actions` more menu); a row's menu on long press or right click (option rows) |
| Field | `apps/web/src/components/ui/field.tsx` | form fields: label, description, error, field sets |
| Input, Textarea, Select, Label, InputGroup | `apps/web/src/components/ui/` | text entry; one of fixed choices; labels outside a Field; inputs with a unit or button attached. Not for the app's own one-line text, url, email and phone fields: those use `LineInput` (`apps/web/src/components/LineInput.tsx`), a one-row textarea, because Chrome Android shows key, card and address buttons on every `<input>` and skips textareas (as of 2026-11-13). Number, date and the cmdk search stay `<input>`. It cannot wrap, so a long url clips at the box edge with no ellipsis (the user chose scrolling over one); the native url and email checks are gone with the `type`. Its fill, ring and inline-field look are bound in `index.css` on `data-slot="line-input"` beside `input`; a new slot must join those lists |
| Sidebar, Sheet, Breadcrumb | `apps/web/src/components/ui/` | app navigation only; the Sidebar from `md` (PhoneNav below); Breadcrumb only inside Page's bar |
| Sonner (Toaster) | `apps/web/src/components/ui/sonner.tsx` | toasts; mounted once by UndoProvider, which sets placement, count, durations and the look (unstyled, token classes); centering and icon colors in `index.css` |
| Table, Tooltip | `apps/web/src/components/ui/` | only inside DataTable; labels on icon buttons and an option list extra's help, which also opens on tap |

## App pieces

| Piece | Where | Use for |
| --- | --- | --- |
| AppShell, PhoneNav | `apps/web/src/shell/` | the app frame and nav only, both from one `Nav` (`nav.ts`), at the level `useShellLevel` gives (decisions D61): below `md` PhoneNav, a bottom tab bar of the `phoneTab` entries plus a More sheet with the rest (decisions D58); from `md` the sidebar, an icon rail until `lg`, and the content as an inset panel that scrolls itself (marked by `pageScrollerProps` so the router resets its scroll too, decisions D46) and is the `main` container (`@container/main`) pages lay out by |
| Actions | `apps/web/src/components/Actions.tsx` | every row of buttons (page bar, card header, record header): typed list; bordered icon buttons, red when destructive, `primary` filled with its label; overflow menu, where `inMenu` actions always sit (decisions D37, D42) |
| InlineField | `apps/web/src/components/InlineField.tsx` | every value edited in place (decisions D59): any control inside reads as plain text until pointed at or focused (look bound in `index.css`), saves on Enter or leaving it (`saveOn="change"`: at once), Escape reverts, the error (its own, else the `error` prop) shows at the field; setting kinds pick `saveOnByKind` |
| DataTable | `apps/web/src/components/DataTable.tsx` | every list of records, edge to edge with its own side padding (a `collection` page is unpadded): table from `md` (columns fit, decisions D43), stacked rows below (title and one column under it; at the right the columns flagged `fact`, up to two, else the next column); a click anywhere on a row opens it; toolbar slot for the list toolkit (decisions D35) |
| Entity pages | `apps/web/src/entities/` | every entity type's list, new and record pages, create dialog and Delete; generic, never per type (decisions D32); `EntityRecordView` puts each field where `recordPage` places it (`record-page.ts`) through `EntityInlineField` (decisions D59, D60); the new page is that view as a `useEntityDraft` draft, Save and Cancel in the header (decisions D34); the create dialog's form is `EntityFields` |
| Field kind parts | `apps/web/src/entities/fields/kinds.ts` | each kind's `Control` (forms and in place), `saveOn` in place, list `Cell` and column `minWidth`, `placeholder` (URL, email only), `wide`; URL, email and phone controls put their open button after the box (inside it on phones, user's pick); a set date or date-time has a ghost clear button after it (tooltip "Clear"), which saves at once, also in place (`onCommit`); a URL cell shows `UrlLink` (host, icon, full URL in `title`); add a kind here |
| OptionBadge, ColorDot | `apps/web/src/option-lists/OptionBadge.tsx` | showing an option (a pill tinted with its color; with no color, a neutral chip such as "+N" or any option of a list with its color off, decisions D62) or a Palette color anywhere; the hex comes from `useOptionHex` (`colors.ts`) |
| OptionListEditor, OptionListDialogView | `apps/web/src/option-lists/OptionListEditor.tsx` | editing any Option list or the Palette: card on the Fields & lists page (its header: title, the list's hint (decisions D44), and for a Palette-colored list its "Color" switch (decisions D62, `TitledCard` `control`)), view in a dialog; both on `useOptionListDraft` (each edit saves at once, in turn) and `OptionListRows` (rows on `InlineField`, a badge preview, the move handle at the row's far left, delete last, the add input, delete on hover (always shown, dimmed, on touch), a row menu; decisions D59; a Palette color shows as a `ColorDot`, never its hex) |
| OptionPicker | `apps/web/src/option-lists/OptionPicker.tsx` | every option field: a box naming the choices (in place it reads as its value, `index.css`), a menu of plain option names with the check on the right (a single picker leads with a faint "None" that clears it, hidden while searching), a "Search or create" field on top only for 7+ options, an "Edit list" row under a divider always (pushed in a dialog, else its own); the menu follows its box between `--spacing-picker-menu` and `--spacing-picker-menu-max` wide, its list scrolls after seven and a half rows (`--spacing-picker-list`), long names ellipsize, kept off the screen edge by the page padding; below `md` and outside a dialog the menu is a bottom sheet (a `ResponsiveDialog` titled by the field's label, `--spacing-picker-item-phone` rows, Edit list pushes the editor onto it), inside a dialog it stays a popover with those rows (decisions D13, D29, D38) |
| OverflowList | `apps/web/src/components/OverflowList.tsx` | items on one line: as many as fit, then a "+N" marker |
| Page, PageSection | `apps/web/src/components/Page.tsx` | every full page: `layout`, top bar (padded by the top safe-area inset) with title, or a back arrow and a breadcrumb `parent > title` when given a `parent` (decisions D53), typed `actions` (laid out by Actions); sections with a title only |
| RecordLayout | `apps/web/src/components/RecordLayout.tsx` | every record's page (decisions D60): header (icon tile as tall as name plus facts line, `actions` at its top right; `RecordFact` labels for assistive tech only, `typed` facts quieter), notes, the fields card (`RecordProperties`: a small label, as many columns as fit; `RecordProperty`: label left, value right; tighter padding and label column on phones), a `related` slot for related cards; name and facts look bound in `index.css` |
| TitledCard | `apps/web/src/components/TitledCard.tsx` | every card with a title: header bar (title, optional hint after it, optional actions) ruled off from the content, optional footer, `flush` content for rows ruled edge to edge; a region named by its title |
| PageNav | `apps/web/src/components/PageNav.tsx` | a page's own nav of sub-routes, one section per view (Fields & lists tabs, Settings sections from `settingsLayout`; the bare path opens the first), each item with an optional icon: a rail once the main panel is `rail-beside` wide (container query), else a sideways bar; on config pages it sticks under the page bar while the page scrolls as a whole; the panel is at least the main panel's height and capped at `--spacing-panel` (decisions D56) |
| PalettePicker | `apps/web/src/option-lists/PalettePicker.tsx` | every color choice |
| PlaceholderPage | `apps/web/src/shell/PlaceholderPage.tsx` | pages not built yet |
| ResponsiveDialog | `apps/web/src/components/ResponsiveDialog.tsx` | every dialog but confirmations: a modal hung near the top from `md`, bottom drawer below (padded by the bottom inset), view stack (decisions D38) |
| RichTextEditor | `apps/web/src/components/rich-text/` | every rich-text field (notes): editor with toolbar in `RichTextFrame`, 16px below `md` so phones do not zoom; inside an `InlineField` the toolbar shows under the text only while focused (bound in `index.css`) |
| SettingsRows | `apps/web/src/settings/SettingsRows.tsx` | a Settings section's settings as rows ruled edge to edge in one card, padded like option rows (name and hint left, control right, side by side on phones too, except kinds `layoutByKind` stacks, whose wide control goes under the name below `rail-beside`); by kind (`controlByKind`, `saveOnByKind`, `layoutByKind` in `settings/controls/controls.ts`), each on `InlineField` and saved alone (decisions D59) |
| SwatchControl | `apps/web/src/settings/controls/SwatchControl.tsx` | a swatch setting (the accent): a radio group of color dots, each in its color for the current theme (`swatchColor` in `settings/accent.ts`, also what applies the chosen accent), the chosen one ringed |
| Undo toast | `apps/web/src/undo/undo.tsx` | every write: `useUndoableMutation` shows one toast, with Undo only when `undoable` (decisions D57); `UndoProvider` binds Ctrl+Z and Ctrl+Shift+Z (redo, decisions D24) |
| UnsavedChangesGuard, DiscardChangesDialog | `apps/web/src/components/` | any form with a Save: asks before leaving the page with edits; asking before unsaved edits are dropped |
| ConfirmDialog | `apps/web/src/components/ConfirmDialog.tsx` | every confirmation, hung near the top from `md`, centered on phones: an icon by `purpose` (trash to delete, warning to discard), title, body, red confirm label, cancel, optional extra content (DiscardChangesDialog, record Delete always, option Delete when in use) |

## Planned shared pieces

Built once by the issue named, then reused everywhere. When one lands, give it a row under "App pieces" and drop it here.

- #65 @mention completion in RichTextEditor; #12 relation picker and shared record search; #28 generic link display; #13 to #15 list toolkit (search, sort, filter, group, saved views, view switch) in DataTable's toolbar; #20 Kanban view; #68 Dashboard Widget base; #29 Calendar component.
