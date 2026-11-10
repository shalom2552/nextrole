# Decisions

_Kind: history. Read by heading: `grep -n '^## D' decisions.md`._

## D1 Application is the hub; there is no separate Role entity
Date: 2026-11-10 · Status: accepted
- Why: referrals often have no specific opening yet; a role title and link on the Application covers the rest. One referral mapped to two openings is two Applications. (user)
- Rejected: Role as its own entity, because it only pays off for roles never applied to or applied to twice.

## D2 Fields are defined in code; no user-defined custom fields
Date: 2026-11-10 · Status: accepted
- Why: keeps typing, filtering and stats fully working; the user and agents edit code anyway. Adding a field must stay a small, self-contained change. (user)
- Rejected: UI-defined custom fields (e.g. JSONB), because of weaker typing and querying. Hybrid, because it carries both costs.

## D3 Pipeline Stages are user-editable, each mapped to a fixed Stage category
Date: 2026-11-10 · Status: accepted
- Why: columns can be added, renamed, reordered and coloured from the UI, while stats and waiting logic read the fixed category (`open`, `active`, `won`, `lost`) and survive renames. (user)
- Rejected: a hardcoded status enum, because every new column would need a code change.
