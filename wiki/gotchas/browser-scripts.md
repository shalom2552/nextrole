# Gotchas: browser scripts and live checks

_Cap: 60 lines._

Traps in Playwright, CDP and the live dev app, for `scripts/*.mjs` and live UI checks.

## Measuring

- A popover menu opens with a zoom from 95%, so an item measured in its first frames reads about 5% short: measure after the animation.
- A tap-target check that reads a button's box flags falsely: check with `elementFromPoint`, on an enabled button (a disabled `Button` has `pointer-events: none`).
- Chromium's datetime-local AM/PM field sits in a UA shadow root: measure it with CDP `DOM.getDocument({ pierce: true })`.

## Launch

- Over plain http (`http://api:3000`) Chrome logs an ignored `Cross-Origin-Opener-Policy` header: expected, it applies over the tailnet's HTTPS.
- Service workers need a secure context: launch with `chromium.launchPersistentContext` and `--unsafely-treat-insecure-origin-as-secure=http://api:3000`. Plain `launch` ignores the flag.

## Touch and presses

- Any Playwright locator action or MCP snapshot adds non-passive touch listeners on `window`, hiding scroll-steals-the-drag bugs: test touch drags on a `context().newPage()` driven only by `evaluate` and CDP `Input.dispatchTouchEvent`.
- A CDP tap within about 150 ms of a fast swipe fires no click: Chrome spends it stopping the fling. Swipe slower or wait (as of 2026-12-07).
- Log buttons wait out a double tap with a ref guard, and Playwright's `click()` waits for them: use `touchscreen.tap` or `mouse`.

## Dev data

- The dev journal is shared: Ctrl+Z in any browser undoes the latest change from any browser (`/api/changes/undo-latest`), a user's too.
- Sticky Note and Note editor saves reached the dev server with `/api` writes routed to fail in the page (`page.route`): type only in a Note made for the check.
- Closing a page with an unsaved draft saves it (`UnsavedChangesGuard`, keepalive fetch), unseen by `page.route` and `context.route`: press Discard Changes first, or launch Chromium with a `proxy` that answers writes (as of 2026-12-06).
