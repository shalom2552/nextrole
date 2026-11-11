# Domain Docs

How the engineering skills consume this repo's domain docs. They live in the wiki, not at the repo root.

## Before exploring, read these

- `wiki/glossary.md`: domain terms, with terms to avoid.
- `wiki/decisions.md`: the decision log (works as ADRs). List headings with `grep -n '^## D' wiki/decisions.md`, read the ones touching your area.
- `docs/vision.md`: product direction, phases, open questions.

Do not create `GLOSSARY.md` or `docs/adr/`. New terms go in `wiki/glossary.md`, new decisions as the next `D<n>` entry in `wiki/decisions.md`, following `wiki/rules.md`.

## Use the glossary's vocabulary

Name domain concepts (issue titles, proposals, test names) with glossary terms. Don't use the listed "Avoid" synonyms. A missing term is a gap: note it for `/domain-modeling`.

## Flag decision conflicts

If output contradicts a decision, say so explicitly:

> _Contradicts D3 (Stages map to a fixed Stage category), but worth reopening because..._
