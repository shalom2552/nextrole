# Testing

_Cap: 80 lines._

When a test is worth writing, and how it stays true on slow CI. jsdom and fake traps: [gotchas-tests](gotchas-tests.md).

## When

- Test what the user does and gets: saving, undo, focus, keys, taps. (user)
- Don't write tests for how things look ([ui](ui.md) covers checking it). (user)
- A fixed behavior bug gets a test that fails without the fix.
- A test that restates the code or guards nothing that matters is not written, and is deleted where found. (user)

## How

- Assert the end state the user sees, never a moment in between: CI is slower than the dev machine and runs no real animations.
- A test that fails only under load is rewritten or deleted, never given a longer timeout. (user)
- Tests find controls by role and stable name, never by whole sentences of copy. (user)
- Make sure each step has taken effect before the next.
- Tests leave a clean state so a later test can't fail on it.

## Existing tests

- Many tests predate this page. A test you edit, break or see flake is brought in line or deleted; tests you are not touching stay as they are. (user)
