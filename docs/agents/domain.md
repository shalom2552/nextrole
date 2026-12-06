# Domain docs

Terms and decisions live in the wiki, per `wiki/rules.md`, in place of `GLOSSARY.md` and `docs/adr/`.

- Terms: `wiki/glossary.md`. Name domain concepts (issue titles, proposals, test names) with its terms, never its "Avoid" synonyms.
- Decisions: `wiki/decisions.md`, `wiki/decisions-dashboard.md` and `wiki/decisions-calendar.md`, which work as ADRs. List them with `grep -n '^## D' wiki/decisions*.md` and read the ones touching your area.
- Output that contradicts a decision says so: _Contradicts D3 (Stages map to a fixed Stage category), but worth reopening because..._
