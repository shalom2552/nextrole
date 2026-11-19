# Wiki index

_Kind: current. Cap: 60 lines._

Single-user, self-hosted workspace for running a job search end to end: pipeline, network, documents and the week's plan in one place. (user)

Read the pages whose "Read when" matches your task, and only those. On history pages, list the headings first (`grep -n '^## ' <page>`) and read the entries you need. Lines orient you; before a change depends on one, confirm it in the source. Read [rules](rules.md) before writing.

## Sources

| What | Where |
| --- | --- |
| Intent, requirements, decisions | the user |
| Product direction: goals, non-goals, concepts, phases, open questions | [docs/vision.md](../docs/vision.md) |
| Progress by phase and ticket | [docs/roadmap.md](../docs/roadmap.md) |
| Look, feel and behavior of every screen (match its look for every piece we build) (user) | [docs/design/](../docs/design/README.md) |

## Pages

| Page | Kind | Read when |
| --- | --- | --- |
| [rules](rules.md) | current | before your first wiki write in a session |
| [writing](writing.md) | current | before your first wiki write in a session, after rules |
| [log](log.md) | history | you need what happened when |
| [engineering](engineering.md) | current | before planning, writing or reviewing code |
| [speed](speed.md) | current | adding or changing a list, a route, a write, a query hook or a dependency |
| [glossary](glossary.md) | current | naming anything in the domain, or reading/writing product docs |
| [ui](ui.md) | current | building, reviewing or briefing any UI work, or writing UI text |
| [ui-catalog](ui-catalog.md) | current | building or refactoring UI; creating a reusable component or token |
| [decisions](decisions.md) | history | changing the domain model or a settled design choice |
| [tech-debt](tech-debt.md) | current | before a change near a listed shortcut; when paying one off |
| [bugs](bugs.md) | history | a test or the app fails in a way that may have happened before |
| [gotchas](gotchas.md) | current | a library, tool or generated file behaves unexpectedly; before working around one |

## Open

