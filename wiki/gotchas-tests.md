# Gotchas: tests

_Cap: 60 lines._

Traps in Vitest, jsdom, Testing Library, the test fakes and browser scripts.

## Vitest

- Test files share their worker's modules (`isolate: false`): undo a `vi.doMock` with `vi.doUnmock` and `vi.resetModules`, and restore spies in `afterEach`.
- A file that fails only in a full run: run it with `-- --isolate` to see whether another file leaks into it.
- A file's `afterEach` runs before `test-setup.ts`'s `cleanup`: a page still mounted when `fetch` is unstubbed reads against the real one, fails, and its retries land in the next test's fake as extra calls. `resetPage` unmounts first for that; unmount before unstubbing anywhere else too.
- `vi.useFakeTimers()` fakes `setInterval` too, which can stop jsdom's `requestAnimationFrame` for later files in the worker: pass `toFake` with only what the code uses.
- A test that starts a dnd-kit drag ends it and runs its timers: an open drag keeps stopping clicks on `document` in the worker's later files.
- Dom test files share `window` too: `test-setup.ts` resets the address and `scrollY` after each test. A file's first app mount is slow, so `EntityKanban.test.tsx` warms up in `beforeAll`.
- A test whose fixtures sit hours before now and that checks "today" fails after local midnight: pin the clock.

## Api tests

- A run drops its test databases together at its end: `DROP DATABASE` forces a checkpoint, and per-file drops serialized files.
- `createSchemaTables` imports `drizzle-kit/api` lazily: the import takes over a second.
- A fixture list's slug and a fixture link's side names name its table: one equal to a real one kills the suite at import. Fixtures use `desk-modes`.
- A test database has every type's starter fields and their user lists: a test that counts custom fields or values counts them too.

## jsdom

- jsdom has no layout: `test-setup.ts` makes scrollers as tall as the window and a windowed row 40px. A long-list test scrolls the container and fires `scroll`.
- jsdom applies no `index.css`: behavior that lives only in CSS (phone sizes, tap areas, column widths) is checked in a browser.
- Set a test's width by assigning `window.innerWidth` before rendering: the stubbed `matchMedia` in `test-setup.ts` answers width queries from it.
- A kanban test needs `stubColumnHeight` and `placeBoard` (`components/kanban-fixtures.ts`), or the virtualizer draws no cards. `drag` there does a keyboard move.
- dnd-kit cannot be driven in jsdom (every rect is zero): drag is checked in a browser script, about 200 ms between key presses or the drag never drops.
- jsdom cannot type into ProseMirror: editor tests use key commands (Ctrl+A, Backspace) and the toolbar. Typing is checked in a browser script.
- Library "do X" calls (focus, scroll, select) may apply a frame later; check the DOM, not the call.
- jsdom keeps a closing vaul sheet mounted, so its close focus never runs: dispatch `animationend` (`finishClosing`, `ViewTabs.test.tsx`).
- jsdom has no `AnimationEvent`, so React's `onAnimationEnd` hears only `webkitAnimationEnd` there; `fireEvent.animationEnd` does nothing (`BulkBar.test.tsx`).

## Testing Library and TanStack

- While a modal dialog is open, `getByRole` skips everything behind it: pass `hidden: true` to find the page's own controls.
- Query observers hear of a fetch on a zero timeout: wait for what the screen shows, and `await act(async () => {})` before swapping a `fetch` stub.
- `useListState` writes return the router's promise though typed `void`: use `await act(() => ...)`, or every later test in the file renders nothing.

## Fakes

- A hand-written fetch stub must answer what every page reads (the bell, `/api/profile`, at `/` the Dashboard's reads): start from `answerEmpty` (`notifications/fake-api.ts`).
- A failed Profile read keeps `useReadAfterReconnect` waiting, so a stub without `/api/profile` stalls a desktop page test.
- The digest Notification is on by default: a test that counts inbox rows passes `settings: { notifyDigest: false }`.
- `fakeEntitiesApi` stores values as sent, not as parsed: the editor cannot read the parser's stored rich-text form ("Unknown node type").

## Browser scripts

- A popover menu opens with a zoom from 95%, so an item measured in its first frames reads about 5% short: measure after the animation.
- Over plain http (`http://api:3000`) Chrome logs an ignored `Cross-Origin-Opener-Policy` header: expected, it applies over the tailnet's HTTPS.
- Service workers need a secure context: launch with `chromium.launchPersistentContext` and `--unsafely-treat-insecure-origin-as-secure=http://api:3000`. Plain `launch` ignores the flag.
- Any Playwright locator action or MCP snapshot adds non-passive touch listeners on `window`, which makes every touch cancelable and hides a scroll-steals-the-drag bug. Check touch drags on a page from `context().newPage()` driven only by `evaluate` and CDP `Input.dispatchTouchEvent`.
- A CDP tap within about 150 ms of a fast swipe fires no click: Chrome spends it stopping the fling, on the Calendar and config tabs alike. Swipe slower or wait (as of 2026-12-07).
- The dev journal is shared: Ctrl+Z in any browser undoes the latest change from any browser (`/api/changes/undo-latest`), a user's too.
- Sticky Note and Note editor saves reached the dev server with `/api` writes routed to fail in the page (`page.route`): type only in a Note made for the check.
- Closing a page with an unsaved draft saves it (`UnsavedChangesGuard` on hidden, keepalive fetch) and neither `page.route` nor `context.route` sees that PUT: press Discard Changes before closing, or launch Chromium with a `proxy` that answers writes (as of 2026-12-06).
