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

## B19 Offline, a page showed its loading skeleton forever and a save never ended
Date: 2026-11-16 · Status: fixed
- Cause: TanStack Query's default `networkMode: "online"` pauses every query and mutation while the browser is offline, so they stayed pending with no error; the app is a PWA and opens offline.
- Fix: `createQueryClient` (`apps/web/src/api/query-client.ts`) runs requests in any network state, so they fail into the error states, and refetches on reconnect (commit `30e09ce`).

## B20 A failed request showed "Failed to fetch" or "Request failed (502)."
Date: 2026-11-16 · Status: fixed
- Cause: `apiRequest` let the browser's fetch error through and built a status-code message for answers with no api body; `errorMessage` showed any error's text.
- Fix: `apiRequest` (`apps/web/src/api/client.ts`) turns no answer, a timeout and a gateway page into plain sentences, keeps the api's `{ message, errors }`, and gives every request a timeout; `errorMessage` shows only `ApiError` text (commit `30491ff`).

## B21 A failed read showed its skeleton for about 7 seconds
Date: 2026-11-16 · Status: fixed
- Cause: the default `retry: 3` retried every failure, refusals and 500s included.
- Fix: `shouldRetry` (`apps/web/src/api/query-client.ts`) retries only transient failures (no answer, 502 to 504, 408, 429), twice, and never offline (commit `30e09ce`).

## B22 A page that threw while rendering showed the router's unstyled "Something went wrong!"
Date: 2026-11-16 · Status: fixed
- Cause: no `errorComponent` on the router, so TanStack Router's default box showed; a throw in the shell blanked the app.
- Fix: `PageError` inside the shell and `AppError` for the shell itself (`apps/web/src/shell/RouteError.tsx`), both with Retry (commit `0ab1bb3`).

## B23 Deleting a field, or removing a link from its dialog, failed without a word
Date: 2026-11-16 · Status: fixed
- Cause: the field delete swallowed its error (`.catch(() => {})`); the link removal passed `onError` to `mutate`, and TanStack Query skips per-call callbacks once the component that called it has unmounted (its dialog had closed).
- Fix: `errorToast` on `useUndoableMutation` (`apps/web/src/undo/undo.tsx`), set on the hooks whose callers do not wait (commit `84614d7`).

## B24 A picker offered to create a record or option while its search was loading or had failed
Date: 2026-11-16 · Status: fixed
- Cause: `useRecordSearch` counted a failed search as current, and `OptionPicker` read missing options as an empty list, so "No matches" and Create showed and could make a duplicate.
- Fix: `current` needs a success; `PickerLoading` and `PickerError` (`apps/web/src/components/picker/PickerMenu.tsx`) show instead, with no Create (commit `147da26`).

## B25 An invalid typed value vanished on leaving the field, its reason only in a toast
Date: 2026-11-16 · Status: fixed
- Cause: `onReject` (commit `2d1c0be`) put a refused value back to the saved one, so a long URL with one typo had to be typed again.
- Fix: `InlineField` keeps the value, boxed and marked invalid with its reason linked under it, re-checks it as the user edits (`check`); the New page keeps it in its draft so Save refuses it, and the record page guard counts it as unsaved (commits `ecc7542`, `4ef36d0`).

## B26 Notes still being typed were lost on Back, a link or closing the tab
Date: 2026-11-16 · Status: fixed
- Cause: an in-place value saves on blur, and Back, a link tapped without blurring or a closed tab never blurs it; record pages had no unsaved-changes guard.
- Fix: every `InlineField` registers its draft with the page's `UnsavedChangesGuard` (`useUnsavedDraft`); record pages save drafts on leaving and when hidden, and ask only when one cannot be saved (commit `4ef36d0`).

## B27 A failed linked-records load read as "nothing linked", and Add could link a record twice
Date: 2026-11-16 · Status: fixed
- Cause: `LinkedRecordsSection` handled only loaded data, and the picker's exclude list was empty until then.
- Fix: a one-line `LoadError` with Retry, a skeleton while loading, and Add disabled until the links load (commit `ad40e0c`).

## B28 A list's address redirected to the Lists index when your lists failed to load
Date: 2026-11-16 · Status: fixed
- Cause: `ListsIndex` treated a user list's slug as unknown once the request was no longer pending, failed included, and showed no error.
- Fix: redirect only after the user lists loaded; a `LoadError` with Retry otherwise (commit `07e1252`).