- Number filter conditions read Under, Over, Equals, Between; issue #14 says "less than, more than" and a reviewer would say "Is" for Equals. Waits for the user's word (`apps/web/src/lists/filter-editors/NumberFilter.tsx`). Also open: the view name error says what to do (`viewNameTakenAtField`), the list and field "name exists" errors only what is wrong; even them out or not.
- Color dots: `ColorInput` and PalettePicker should share one dot-trigger. Their swatches and `OptionListRows` `icon-sm` buttons sit about 28px apart, so a later sibling's 44px `::after` tap area (`--spacing-button-hit`, `index.css`) may cover an earlier one; a phone check passed on 2026-11-14, no browser check yet. Option list drag handle sits at the row's left (picked for convention, round 4k6b); the user's design-parity ask of 2026-11-12 was the right. Keep left or move?
- Api: `journal.record` takes a label callback run after the write (only Stage history uses it); every other route still passes a string built before its locks, so a label can name a stale value; move them over. Two tabs: a save of a whole value (notes, an option list) overwrites what the other tab saved since; needs a version check.
- Web data: offline on a phone, a record last viewed over 5 minutes ago does not open: TanStack's default `gcTime` dropped it (`api/query-client.ts`); a longer one would keep recent records readable. A page's crash Retry only resets the error boundary (`PageError`, `shell/RouteError.tsx`); when cached data caused the crash it crashes again. Needs the page's queries reset too.
- Light theme (#71) not checked: light `--faint` contrast, and dark `--faint` on hover overlays (about 3.4 to 4.1:1, `lib/contrast.test.ts` covers surfaces only). The list toolkit (#13, #14, #15) was also not checked on iOS Safari, a real phone keyboard (the iOS decimal keypad has no minus key), a real screen reader, swipe to dismiss, the native date picker's popup colors, the light theme or long custom field labels; the group band's dot has only been seen in tests, since no field picks a colored list yet. Stages and Built-in (#16) were checked at 360, 412 and 1440 only: not the light theme, iOS Safari or a real screen reader. Saved views were also not checked against a real api outage. Android Chrome, not reproduced in emulation, skipped by the user (2026-11-14): pull-to-refresh lost after a dialog or menu closes (guess: `react-remove-scroll` leaves `overscroll-behavior`; needs a `chrome://inspect` look at `body` once it breaks); in the picker sheet with the keyboard up, the first swipe on the list does not scroll.
- #17 questions for the user: Undo after a delete does not reopen the record; the Stage filter is not grouped by category; the breadcrumb link is 20px tall on phones, app-wide. #67: adding a person opens the edit sheet each time (one extra dismiss when no role is wanted); on a phone the role picker opens as a popover over the sheet, not a pushed sheet view. #19: grace also replaces an entry added by hand minutes ago (the same "changed again within the time" rule, left as is); two entries in a row with the same Stage are allowed (refusing needs merge rules on delete); on a phone the Stage picker in the history sheets opens as a popover over the sheet, like #67's role picker (needs a rework of the dialog stack and `PickerSurface`); Back closes it first.
- #18 questions for the user: in the phone Applications list a long Organization name squeezes a short Stage text ("Applied" to 27px at 360); a floor would bend "give way in proportion" (`DataTable`; `LinkedRecordRow` already has one). The delete confirm says "removed from N records" for records that are kept and only lose a reference. Phone list rows show the first three values, so sorting or filtering by a later field (Work mode, Source) changes rows with no visible reason. Creating a record from a picker saves it at once, so cancelling the New page leaves it behind. Relation fields still cannot be filtered or grouped (Referred by is not in the Filter menu; `listKinds.relation`). `docs/vision.md`'s diagram still draws Source as its own thing with referrer links, while the app holds them as custom fields (D68); the user owns vision.md.
- #90 questions for the user (starter fields): a record header and phone list rows cannot show a custom field (a Contact's Role under the name, Website on an Organization; the design does, and it is what the #18 phone-row question also touches; `recordPage.facts` takes built-in keys only, `DataTable` subtitle); the user floated custom fields in the main column instead of the side panel (2026-11-19, unsure; a per-field setting, only desktop gains); Industries default general, or tech-weighted; a date-time value is still cut off at 1440 in Details while hovered or focused (the picker icon needs 9px more, a wider panel would fix it); an unchecked checkbox shows the empty dash in tables; the `installed_starter_fields` table awaits the user's word (D68).
- Settings and Fields & lists redesign (2026-11-18), for the user: long Stage names still cut at 360 on the Stages tab (the fixes, dropping the phone count or moving Category under the name, each undo something settled); "New list" text sits right of the list names' edge (Lists rows have no leading icon); old `/settings/appearance` and `/settings/preferences` show not found; Fields rows have no column headers; accent and Stage colors use two pickers, not one. Chosen, the design differs (ui "Config pages"): group titles above the card, no counts in the list sheet, no lock on Built-in rows, Fields tabs 6px above the card. Role as a list (2026-11-19): at 360 an option delete dialog's Replacement menu opens upward over the dialog's title when there is no room below; the breadcrumb names an Application by Organization alone while the tab title adds the Role; the Roles list now mixes Contact roles (Recruiter, Founder) with kinds of job and the migrated posting titles, so grouping by Role shows a band per title until the user merges or deletes them.

- #73 questions for the user (bulk actions, all chosen by the coordinator 2026-11-19): bulk delete always asks even when nothing else goes (the issue says "Delete confirms"; ui "Confirm dialogs" says no dialog then); a search or filter that hides picked rows drops them for good; from a deep row the bar is many Shift+Tab presses away; the confirm reads "Their 1 application will be deleted too."; `available(type)` cannot hide an action per selection (#76 Restore will need it; `lists/bulk/registry.ts`).
