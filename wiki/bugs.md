# Bugs

_Kind: history._

## B1 Api test run reports "terminating connection due to administrator command" as an unhandled error
Date: 2026-11-11 · Status: fixed
- Cause: pg-pool's `end()` resolves before its clients' sockets close; `DROP DATABASE ... WITH (FORCE)` in test teardown then killed a client mid-close, and the pool had no error listener.
- Fix: `drop()` in `apps/api/src/db/test-database.ts` waits for the database's connections to go before dropping.