## B29 A cross-site write from a browser that sends no fetch metadata reached the api
Date: 2026-11-16 · Status: fixed
- Cause: the cross-site guard let any write with no `Sec-Fetch-Site` through; older browsers and webviews send `Origin` but no fetch metadata.
- Fix: with no `Sec-Fetch-Site`, a write whose `Origin` host is not the request's `Host` is 403 (`apps/api/src/security.ts`, commit `7c17c4d`).

## B30 Deleting a record or an option failed on a custom value of the other shape
Date: 2026-11-16 · Status: fixed
- Cause: the strip and replace SQL chose the array or single form from the field's Allow multiple, and the array form fails on a lone id; reading a lone id under a several option field threw too. Only an out-of-order undo of that setting leaves one.
- Fix: `stripped` and `replaced` (`apps/api/src/custom-fields/values-sql.ts`) and `readCustomOptions` read each value's own shape (commit `f5ddaf4`).

## B31 The Fields page counted a field as filled on records that show it empty
Date: 2026-11-16 · Status: fixed
- Cause: the fill count counted any non-empty value, also an option or record id that is gone (left by an undo by id), which reads as empty.
- Fix: list and relation fields count only values that name an id that exists (`isFilled` with `knownIds`, `apps/api/src/custom-fields/store.ts`, commit `8568ebd`).

## B32 A refusal by one constraint could answer with the message meant for another
Date: 2026-11-16 · Status: fixed
- Cause: `refusingViolations` mapped by error code, so every foreign key or unique violation in a write got the one message its route wrote for that code (a Role gone would read "a record was deleted").
- Fix: it maps by constraint name, read from the table definitions (`foreignKeyName`, `apps/api/src/db/errors.ts`); any other violation stays a server error (commit `816141e`).

## B33 A failed background refresh swapped loaded rows for an error, and unmounted an option name being typed
Date: 2026-11-16 · Status: fixed
- Cause: under `networkMode: "always"` a refetch that fails sets the query's error and keeps its data; Fields, the list editor, Settings and the Lists index checked the error before the data. Offline, every return to the app did it.
- Fix: `Loaded` and `loadFailure` show data once there is any (`apps/web/src/components/LoadError.tsx`, `apps/web/src/api/query-client.ts`); the page bar says the data could not be refreshed (`RefreshFailed`, `apps/web/src/components/Page.tsx`; commit `22defb1`).

## B34 A value typed in a field, list or option name sheet was lost on Back
Date: 2026-11-16 · Status: fixed
- Cause: B26's guard was mounted by record pages only, and React fires no blur on unmount, so Back, swipe-back or a link while a sheet or another page held a draft dropped it. A tapped link does blur the field; B26's cause misnamed that case.
- Fix: one `UnsavedChangesGuard saveOnLeave` around the shell's outlet (`apps/web/src/shell/AppShell.tsx`); the New page nests its own; a dialog's typed text registers with it instead of a second guard (commit `cee17dc`).

## B35 An app opened offline did not reload by itself when the connection came back
Date: 2026-11-16 · Status: fixed
- Cause: TanStack's `onlineManager` starts online and only hears `online`/`offline` events, so the `online` event changed nothing; see gotchas for the reconnect default.
- Fix: `createQueryClient` sets the online state from `navigator.onLine` (commit `62f3b8e`).

