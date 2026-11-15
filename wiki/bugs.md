# Bugs

_Kind: history._

## B1 Api test run reports "terminating connection due to administrator command" as an unhandled error
Date: 2026-11-11 · Status: fixed
- Cause: pg-pool's `end()` resolves before its clients' sockets close; `DROP DATABASE ... WITH (FORCE)` in test teardown then killed a client mid-close, and the pool had no error listener.
- Fix: `drop()` in `apps/api/src/db/test-database.ts` waits for the database's connections to go before dropping.

## B2 Cancel on the new record page cannot be clicked, so there is no way back out
Date: 2026-11-11 · Status: fixed
- Cause: the page reused the edit-in-place card footer, whose Cancel only resets edits and is disabled until there are some.
- Fix: `EntityFormCard` takes `onCancel`, which replaces the reset and keeps Cancel enabled (`CardSaveFooter` `cancelEnabled`); `EntityNewPage` passes one that goes to the list, so `UnsavedChangesGuard` asks first when something was typed.

## B3 Save on the new record page leaves you on a form
Date: 2026-11-11 · Status: fixed
- Cause: Save opened the new record's page, which is the same Details card, so it looked like the form had stayed.
- Fix: Save goes to the list (user), with `ignoreBlocker` since the edits are saved (`apps/web/src/entities/EntityNewPage.tsx`). jsdom tests passed either way; checked in Chromium and WebKit at desktop and phone sizes.

## B4 On a phone, each option's Delete icon on the Lists page drops to a line of its own
Date: 2026-11-11 · Status: fixed
- Cause: the option row wraps, and the name input kept a 160 px basis (`basis-40`), so below about 400 px the row overflowed and the last button wrapped.
- Fix: extras and the Delete or Keep button wrap together as one right-aligned group below the name, which keeps a minimum width; the "Deleted on save" or "Moves ..." note takes its own line below the row (`OptionRow`, `apps/web/src/option-lists/OptionListEditor.tsx`). Checked in a browser from 280 px to desktop.

## B5 From `md` with the sidebar open, a wide list scrolls the whole page sideways under the sidebar
Date: 2026-11-12 · Status: fixed
- Cause: `SidebarInset` is a flex child, so its minimum width followed its content: the table's column-sum `minWidth` (decisions D35). The panel grew past the viewport, the document scrolled sideways, the first column slid under the fixed sidebar and the sticky page bar painted over the sidebar's top.
- Fix: the app shell passes `min-w-0` to `SidebarInset` (`apps/web/src/shell/AppShell.tsx`), so the table scrolls in its own frame. Checked in Chromium at 800 px on the Organizations list; the panel's own scroll also zeroes the minimum from `md`, `min-w-0` keeps it explicit.

## B6 Dragging an Option list row moves it sideways too, scrolling the list's frame
Date: 2026-11-12 · Status: fixed
- Cause: dnd-kit's `DndContext` follows the pointer on both axes; `verticalListSortingStrategy` only lays out the other rows. A row dragged right grew the `overflow-x-auto` frame (scroll width 506 vs 356 px at 420 px wide), so a scrollbar appeared and the rows shifted.
- Fix: an inline modifier on the `DndContext` zeroes the transform's `x` (`verticalOnly`, `apps/web/src/option-lists/OptionListRows.tsx`). Checked in Chromium at 420 and 1280 px with a diagonal pointer drag.

## B7 An email address in a Contact method shows an open-link button
Date: 2026-11-14 · Status: fixed
- Cause: `webAddress` adds `https://` to a value with no scheme, and the URL parser reads `jane@example.com` as login `jane` on host `example.com`, so it passed as a web address.
- Fix: `webAddress` rejects an address with a username or password (`packages/shared/src/fields/values.ts`), so it no longer reads emails as links. Test in `values.test.ts`.

## B8 A deleted user list's sheet closed late, and could close a list opened after it
Date: 2026-11-16 · Status: fixed
- Cause: `useDeleteList` refetched the deleted list's options. That GET answers 404 and TanStack Query retries it, so the delete's `mutateAsync` resolved about a second later and its `onClose` navigated away from whatever was open by then. In tests it leaked into the next test through the shared `window.history` and failed `ListsIndex.test.tsx` at random.
- Fix: the delete refetches only the user lists (`apps/web/src/option-lists/api.ts`); an undo refetches everything anyway. The ListsIndex delete test checks no option read follows.

## B9 A server error showed the SQL and its values in the toast
Date: 2026-11-16 · Status: fixed
- Cause: the api had no error handler, so Fastify's default sent each unexpected error's message, and a Drizzle error's message is the failed query with its parameters. The web shows the api's `message`.
- Fix: `answerErrors` (`apps/api/src/errors.ts`) logs a 5xx and sends a plain sentence; Fastify's own 4xx keep their words; unknown routes answer `{ message }` too.

