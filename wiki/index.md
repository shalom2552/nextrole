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
| [glossary](glossary.md) | current | naming anything in the domain, or reading/writing product docs |
| [ui](ui.md) | current | building, reviewing or briefing any UI work, or writing UI text |
| [ui-catalog](ui-catalog.md) | current | building or refactoring UI; creating a reusable component or token |
| [decisions](decisions.md) | history | changing the domain model or a settled design choice |
| [tech-debt](tech-debt.md) | current | before a change near a listed shortcut; when paying one off |
| [bugs](bugs.md) | history | a test or the app fails in a way that may have happened before |
| [gotchas](gotchas.md) | current | a library, tool or generated file behaves unexpectedly; before working around one |

## Open

- Contacts list filter by kind waits for #14 (list toolkit).
- Phase 1 per-entity fields live in the Phase 1 issues. Phases 2 to 5 data models open (#27, #39, #45, #49).
- Color dots: `ColorInput` and PalettePicker should share one dot-trigger. Their swatches and `OptionListRows` `icon-sm` buttons sit about 28px apart, so a later sibling's 44px `::after` tap area (`--spacing-button-hit`, `index.css`) may cover an earlier one; a phone check passed on 2026-11-14, no browser check yet.
- Option list drag handle sits at the row's left (picked for convention, round 4k6b); the user's design-parity ask of 2026-11-12 was the right. Keep left or move?
- Chrome Android keyboard buttons (key, card, address): `LineInput` one-row textarea is a workaround (2026-11-13, 05adaf5), losing native url, email and number checks; decimal number and date still show them; picker search moved to it on 2026-11-14 (f9dbe06). Replace it if a native opt-out appears (`docs/agents/research/chrome-autofill.md`). Confirmed on Android on 2026-11-13: the workaround hides the buttons. (user)
- What counts as a "significant" choice needing approval? Proposed: new dependency, new module boundary, data model change, new pattern or convention.
- Journal labels are built before the write takes its locks (`journal.record` takes a string), so a label can name a stale value; needs a label callback.
- `ResponsiveDialog` closing returns focus to `body`, not the trigger (all dialogs; 2026-11-14).
- Android Chrome, not reproduced in emulation, skipped by the user (2026-11-14): pull-to-refresh lost after a dialog or menu closes (guess: `react-remove-scroll` leaves `overscroll-behavior`; needs a `chrome://inspect` look at `body` once it breaks); in the picker sheet with the keyboard up, the first swipe on the list does not scroll.
- Light theme (#71) not checked: light `--faint` contrast, and dark `--faint` on hover overlays (about 3.4 to 4.1:1, `lib/contrast.test.ts` covers surfaces only).