## B36 Every write from a browser without fetch metadata was refused as cross-site
Date: 2026-11-16 · Status: fixed
- Cause: Vite's string proxy shorthand sets `changeOrigin`, so the api saw its own host, not the browser's, and the Origin check (B29) failed. Browsers send no fetch metadata to a page not on HTTPS or localhost (the `browser` service's `http://web:5173`), nor Safari before 16.4.
- Fix: the object form keeps `Host` (`apiProxy`, `apps/web/vite.config.ts`; commit `f404418`).

## B37 A save made as the app went to the background could die with the page
Date: 2026-11-16 · Status: fixed
- Cause: a plain fetch is cancelled when the page is frozen or closed right after `visibilitychange`.
- Fix: `apiRequest` sends writes with `keepalive` while the page's keepalive bodies stay under 60 KiB; a bigger write goes as a plain request (commit `235216a`).

## B38 A record's option read as empty ("Set kind") while its list loaded or after it failed
Date: 2026-11-16 · Status: fixed
- Cause: `OptionPicker` named the value from `list.data ?? []`.
- Fix: the trigger shows a loading bar, or that the list could not load (`PickerTrigger` `loading`; commit `3997e15`).

## B39 Pasting a very long note answered with Fastify's "Request body is too large"
Date: 2026-11-16 · Status: fixed
- Cause: rich text had no length cap, and `answerErrors` passed Fastify's own 4xx words through.
- Fix: `fieldTextLimits.richText` in the shared parser refuses it at the field; the api answers Fastify's refusals in plain words, 413 as too long (commit `2799e69`).

## B40 A field kept its red error after a save that timed out but had gone through
Date: 2026-11-16 · Status: fixed
- Cause: `InlineField` cleared its error only on an edit or a new save.
- Fix: a refetch bringing the draft's own value settles the draft and its error (commit `e9c5780`).

## B41 Closing a dialog or a confirm dropped keyboard focus to the page
Date: 2026-11-16 · Status: fixed
- Cause: Radix dialogs return focus only to their own `Trigger`; ours open from state (a menu item, a row, a page action), so there was none. A menu item that opened one was gone by then too.
- Fix: `useReturnFocus` (`apps/web/src/components/return-focus.ts`) keeps the recently focused elements as a dialog opens and returns to the newest still on the page (the menu or picker's button when the item that opened it is gone); `ConfirmDialog`, `ResponsiveDialog` (docked too) and the More sheet use it.

## B42 Undoing a record's option change while that list was saved could answer "busy" (deadlock)
Date: 2026-11-16 · Status: fixed
- Cause: undo locked the change's own rows, then its write took a key share on the option it named again; an option save holds its options, then moves the records off the ones it deletes.
- Fix: `holdTargets` in `apps/api/src/journal/journal.ts` takes what the rows will point at first, then the rows, parents first; test in `apps/api/src/entities/routes.test.ts`.

## B43 A value typed as the app went to the background was lost when the phone closed the page before its save landed
Date: 2026-11-16 · Status: fixed
- Cause: a save that cannot go as keepalive (notes past the 64 KiB budget, in UTF-8 bytes with TipTap markup) or that fails offline lived only in the page's memory.
- Fix: a record field keeps its typed value in `localStorage` while the page is hidden and saves it when the field shows again, or shows it unsaved if the value changed since (`apps/web/src/components/draft-copy.ts`, `copyKey` on `InlineField`). Completes B37.

## B44 After a save whose refetch failed, the old value came back on screen and the next save sent it back
Date: 2026-11-16 · Status: fixed
- Cause: writes only invalidated their queries, and a refetch that fails keeps the old data (`invalidateQueries` swallows the failure), so the option list editor built its next whole-list save on the list from before, and notes reset to the old document.
- Fix: `useUndoableMutation` requires `cache` (the write's answer into the cache) and `refetch`; a new link answers with both its records (`apps/web/src/api/cache.ts`).

## B45 After an undo whose refetch failed, screens kept showing what the undo took back
Date: 2026-11-16 · Status: fixed
- Cause: an undo answers no data, and the failed refetch kept the data from before it, which a later whole-list save could write back.
- Fix: after an undo, a query on screen whose refetch failed loads afresh and one off screen is dropped (`refetchAfterMove`, `apps/web/src/undo/undo.tsx`).

## B46 A record deleted elsewhere stayed on screen with "Couldn't refresh", and every edit failed at its field
Date: 2026-11-16 · Status: fixed
- Cause: the record page judged its own error and kept cached data whatever the failure.
- Fix: `loadFailure` counts a 404 as a failure whatever is cached (`isGone`, `apps/web/src/api/query-client.ts`), and the record page goes through it.

## B47 Failed loads read as empty: list counts "0", no "Mentioned in", only built-in fields, "Not used by any field", user lists missing from List, a silent mention search
Date: 2026-11-16 · Status: fixed
- Cause: each read `data ?? []` (or the type resolved with no custom fields) and ignored the error.
- Fix: each shows its failure with Retry through `Loaded` or `loadFailure`; a type's pages wait for its custom fields (`bothLoaded`, `useResolvedType`); `ChoiceField` `more` for choices still to come.

## B48 The page bar's "Offline" note might not be announced by screen readers
Date: 2026-11-16 · Status: fixed
- Cause: its `role="status"` region was `display: none` until its text came, and a live region that appears with its text is often skipped.
- Fix: the region stays in the page while empty; only its margin comes with the text (`PageStatus`, `apps/web/src/components/Page.tsx`).

## B49 Two large saves at once could fail as "Couldn't reach the server"
Date: 2026-11-16 · Status: fixed
- Cause: the keepalive budget was released once headers arrived, but the browser counts a keepalive body until the answer is read, so a second write could pass 64 KiB.
- Fix: `apiRequest` releases it after reading the body (`apps/web/src/api/client.ts`).

## B50 After a dialog closed, focus could jump to an unrelated text field and raise the phone keyboard
Date: 2026-11-16 · Status: fixed
- Cause: B41's fix returned focus to the newest recently focused element still on the page. A menu opened by pointer, a button clicked in Safari or an opener deleted while the dialog was open left none of the right ones in that list, so an older field (the Lists search, a record's name) got focus.
- Fix: `useReturnFocus` learns the opener from the press or key that opened the dialog, follows a menu or popover item to its trigger and a dialog inside a dialog to that one's opener, never picks a text field, and falls back to the main panel (`apps/web/src/components/return-focus.ts`).

## B51 An undo could put back a relation value naming a record deleted since
Date: 2026-11-16 · Status: fixed
- Cause: relation values live in `custom` with no foreign key, and undo held only foreign-key targets, so neither a delete before the undo nor one racing it was seen.
- Fix: `holdTargets` (`apps/api/src/journal/journal.ts`) also holds the records relation values name, from `Relations.named`, and refuses when one is gone.

## B52 An undo whose target was deleted since said "other records still point at it"
Date: 2026-11-16 · Status: fixed
- Cause: the restore failed on the foreign key, and that error meant only the reverse case (a row still referenced).
- Fix: `holdTargets` counts the targets it holds and refuses with "Something it points at was deleted since." before writing.

## B53 A value brought back from a closed page over a newer value was saved over it by leaving or hiding the app
Date: 2026-11-16 · Status: reopened
- Cause: the restored copy showed "changed since" but was an ordinary draft, so the shell guard saved it on leaving and on hide.
- Fix: such a draft cannot save itself until Enter or blur, and the copy it keeps on hide holds the value it was typed over (`conflict` in `apps/web/src/components/InlineField.tsx`).

## B54 A value kept by a closed page could be saved over a newer value when its record showed from the cache first
Date: 2026-11-16 · Status: reopened
- Cause: the field compared the copy with the value it mounted with, which a cached record shows before its refetch.
- Fix: a copy is compared only once the record was read since the page opened (`isFetchedAfterMount`, `copy.current` on `InlineField`).

## B55 Opening or leaving a record in one tab dropped the value another tab kept for a closed page
Date: 2026-11-16 · Status: fixed
- Cause: every field dropped its key's copy on unmount and on save, whichever page kept it, and a page shown again kept its copy too.
- Fix: a page drops only the copy it kept, once shown again or once the value settles; a field that shows takes the copy it finds (`apps/web/src/components/draft-copy.ts`).

## B56 A value kept for a closed page stayed in the browser for good when its record was deleted or never opened again
Date: 2026-11-16 · Status: fixed
- Cause: a copy went only when its field showed again.
- Fix: deleting a record drops its copies (`useDeleteEntity`), and the app drops copies over 30 days old as it starts (`sweepDraftCopies`, `apps/web/src/main.tsx`).

## B57 A record deleted elsewhere flashed back on every return to the app, and one deleted from its page showed again on Back
Date: 2026-11-16 · Status: fixed
- Cause: `loadFailure` answered "loading" while a refetch ran before it checked for a 404, and TanStack keeps the cached data with the error; a delete left the record's own query cached.
- Fix: `loadFailure` decides gone first (`apps/web/src/api/query-client.ts`); `useDeleteEntity` drops the record's query once its page has left.

## B58 Two saves of one record answered out of order could put the first field's old value back
Date: 2026-11-16 · Status: fixed
- Cause: each edit's answer replaced the cached record whole, so the older answer arriving last undid the newer one until a refetch worked.
- Fix: an edit's answer gives only the values it sent (`cacheRecord`, `apps/web/src/entities/api.ts`).

## B59 A read sent just before a delete could put the deleted row back in its list
Date: 2026-11-16 · Status: fixed
- Cause: the delete waits for its page to leave between putting its answer in the cache and refetching, and a read in flight that answered then overwrote the answer; a failed refetch kept it.
- Fix: `useUndoableMutation` cancels reads under `refetch` before `cache` (`apps/web/src/undo/undo.tsx`).

## B60 Leaving a page right after a save showed "Saving…" until the refetch after it ended, seconds on a flaky link
Date: 2026-11-16 · Status: fixed
- Cause: `useUndoableMutation` awaited the refetch, and its retries, before the save counted as done.
- Fix: the refetch runs on unawaited once the answer is in the cache (`apps/web/src/undo/undo.tsx`).

## B61 Undoing a field or option change while a record was being saved answered "busy" instead of saying why it could not undo
Date: 2026-11-16 · Status: fixed
- Cause: undo locked its own rows by foreign-key depth, so Contacts (which reference nothing) came before the field definitions and options that record writes and option saves lock first: a deadlock.
- Fix: undo takes every lock in the app's one lock order (`lockOrder`, `apps/api/src/db/lock-order.ts`; `lockRows`, `apps/api/src/journal/journal.ts`).

## B62 Deleting a record while a notes save on it was in flight answered "busy"
Date: 2026-11-16 · Status: fixed
- Cause: the delete removed the record's mention rows before its own row; a notes save locks the row, then rewrites those mention rows: a deadlock.
- Fix: the row first, then its mention rows (`remove`, `apps/api/src/entities/store.ts`).

## B63 A field create waiting behind another create of its type held its list, so renaming or deleting that list waited too
Date: 2026-11-16 · Status: fixed
- Cause: the route held or made the field's list before `create` took the type's create lock, against the lock order.
- Fix: `create` takes the create lock, then calls back for the list (`apps/api/src/custom-fields/store.ts`).

## B64 Reordering fields, or saving the Palette, while a record or list write ran could answer "busy"
Date: 2026-11-16 · Status: fixed
- Cause: writes locked several rows of one table in different orders (field position, Palette position, storage order), so two could each hold a row the other wanted next.
- Fix: every locking read of several rows orders by id (`readDefinitions`, `reorder`, `save`, `paletteIds`, `holdOptions`, `Relations.hold`).

## B65 A save made while an undo of a change just under a day old ran could deadlock with it
Date: 2026-11-16 · Status: fixed
- Cause: a write drops expired changes last, after its own locks, and an undo locks its change's row first.
- Fix: the cleanup skips a change row an undo holds (`record`, `apps/api/src/journal/journal.ts`).

## B66 Deleting a field, option or record while another write held some of the same records could answer "busy"
Date: 2026-11-16 · Status: fixed
- Cause: a bare UPDATE or DELETE of several rows locks them in the order it scans the table, which earlier writes shuffle, not in id order; a field's convert went by record title.
- Fix: those statements lock their rows through `inIdOrder` first (`apps/api/src/db/lock-order.ts`), and convert writes in id order.

## B67 A lone half of an emoji in a custom value or notes made the save fail with a server error, on every retry
Date: 2026-11-16 · Status: fixed
- Cause: jsonb refuses a lone UTF-16 surrogate (22P02), and only NUL was cleaned (bugs B10).
- Fix: `storableText` (`packages/shared/src/parse.ts`, formerly `withoutNul`) also turns a lone half into U+FFFD, for every text input and every string in a rich text document.

## B68 A value brought back over a newer one was saved over it once the user focused it and then left, or switched apps
Date: 2026-11-16 · Status: fixed
- Cause: only the guard's save was held back; any blur saved, and a browser blurs the focused field as the tab or app loses focus. A draft whose saved value a refetch changed under it (an edit elsewhere, an undo) was not held back at all. Third fix of this path (bugs B53).
- Fix: one state table in `InlineField`: a draft keeps the value it was typed over, and while that differs from the saved one only Enter or an edit saves it; blur, leaving and hiding send nothing, leaving asks.

## B69 A value kept by a closed page could still be compared with a save's answer instead of the record read afresh
Date: 2026-11-16 · Status: fixed
- Cause: `isFetchedAfterMount` counts any cache write, so saving another field before the record's read landed let the copy be compared with cached values (bugs B54).
- Fix: `useReadSinceMount` (`apps/web/src/api/query-client.ts`) waits for a read the server answered; a cache write is no read.

## B70 After reconnecting, fields whose save failed offline still said "You're offline" and nothing saved them
Date: 2026-11-16 · Status: fixed
- Cause: a failed save stayed failed until the user pressed Enter again; some screens turned the failure into words before `InlineField` saw it, so it could not tell offline from a refusal.
- Fix: a save that got no answer goes again once the browser is online and every query on screen was read again (`useReadAfterReconnect`), unless the value changed meanwhile; `onSave` lets failures throw (`FieldSheet`, `ListEditView`, `useOptionListDraft`).

## B71 A value kept while its field had another type could come back into the new control
Date: 2026-11-16 · Status: fixed
- Cause: a copy's key named only the record and field, and a live draft outlived a type change.
- Fix: the key and the field's React key name its type, list, target and several (`EntityInlineField`).

## B72 On Safari and iOS, closing a sheet returned focus to the row focused before, not the one pressed
Date: 2026-11-16 · Status: fixed
- Cause: the focused control beat the pressed one, and Safari focuses nothing on click, so focus stayed where the last close had put it.
- Fix: `useReturnFocus` notes the click too and uses what has focus only when no press or key came since the last opening (`apps/web/src/components/return-focus.ts`).

## B73 Loading a Fields page at desktop width moved focus into the page with no dialog opened
Date: 2026-11-16 · Status: fixed
- Cause: the docked panel's restore ran on mount while closed, and restore with no opener fell back to `main`.
- Fix: restore acts once per opening only, and skips `body` as an opener.

## B74 Focus dropped to the page after Cancel in a sheet's pushed view, and after deleting an option row
Date: 2026-11-16 · Status: fixed
- Cause: going back hid the focused button without moving focus; a deleted row took its focused delete button with it.
- Fix: going back focuses what pushed the view (`ResponsiveDialog`); `OptionListRows` focuses the row now in the deleted one's place, and a dialog's restore leaves focus the app placed outside it.

## B75 On a phone, "Keep editing" left a "Back" tip stuck over the record header
Date: 2026-11-16 · Status: fixed
- Cause: Radix opens a tip on any focus, and focus returned to the Back button after the tap.
- Fix: a tip opens on focus only when the browser shows that focus (`TooltipTrigger`, `apps/web/src/components/ui/tooltip.tsx`), for every icon button and tip.

## B76 The field Type picker, and any picker with no search box, could not be used from the keyboard
Date: 2026-11-16 · Status: fixed
- Cause: cmdk's list is not tabbable, so Radix focused the popover box, which hears no arrows or Enter.
- Fix: `PickerSurface` focuses the search, else the list, as the popover opens (`apps/web/src/components/picker/PickerSurface.tsx`).

## B77 Two clicks on Save in the same frame created the record twice
Date: 2026-11-16 · Status: fixed
- Cause: `disabled` while pending takes effect only after a render, so a second click before it sent a second create.
- Fix: `useUndoableMutation` joins a call with the same variables as one still out (`apps/web/src/undo/undo.tsx`), for every write.

## B78 An error under Email or Phone on desktop widened its fact, and the next fact jumped aside
Date: 2026-11-16 · Status: fixed
- Cause: the error sat inside its fact, so the fact was as wide as the sentence.
- Fix: from `md` the facts row lays out the controls itself and every fact's error takes a line under the whole row (`record-facts` in `apps/web/src/index.css`).

## B79 The delete-option prompt said "Choose a option", and the web restated the api's duplicate-name refusal
Date: 2026-11-16 · Status: fixed
- Cause: a noun was spliced after a fixed "a"; the web checked duplicate names itself with its own copy of the api's sentence, against "the client checks only what the server cannot".
- Fix: the prompt says "Choose one"; a duplicate name is refused by the api alone, in its words (`useOptionListDraft`). The web's option list fake now words changes as the api does.

## B80 A save answered during an undo's refetch could bring back what the undo took, if its own refetch failed
Date: 2026-11-16 · Status: fixed
- Cause: the save cancels reads in flight, the undo's refetch too, which put back the data from before the undo (bugs B45).
- Fix: a write that cancelled an undo's refetch resets queries whose own refetch then fails (`refetchAfterWrite`, `apps/web/src/undo/undo.tsx`).

## B81 At desktop width, Escape in a docked list's or field's box with text cleared it and also closed the panel
Date: 2026-11-16 · Status: fixed
- Cause: the panel's Escape listener sits above the field, and the field's own handler had already cleared the draft and its `data-editing` when the key reached it (React flushes a key's updates before the event bubbles on).
- Fix: the panel reads `data-editing` on the way down, in the capture phase (`ResponsiveDialog`). jsdom batches the update, so the test cannot fail on the old code; checked live.

## B82 A row's delete or edit button could not take focus in the moment its row did
Date: 2026-11-16 · Status: reopened
- Cause: the button's `transition-all` faded `visibility` too, so it stayed hidden, and unfocusable, for the transition's first frame; focus after a deleted row (bugs B74) fell on the row instead.
- Fix: `transition` (no visibility) on `RowDeleteButton` and the linked row's Edit. jsdom has no transitions; checked live.

## B83 Closing a row's delete prompt on desktop sent focus past the row, to the list's link behind the panel
Date: 2026-11-16 · Status: fixed
- Cause: idle row actions were `visibility: hidden` until their row was hovered or focused, and a hidden button takes no focus, so focus could not go back to it (nor to a row's delete after a deleted row, bugs B82). Screen readers could not find them either.
- Fix: idle row actions are `opacity: 0` (`row-idle:opacity-0`), focusable and named at rest; `row-idle` is declared after `row-rest` in `index.css` so it wins on an element with both.

## B84 A value typed and saved before a record's read landed was replaced by an older copy kept from a closed page
Date: 2026-11-16 · Status: fixed
- Cause: `InlineField` skipped the kept copy only while a draft was open; once the save cleared it, the read brought the copy back over the saved value, shown as "changed since".
- Fix: the field's first edit or commit before the read drops the copy unseen (`adopt`, `apps/web/src/components/InlineField.tsx`).

## B85 Notes saved as the app hid came back as "Not saved: this changed since you typed it"
Date: 2026-11-16 · Status: fixed
- Cause: an in-place value was compared as `JSON.stringify` text, and Postgres's jsonb reorders object keys, so a document never equaled itself read back from the api.
- Fix: `sameJson` (`apps/web/src/entities/fields/equals.ts`) ignores key order.

## B86 A save whose answer was lost showed "changed since" when the server had stored the value cleaned (outer spaces trimmed)
Date: 2026-11-16 · Status: fixed
- Cause: the field compared the value as typed with the value as stored, so a trimmed one never settled.
- Fix: a record field compares values as the shared parser would store them (`sameFieldValue`, `apps/web/src/entities/fields/kinds.ts`); the New page's unsaved check uses it too.

## B87 On a touchscreen laptop, a tap on the empty spot of an idle row's unseen delete deleted the option
Date: 2026-11-16 · Status: fixed
- Cause: idle row actions were only faded to `opacity: 0` (bugs B83), which still takes a pointer, and a touchscreen laptop reports hover, so they were faded there.
- Fix: one rule hides them, `row-idle:unseen` (`@utility unseen`, `apps/web/src/index.css`): no opacity and no pointer while unseen, still focusable and named; `tokens.test.ts` refuses another way.

## B88 Confirming a prompt also ran its cancel: Discard counted as Keep editing, and a cancel handler ran twice
Date: 2026-11-16 · Status: fixed
- Cause: Radix `AlertDialogAction` is a close button, so after its `onClick` it calls `onOpenChange(false)`, which `ConfirmDialog` read as a cancel.
- Fix: the action prevents its default close and the caller closes the dialog once it has acted, so only Cancel and Escape cancel (`components/ConfirmDialog.tsx`); the option row's workaround for the double call is gone.

## B89 A setting name longer than the label's basis was cut short beside its control ("Default Calend…" at 360)
Date: 2026-11-16 · Status: fixed
- Cause: `SettingRow` truncated the name, and its `wrap` layout broke the line by the name's 8rem basis, not its real width.
- Fix: the name wraps beside the control, as the design's phone rows do (`components/SettingRow.tsx`).

## B90 On a phone the Fields record-type tabs scrolled a few pixels up and down
Date: 2026-11-16 · Status: fixed
- Cause: each segment's 44px `::after` tap area stood past the 34px tab, and the track's `overflow-x-auto` made `overflow-y` auto too, so the overhang scrolled. The view tabs had already solved it on their own.
- Fix: the view tabs' scrolling part is now `SegmentedScroller`, used by both `ViewTabs` and `SegmentedNav` (`components/SegmentedScroller.tsx`).

## B91 A built-in field's lock icon drew over the Fields & lists section tabs while scrolling
Date: 2026-11-16 · Status: fixed
- Cause: row marks and handles use `relative z-10`, the same as the sticky section nav (`Page.tsx`), and the later one in the page draws on top.
- Fix: `RowsCard` is `isolate`, so its rows' z-index stays inside the card (`components/RowsCard.tsx`).

## B92 In a record's Details a date value started about 8px right of the other values
Date: 2026-11-16 · Status: fixed
- Cause: the rule that pulls a typed value back to the shared edge matched the input itself, but a date input sits in a `date-input` wrapper.
- Fix: the rule matches `date-input` too (`index.css`, "In a record's Details a typed value starts where a choice's value does").

## B93 On a phone the Fields & lists tabs never scrolled the current tab into view (`/fields/built-in` off screen)
Date: 2026-11-17 · Status: fixed
- Cause: `scrollIntoView` ran on a `display: contents` wrapper, which has no box, so it did nothing. Once fixed, the scroll still ran while the web font loaded; the wider font then pushed the tab 20px back past the edge.
- Fix: the link scrolls itself, and again once `document.fonts.ready` resolves (`PageNavLink`, `components/PageNav.tsx`). A resize does not scroll it again.

## B94 On touch, picking a Stage's category opened the row's long-press menu and left the page dead to taps
Date: 2026-11-17 · Status: fixed
- Cause: React bubbles events from a portaled menu to its React parents, so the choice's pointerdown reached the row's `ContextMenuTrigger` and started its long press; Radix then left `body` at `pointer-events: none`.
- Fix: the row's trigger skips pointer and context menu events whose target is outside the row's DOM (`outsideRowOnly`, `option-lists/OptionListRows.tsx`).

## B95 The delete confirm said a record was removed from one more record than it was (an Organization that refers its own Application)
Date: 2026-11-17 · Status: fixed
- Cause: the references count took every row whose column held the id, including dependents the delete takes with it (an Application whose Organization is also its referring Organization, or a custom relation on an Application naming its own Organization).
- Fix: rows whose dependent column also holds the id are left out of the count (`staying`, `apps/api/src/db/references.ts`; used by `References.count` and `Relations.count`).

## B96 A Stage badge in a linked row was cut to one letter beside a long name ("W" at 360)
Date: 2026-11-17 · Status: fixed
- Cause: the row's name and trailing badge shrank in proportion to their width, and a 70-character name is many times wider than a badge.
- Fix: the trailing part keeps its width up to the note's 60% cap and the name gives way first (`links/LinkedRecordRow.tsx`).

## B97 In a list, a picked or hovered row's rule line was nearly invisible under the pinned title cell
Date: 2026-11-19 · Status: fixed
- Cause: the sticky title cell does not paint the row's fill at the collapsed border's pixel, so that pixel showed page fill plus the border against the row's tint (measured 44 against 60 in the other columns). First guessed as the collapsed border under the sticky cell; it is the missing fill.
- Fix: the pinned cell paints its own hairline above the row, border over the row fill (`tbody tr:not(:first-child) > td[data-pinned]::before`, `apps/web/src/index.css`).

## B98 A bulk delete and a bulk Stage move together ended in 503
Date: 2026-11-19 · Status: fixed
- Cause: the cascade took each Organization's Applications as it deleted that Organization, so a write holding a later Application and waiting on an earlier one deadlocked with it.
- Fix: `remove` reads the dependents `FOR UPDATE` in id order before the cascade (`apps/api/src/entities/store.ts`); `bulk.test.ts` "a bulk delete takes the Applications it cascades to in id order" got 503 before and 200 after.

## B99 On a phone a list sometimes opened with an empty gap between its toolbar and its first row
Date: 2026-11-20 · Status: fixed
- Cause: `windowOf` took `virtualizer.measurementsCache` before `getVirtualItems()`. That call rebuilds the measurements into a new cache, so the old one still said the rows start at 0 while the drawn rows started at the list's place in the page, and the difference was drawn as a spacer. It stayed whenever the row height was already learned, since nothing drew the list again.
- Fix: `windowOf` reads the drawn rows first, then the cache (`apps/web/src/components/DataTable.tsx`); `DataTable.test.tsx` "below md a list that starts down the page leaves no gap above its first row" failed before.