## B10 A pasted NUL character in any text made the save fail with a server error
Date: 2026-11-16 · Status: fixed
- Cause: Postgres refuses U+0000 in `text` and `jsonb`, and the shared parsers passed it through (text values, rich text, option names, list titles, field names, link names, the search term).
- Fix: `cleanText` and `withoutNul` (`packages/shared/src/parse.ts`) drop it wherever text is trimmed; `parseRichText` drops it from every string in the document. Tests next to each parser and route.

## B11 Search answered a server error when a query parameter repeated
Date: 2026-11-16 · Status: fixed
- Cause: Fastify reads `?q=a&q=b` as a list, and the search route called string methods on it.
- Fix: each route's query parameters are declared as single strings in its Fastify schema (`queryOf`, `apps/api/src/query.ts`), so a repeat is a 400 naming the parameter (`schemaErrorFormatter`, `apps/api/src/errors.ts`).

## B12 After an undo in another tab, a record showed a deleted option, and saving it back failed
Date: 2026-11-16 · Status: fixed
- Cause: custom list values are option ids in the record's `custom` JSONB, which no foreign key covers. Undoing an older edit by id after the option was deleted put its id back, and reads returned single picks as stored.
- Fix: reads keep only ids the list still has, single and several (`readCustomOptions`, `apps/api/src/entities/store.ts`), as they already did for relations.

## B13 Undo first stepped back over an edit that changed nothing
Date: 2026-11-16 · Status: fixed
- Cause: record, link, settings, field and list updates always set `updated_at`, so the journal kept a change for a save of the values already stored (a toast "Edited ..." for nothing, and a second Ctrl+Z to reach the real last change).
- Fix: `updateChanged` (`apps/api/src/db/update.ts`) writes only when a value differs from the row, compared in the UPDATE itself; those stores use it, so a no-op save answers `change: null` and keeps `updatedAt`.

## B14 Editing a record's built-in option while another tab saved that list could deadlock into a server error
Date: 2026-11-16 · Status: fixed
- Cause: a record edit locked its row first and took the option's key share only in the UPDATE's foreign key check; an option save holds every option, then updates the records it moves. Each waited on the other until Postgres aborted one (40P01). Found by reading the lock order; the test reproduces it.
- Fix: record writes hold every picked option, built-in or custom, before their row (`holdOptions`, `apps/api/src/option-lists/parts.ts`), so an edit waits for the save instead.

## B15 A write waiting over 5 seconds failed with a server error and left its query running
Date: 2026-11-16 · Status: fixed
- Cause: the pool's `query_timeout` only stops pg waiting for the answer; the statement keeps running in Postgres with its locks, and the rollback queues behind it. Found by reading pg's client; the test reproduces it.
- Fix: the pool sets Postgres's own `statement_timeout` (`apps/api/src/db/database.ts`), which cancels the statement, and `answerErrors` answers a cancel, lock timeout, deadlock or serialization failure with 503 "busy, try again" (`busyErrors`, `apps/api/src/db/errors.ts`).

## B16 Saving a list while another tab deleted a Palette color it used gave a server error, or a deadlock
Date: 2026-11-16 · Status: fixed
- Cause: an option save and quick-add read the Palette without locking it, so a color deleted meanwhile failed the foreign key (23503, unmapped); and a list save locked its own options before the Palette, the reverse of a Palette save, so the two could deadlock.
- Fix: they hold the Palette `FOR KEY SHARE`, before the list's options (`paletteIds` and `save` in `apps/api/src/option-lists/store.ts`), so the 409 "color was deleted" check is the only refusal.

## B17 A link naming a Role deleted meanwhile said a record was deleted
Date: 2026-11-16 · Status: fixed
- Cause: the link routes read every foreign key failure as a deleted Contact or Organization, the Role's included; and a link edit locked its row before the Role, the same deadlock as B14.
- Fix: link writes hold the Role first (`holdRole`, `apps/api/src/links/contact-organizations/store.ts`) and refuse with the record routes' "option was deleted" message, which `OptionGone` now carries.

## B18 Any web page open on a tailnet device could undo the user's last change
Date: 2026-11-16 · Status: fixed
- Cause: undo and redo are bodyless POSTs, which a cross-site page can send with no preflight (a no-cors fetch or a form), and the api checked no origin.
- Fix: `secure` (`apps/api/src/security.ts`) refuses writes whose `Sec-Fetch-Site` is another site, takes JSON bodies only, and sets helmet's headers; the Vite server sends `frame-ancestors 'none'` and a same-origin referrer policy (`apps/web/vite.config.ts`). Found by audit, not seen in use.
