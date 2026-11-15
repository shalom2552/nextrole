# Log

_Kind: history. One entry per session that wrote to the wiki, newest last. Recent: `grep '^## \[' log.md | tail -5`._

Entries before the 2026-11-15 lint: `git log -p -- wiki/log.md`.

## [2026-11-15] lint | pointers, IDs and caps after the cleanup
- References to deleted decisions repointed in wiki and docs (D26, D27, D33, D42, D43, D45, D64, D73); development.md: stale `OptionPicker` props line fixed.
- Checked by script: every path, symbol and decision ID named on a current page exists; caps and index rows hold. Not re-read line by line against behavior.
- index Open: record delete confirm (D34 against the code), unused dialog dirty tracking. Log entries before this lint dropped (writing "Log").
