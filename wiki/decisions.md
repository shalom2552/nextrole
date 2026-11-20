# Decisions

_Kind: history. Cap: 150 lines. Read by heading: `grep -n '^## D' decisions.md`._

Each entry says what is in force, why, and what was turned down. How a thing is built is in its code; UI look and behavior are in [ui](ui.md).

## D1 Application is the hub; there is no separate Role entity
Date: 2026-11-10 · Status: accepted
- Why: referrals often have no specific opening yet; a Role and link on the Application covers the rest. One referral mapped to two openings is two Applications. (user; "a role title" became "a Role" by the user's word of 2026-11-19, next bullet)
- An Application's Role is one option of the shared Roles list, the list a Contact's role at an Organization picks from: "role should be a list just like anything else... just like locations. actully i think we already have a role list, we can just plug that in". A job description "can go into the notes section of the recored"; no Job title field. (user, 2026-11-19) Existing Role text became options by name; a name past the option cap was cut (gotchas). Rejected: a list of Application roles of its own (the plan's pick), and a Job title text field for the posting's words.
- Rejected: Role as its own entity, because it only pays off for roles never applied to or applied to twice.
- An Application is named by its Organization, the role under it, since the role may be blank. In force (the #17 run; the user had not answered). Rejected: the role as the name.

## D3 Pipeline Stages are user-editable, each mapped to a fixed Stage category
Date: 2026-11-10 · Status: accepted
- Why: columns can be added, renamed, reordered and colored from the UI, while stats and waiting logic read the fixed category and survive renames. (user)
- Rejected: a hardcoded status enum, because every new column would need a code change.
- A Stage's category is picked per row from the four; only the four categories are fixed, with no editor anywhere. (user, 2026-11-17) The Stages list keeps at least one `open` Stage, checked in shared when the list is saved, so a new Application always has a first Stage. In force (the #17 run; the user had not answered). Rejected: allowing none, because new Applications would start in a later category.

## D4 Stack: TypeScript end to end, React SPA, Fastify, PostgreSQL, one Docker stack on the tailnet
Date: 2026-11-11 · Status: accepted
- Why: one language defines each schema once; React has the best maintained libraries for kanban, week board, tables and command palette. (user)
- One stack for building and daily use, reached on the tailnet through a Tailscale sidecar so changes can be tested from the phone; app ports bound to 127.0.0.1. (user) Its state is an external volume: lost state means a new certificate per restart, and an earlier setup hit the 5 per hostname per week limit (as of 2026-05-25).
- Rejected: Next.js (SSR buys nothing behind a tailnet); SvelteKit (thinner ecosystem); Mantine and MUI (generic look); Hono and tRPC (Fastify is more mature, handles uploads); FastAPI (two languages duplicate types); SQLite (stats, pg_trgm and JSONB favor PostgreSQL); Prisma and Kysely (Drizzle keeps the schema in TypeScript); separate dev and prod stacks for now.

## D6 The api builds the database on start; credentials live in a gitignored `.env`; the data volume is external
Date: 2026-11-11 · Status: accepted
- Why: a schema change lands on the next start with no extra step; the password stays out of git and `docker compose down -v` cannot delete the volume. While the database is development only (the user says when that ends) there are no migrations: one generated baseline, default data declared in code, a dev database reset per schema change. (user, 2026-11-20)
- Rejected: a one-shot migrate service (a manual run per change in dev); credentials in `compose.yaml` (committed); pushing the schema on start (it skips changed checks and stops to ask about renames).

## D7 Backups run in a `backup` sidecar using `prodrigestivill/postgres-backup-local`, to a host folder
Date: 2026-11-11 · Status: accepted
- Why: a maintained image already does scheduled dumps with retention and a health check; a host folder is visible and easy to copy offsite. (user)
- Rejected: an own script with supercronic; restic (still an option for offsite copies); a scheduler inside `api`.

## D11 One entity-type registry in `packages/shared` describes every type; api and web extend it by slug
Date: 2026-11-11 · Status: accepted
- Nav, lists, pickers, mentions, search, export, Calendar and custom fields all read it; api and web add their part per slug in a typed map, so a missing part is a type error. A type is added when its phase builds its table. (user)
- Rejected: one object per type holding everything (pulls Drizzle and lucide into `shared`); entries for types with no table yet (every consumer would need "exists yet" branches).

## D12 Meaningful relations are foreign keys or join tables; generic `(type, id)` links only where "any entity" is the requirement
Date: 2026-11-11 · Status: accepted
- Generic links serve Tasks, Blocks and Tags only, because they cannot enforce integrity or cascade. Every table has a UUID v7 id, so ids stay unique across types for links, mentions and export. Rejected: serial ids. (user)
- Interactions link many-to-many to Contacts, Applications and Organizations: a panel call has two people, a recruiter can pitch two roles. (user)
- A built-in single relation is a foreign key column (required: NOT NULL and cascade; optional: set null); custom relations stay JSONB (D72). An Application's Source and referrers are custom fields (D68). In force (the #17 and #18 runs; the user had not answered).
- Deleting an Organization deletes its Applications after a confirm that says how many; Undo brings them back. A record the delete itself deletes is not also counted as "removed from". In force (the #17 run; the user had not answered). Rejected: refusing until they are moved.
- People on an Application are a link row between Contact and Application with a role from the built-in Hiring Roles list, not Roles: a part in one hiring is not a job at an Organization. In force (the #67 run; the user had not answered). Rejected: reusing Roles, because its options mean jobs.

## D13 Option lists share one shape, each in its own table; colors come from an editable Colors list
Date: 2026-11-11 · Status: accepted
- Fixed meanings that logic depends on stay in code (Stage categories, Interaction kind and direction). Colors is itself an Option list; every color is picked from it, so changing one updates every use. (user)
- Rejected: one generic options table with a `list` column, because a foreign key there cannot enforce that a Stage is a Stage.

## D14 Users add custom fields to any entity type from the UI
Date: 2026-11-11 · Status: accepted
- Why: the user wants to configure, not ask for code changes. Definitions live in one table, values in a JSONB column per entity table; the registry merges both, so every feature treats them alike. (user)
- Rejected: `ALTER TABLE` at runtime, because the database would drift from the typed schema and migrations.

## D15 Every change is undoable through a server change journal; deletes are hard
Date: 2026-11-11 · Status: accepted
- Covers edits, moves, deletes with their cascades and bulk actions. Retention is a fixed 24 hours. (user)
- Rejected: soft delete (every query and unique index would filter it); delaying deletes in the browser (closing the tab loses or skips the change).

## D16 Waiting state is derived per subject: an Application, or a Contact's personal thread
Date: 2026-11-11 · Status: accepted
- A Follow-up overrides the latest Interaction. Logging an Interaction offers clear (default), keep or move for the subject's Follow-up. (user)
- Rejected: a Thread entity grouped by hand (an extra chore); a per-Interaction "awaiting reply" flag (cannot express Waiting on me). (user)

## D18 Notes are one rich-text field per record, stored as editor JSON with a mentions table
Date: 2026-11-11 · Status: accepted
- One notes field per record, not dated note entries: Interactions are already the timeline. (user)
- Rejected: markdown with inline refs, because mentions would be parsed out of text instead of stored as nodes.

## D19 Settings live in a typed single-row table
Date: 2026-11-11 · Status: accepted
- Settings of one record (a Stage's color) live on that record. Setting kinds ship complete, so the Settings page is not rebuilt as each kind arrives. (user)
- Rejected: key-value or JSON settings, because the database stops checking types and defaults.

## D24 The change journal is captured by one generic Postgres trigger; undo is a stack with linear redo
Date: 2026-11-11 · Status: accepted
- A trigger sees writes Postgres makes itself (cascades, SET NULL), which the api never sees. Undo is refused when an affected row changed since; a new change puts every undone change out of reach; writes outside a change fail, so a forgotten journal fails tests. (user)
- Rejected: an undo tree; journaling in api code (cascades re-implemented per entity); skipping unmarked writes silently. (user)

## D28 Option lists are declared once in `packages/shared`; each gets its table from one helper and one generic api
Date: 2026-11-11 · Status: accepted
- Rejected: up/down buttons for reorder, because Kanban and the Dashboard need drag anyway. (user)
- Fixed lists (D13's meanings in code) are declared once in `packages/shared` too; the Built-In section and the Stage category choices are built from them, so a value exists once and a new list shows with no page change. A list with its own page section (`ownSection`: Colors, Stages) stays off the Lists index and custom fields: a custom Stage field would hold a stage stats never read (2026-11-17). Rejected: values written out per screen and per column.
- There is no can-employ flag: any Organization can have Applications, whatever its kind (user, 2026-11-17). A flag-shaped fixed list was built and cut the same day, since nothing declares one.

## D31 The rich-text schema lives in `packages/shared`; the api validates documents and derives their plain text
Date: 2026-11-11 · Status: accepted
- Why: the text can never disagree with the document, and a new node reaches search with no entity changes. (user)
- Rejected: the client sending both (could disagree, invalid documents pass); a generated column (SQL cannot keep block breaks or mention labels). (user)

## D32 Entities are generic: registry fields drive validation, storage, api and pages
Date: 2026-11-11 · Status: accepted
- Each field kind has one parser, one storage part, one control and cell; one api and one set of pages serve every type. Kinds ship complete. (user)
- Rejected: hand-written table, routes and pages per entity; kinds added by the ticket that first uses them. (user)
- Salary is an amount per month or per year, no currency, compared by yearly value. In force (the #17 run; the user had not answered).
- A link between two types is declared once in `packages/shared` (`defineLink`); its table, store, routes and web section follow from it. In force (the #67 run; the user had not answered). Rejected: a hand-written table, routes and section per link, as the Contact-Organization link first had.

## D35 Record lists use one `DataTable` on `@tanstack/react-table`
Date: 2026-11-12 · Status: accepted
- Why: the list toolkit adds sort, filter and grouping as table features. (user)
- Rejected: line clamping or wrapping per cell (rows change height) (user); hiding columns by priority as the width shrinks (data disappears without notice).
- Changed 2026-11-16 by the #13 and #14 runs; the user had not answered: search, sort, filter and group are not table features but one pure function in `packages/shared/src/lists/` over the full list the api returns, because phone rows, Kanban, Calendar and the dashboard widget do not use the table. `DataTable` only draws; the Why line's "table features" no longer holds. List state lives in the URL, so reload and Back return the list; what each setting reads comes from the field's kind in one table (`kinds.ts`), which a new kind must fill to compile. A filter, group or option that names something since deleted is dropped when the list is read but stays in the URL, so Undo of the delete brings it back (same rule for saved views, D73). Rejected: cleaning the URL when it drops, because Undo would not restore the filter. Since 2026-11-20 the rows are windowed with `@tanstack/react-virtual`, approved by the user with its one loss: the browser's find in page misses rows off screen (the app's search covers every record).

## D51 The Planner is a Workspace page for planning the week; the Calendar stays the only place time is edited
Date: 2026-11-12 · Status: accepted
- The Workspace Calendar and an entity list's Calendar view are one component; dated items come from the registry, so a new dated type needs no Calendar change. (user)
- Week Target progress is the sum of the week's Block Targets. Why: in the design reference the two sources disagree and nothing reconciles them. (user)
- Rejected: Planner parts only as Dashboard Widgets; dropping the week plan. (user)

## D52 Records can be archived: hidden by default, never deleted, restorable
Date: 2026-11-12 · Status: accepted
- Lists, Widgets and Notifications leave archived records out; the command palette still finds them; an Archive page restores them. It reverses the vision line "no separate archive". (user)
- Rejected: no archive, telling old records apart by date; an outcomes page that hides nothing. (user)

## D66 A mention shows its record's live name, greys out when the record is deleted, and cannot create a record
Date: 2026-11-14 · Status: accepted
- Why live: a renamed Contact should read right everywhere at once. The stored label feeds notes search only. (user)
- Rejected: removing a deleted record's mentions from every note, because that edits other records and is hard to undo. (user)

## D67 Custom fields come after built-ins; built-ins stay locked
Date: 2026-11-15 · Status: accepted
- Built-in fields cannot be hidden, reordered or renamed: the user sees them as the system's own. (user)
- A List field picks an Option list. Rejected: options typed inline per field, because they could not be shared or colored in one place. (user)

## D68 Built-in fields are the core only; users make their own lists
Date: 2026-11-15 · Status: accepted
- Built-ins: Organization Name, Kind, Location and Notes; Contact Name, Kind, Email, Phone and Notes. Everything else is a custom field (2026-11-15, reversing the wider set). Email and Phone stay fixed as the conventional phone-book shape; LinkedIn and websites are plain URL custom fields. (user) Contact Kind became built-in again on 2026-11-16, one kind per contact from the Contact Kinds list, so it can sit under the name as Organization Kind does. (user)
- An Application's built-ins are Organization, Role, Stage and Notes. Location, Work Mode, Salary, Source, Referred By and Posting are preinstalled custom fields the user can rename, retype, reorder or delete, so he can represent records the way he wants. Salary is a custom field type on any record type. Replaces the Source columns of D12. (user, 2026-11-18) Every type's starter set (#90): the useful core, shown in the table, plus a few extras off it as ideas, in one declaration; a field with recurring values is a List field so lists filter and group as a CRM does; none that a later feature covers (last contact, follow-ups, applied date, interviews, CV, tags); a job description goes in Notes; Referring organization dropped. (user, 2026-11-19)
- Starter fields (#90) are declared once per record type (`starterFields`, shared) and installed inside `database.migrate()` under an advisory lock; `installed_starter_fields` (not journaled) records each key, so a deleted or renamed one never returns and a same-named field is never doubled. A refused install (an empty Colors list) is logged and the api still starts. Chosen by the coordinator on 2026-11-18, open to the user's overrule (a data model change). Rejected: seeding them in SQL per record type, because it repeats the declaration. Built-in lists' starter options install the same way, once, on a new database.
- Fields & Lists starts from the record type, as every mature CRM checked does. (user) Deleting a list a field uses is blocked and names the fields.

## D72 Relation fields keep record ids in the record's JSONB and strip them when a record is deleted
Date: 2026-11-15 · Status: accepted
- Why: one place for every custom value, so list, search and export read it alike. Rejected: a join table per field, because fields are made at runtime. Integrity is code, not a foreign key: a write holds the target rows, a delete strips the id from every value in the same change.

## D73 Saved views are rows of their own, storing the whole list state as saved
Date: 2026-11-16 · Status: accepted
- In force (the #15 run; the user had not answered): one journaled table, one row per view per entity type, name unique per type whatever its case or Unicode form. "All" is the default state in code, not a row. A row keeps the state as saved, including parts naming fields or options since deleted, because Undo of the delete brings them back; the api checks only the state's shape and bounds, never that its fields exist. `columns: null` means the default set, so a view that chose its columns does not pick up a field shown in the table later. A stored view never fails to open and a read never rewrites the row: unknown keys are ignored, an unreadable setting takes its default, one bad filter or column is dropped alone, so a later version that can read the part again still finds it. Rejected: checking fields on write (stale parts could not come back with Undo); migrating a row when read (loses what a later version could read).

## D74 An Application's Stage is its newest Stage history entry
Date: 2026-11-18 · Status: accepted
- Each Application has Stage history: dated entries, each a Stage. Its Stage always equals the newest entry's, so a manual add, edit or delete that changes which entry is newest moves the Stage; the last entry cannot be deleted; a duplicate starts its own history. Entries are written by the entity store's `afterWrite` hook, so create, update and duplicate all record. Chosen under the user's "go with what you think best".
- A Stage change through the record within the "Merge quick Stage changes" time of the newest entry replaces that entry's Stage and keeps its time; changing back to the Stage before removes it; exactly at the time adds one; 0 turns it off. Manual entries ignore it. Why: a misclick should not leave a step.
- A Stage counts as used by an Application holding it now or only in its history, once per Application (`owned` references); deleting a used Stage asks for a replacement, which history entries move to.
- Journal labels are built by a callback after the write, since the Stage a write ends on is known only then.
- Rejected: refusing two entries in a row with the same Stage, because delete would then need merge rules; merging only entries a Stage change made, because it is the same "changed again within the time" rule.
