# Decisions

_Kind: history. Cap: 250 lines. Read by heading: `grep -n '^## D' decisions.md`._

What is in force, why, and what was turned down. How it is built is in the code.

## D1 Application is the hub; there is no separate Role entity
Date: 2026-11-10 · Status: accepted
- Why: referrals often have no opening yet; a Role and a link on the Application cover the rest. (user)
- An Application's Role is an option of the shared Roles list; a job description goes in its notes. (user, 2026-11-19)
- Rejected: Role as an entity (pays off only for roles never applied to, or applied to twice); a list of Application roles of its own; a Job title text field.

## D3 Pipeline Stages are user-editable, each mapped to a fixed Stage category
Date: 2026-11-10 · Status: accepted
- Why: the user edits columns freely while stats and waiting logic read the category and survive renames. (user)
- The Stages list keeps at least one `open` Stage, so a new Application always has a first Stage.
- Rejected: a hardcoded status enum, because every new column would need a code change.

## D4 Stack: TypeScript end to end, React SPA, Fastify, PostgreSQL, one Docker stack on the tailnet
Date: 2026-11-11 · Status: accepted
- Why: one language defines each schema once; React has the best maintained libraries for kanban, week board, tables and command palette. (user)
- One stack for building and daily use, reached through a Tailscale sidecar so changes can be tested from the phone. (user)
- The sidecar's state is an external volume: lost state means a new certificate per restart, and the issuer limits those per week (as of 2026-05-25).
- Rejected: Next.js (SSR buys nothing behind a tailnet); SvelteKit (thinner ecosystem); Mantine and MUI (generic look); Hono and tRPC (Fastify is more mature, handles uploads); FastAPI (two languages duplicate types); SQLite (stats, pg_trgm and JSONB favor PostgreSQL); Prisma and Kysely (Drizzle keeps the schema in TypeScript); separate dev and prod stacks for now.

## D6 The api builds the database on start; credentials stay out of git; the data volume is external
Date: 2026-11-11 · Status: accepted
- Why: a schema change lands on the next start; the password stays out of git; `docker compose down -v` cannot delete the data. (user)
- Rejected: a one-shot migrate service (a manual run per change); pushing the schema on start (it skips changed checks and stops to ask about renames).

## D7 Backups run in a sidecar from a maintained image, to a host folder
Date: 2026-11-11 · Status: accepted
- Why: a maintained image already does scheduled dumps with retention and a health check; a host folder is visible and easy to copy offsite. (user)
- Rejected: an own script with supercronic; restic (still an option for offsite copies); a scheduler inside `api`.

## D11 One entity-type registry in the shared package describes every type; api and web extend it by slug
Date: 2026-11-11 · Status: accepted
- Why: nav, lists, pickers, mentions, search, export, Calendar and custom fields read one description, and a missing part is a type error. A type is added when its phase builds its table. (user)
- Rejected: one object per type holding everything (pulls Drizzle and lucide into shared); entries for types with no table yet (every reader would branch on "exists yet").

## D12 Meaningful relations are foreign keys or join tables; generic `(type, id)` links only where "any entity" is the requirement
Date: 2026-11-11 · Status: accepted
- Why: generic links cannot enforce integrity or cascade, so only Tasks, Blocks and Tags use them. Ids are UUID v7, unique across types. Rejected: serial ids. (user)
- Interactions link many-to-many to Contacts, Applications and Organizations: a panel call has two people, a recruiter can pitch two roles. (user)
- Deleting an Organization deletes its Applications; Undo brings them back. Rejected: refusing until they are moved. People on an Application take a role from Hiring Roles, not Roles: a part in one hiring is not a job.

## D13 Option lists share one shape, each in its own table; colors come from an editable Colors list
Date: 2026-11-11 · Status: accepted
- Why: a foreign key into a list's own table enforces that a Stage is a Stage. Colors is itself an Option list, so changing a color updates every use. Meanings logic reads stay in code. (user)
- Rejected: one generic options table with a `list` column.

## D14 Users add custom fields to any entity type from the UI
Date: 2026-11-11 · Status: accepted
- Why: the user wants to configure, not ask for code changes. Values live in a JSONB column per entity table and the registry merges them, so every feature treats them as built-ins. (user)
- Rejected: `ALTER TABLE` at runtime, because the database would drift from the typed schema.

## D15 Every change is undoable through a server change journal; deletes are hard
Date: 2026-11-11 · Status: accepted
- Covers edits, moves, deletes with their cascades and bulk actions, for a fixed 24 hours. (user)
- Rejected: soft delete (every query and unique index would filter it); delaying deletes in the browser (closing the tab loses or skips the change).

## D16 Waiting state is derived per subject: an Application, or a Contact's personal thread
Date: 2026-11-11 · Status: accepted; its Contact part superseded by D81
- A Follow-up overrides the latest Interaction. Logging an Interaction offers clear (default), keep or move for the subject's Follow-up. (user)
- Rejected: a Thread entity grouped by hand (an extra chore); a per-Interaction "awaiting reply" flag (cannot express Waiting on me). (user)

## D18 Notes are one rich-text field per record, stored as editor JSON with a mentions table
Date: 2026-11-11 · Status: accepted
- Why one field, not dated entries: Interactions are already the timeline. (user)
- Rejected: markdown with inline refs, because mentions would be parsed out of text instead of stored as nodes.

## D19 Settings live in a typed single-row table
Date: 2026-11-11 · Status: accepted
- Settings of one record (a Stage's color) live on that record. Setting kinds ship complete, so the Settings page is not rebuilt as each arrives. (user)
- Rejected: key-value or JSON settings, because the database stops checking types and defaults.

## D24 The change journal is captured by one generic Postgres trigger; undo is a stack with linear redo
Date: 2026-11-11 · Status: accepted
- Why: a trigger sees writes Postgres makes itself (cascades, SET NULL). Undo is refused when an affected row changed since; a new change ends redo; a write outside a change fails, so a forgotten journal fails tests. (user)
- Rejected: an undo tree; journaling in api code (cascades re-implemented per entity); skipping unmarked writes silently. (user)

## D28 Option lists and Fixed lists are declared once in the shared package; each Option list gets its table from one helper and one generic api
Date: 2026-11-11 · Status: accepted
- Why: a value exists once and a new list shows with no page change. Rejected: values written out per screen and per column. A list with its own page section (Colors, Stages) stays out of custom fields: a custom Stage field would hold a stage stats never read.
- There is no can-employ flag: any Organization can have Applications. (user, 2026-11-17)

## D31 The rich-text schema lives in the shared package; the api validates documents and derives their plain text
Date: 2026-11-11 · Status: accepted
- Why: the text can never disagree with the document, and a new node reaches search with no entity changes. (user)
- Rejected: the client sending both (could disagree, invalid documents pass); a generated column (SQL cannot keep block breaks or mention labels). (user)

## D32 Entities are generic: registry fields drive validation, storage, api and pages
Date: 2026-11-11 · Status: accepted
- Each field kind has one parser, storage part, control and cell; one api and one set of pages serve every type; kinds ship complete. (user)
- A link between two types is declared once, and its table, routes and section follow.
- Rejected: a table, routes and pages per entity or per link; kinds added by the ticket that first uses them. (user)

## D35 Record lists share one table; search, sort, filter and group are one shared function over the full list the api returns
Date: 2026-11-12 · Status: accepted
- One table component on a table library draws every record list. (user) Why the function sits outside it: phone rows, Kanban, Calendar and the dashboard widget do not use the table.
- List state lives in the URL. A filter or group naming something deleted is skipped when read but stays in the URL and in saved views, so Undo of the delete brings it back. Rejected: cleaning it out.
- Rows are windowed; the user accepted that the browser's find in page misses rows off screen. (2026-11-20)

## D51 The Planner is a Workspace page for planning the week; the Calendar stays the only place time is edited
Date: 2026-11-12 · Status: accepted
- The Workspace Calendar and an entity list's Calendar view are one component; dated items come from the registry. (user)
- Week Target progress is the sum of the week's Block Targets: in the design reference the two sources disagree. (user)
- Rejected: Planner parts only as Dashboard Widgets; dropping the week plan. (user)

## D52 Records can be archived: hidden by default, never deleted, restorable
Date: 2026-11-12 · Status: accepted
- Lists, Widgets and Notifications leave archived records out; the command palette still finds them; an Archive page restores them. Reverses the vision line "no separate archive". (user)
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
- Built-in is each type's core (`packages/shared/src/entities/`); everything else is a custom field. (user)
- Email and Phone stay built in as the phone-book shape; LinkedIn and websites are URL custom fields. Contact Kind is built in so it can sit under the name. (user)
- A fresh install brings starter fields the user can rename, retype, reorder or delete: the useful core plus a few ideas, recurring values as List fields, none that a later feature covers (last contact, follow-ups, applied date, interviews, CV, tags). (user, 2026-11-19)
- A deleted or renamed starter never returns. Rejected: seeding them in SQL per record type.

## D72 Relation fields keep record ids in the record's JSONB and strip them when a record is deleted
Date: 2026-11-15 · Status: accepted
- Why: one place for every custom value, so list, search and export read it alike. Integrity is code, not a foreign key. Rejected: a join table per field, because fields are made at runtime.

## D73 Saved views are rows of their own, storing the whole list state as saved
Date: 2026-11-16 · Status: accepted
- A row keeps parts naming fields or options since deleted, because Undo of the delete brings them back. "All" is the default in code, not a row.
- A stored view never fails to open and a read never rewrites it: an unreadable part is skipped alone, so a later version can still read it. Rejected: checking fields on write; migrating a row when read.

## D74 An Application's Stage is its newest Stage history entry
Date: 2026-11-18 · Status: accepted
- Adding, editing or deleting an entry can therefore move the Stage; the last entry cannot be deleted. A Stage change soon after the newest entry corrects it instead of adding one (Merge Stage Changes): a misclick should not leave a step.
- A Stage used only in history still counts as used: deleting it asks for a replacement. Rejected: refusing two entries in a row with the same Stage, because delete would then need merge rules.

## D75 Pipeline is a built-in saved view found by a key; kanban is a view type on every list
Date: 2026-11-22 · Status: accepted
- Pipeline is a saved view row with a `key`, always a kanban by Stage, not deletable or renamable; its search, filters and sort can be saved. Kanban is a view type on every list, grouped by a single-option or checkbox field the user picks, so a card sits in one column. (user)
- It is not among the Applications tabs, so the tabs need no built-in case and the nav item cannot lead nowhere; its name stays free for a user view. Rejected: a deletable starter view, because once deleted `/pipeline` is an unsaved board and it returns only with an install record; a page defined in code with nothing saved, because it keeps no filters or sort and is not a saved view.
- Rejected: a move menu on cards for phones, because a control inside a link card is clumsy; the Stage changes on the record, touch drag is #84. (user)
- Its hidden Stages, Hide Empty switch and card fields are saved with it too (#93), so hiding a column is a view change with the changed dot and Save. (user, 2026-11-22)

## D76 An Interaction is a record type whose links to Contacts, Applications and Organizations are built in, at least one required; deleting its last linked record deletes it
Date: 2026-11-22 · Status: accepted
- Why a record type: its list, New and record pages, saved views and custom fields come from the generic pages (D32), and it sits in the Entities nav. (user, 2026-11-22)
- Its links are part of the record, in a join table per relation (D12), so one save can require one of them. Rejected: three link types like People on an Application, because those are separate writes and cannot require a link in the same save. (user, 2026-11-22)
- Deleting the last record an Interaction is linked to deletes it too, and one Undo brings both back. Rejected: refusing the delete until it is relinked. (user, 2026-11-22) Rejected: keeping it with no link, because it would break the at-least-one rule.
- An Organization's Interactions include those of its Applications. (user, 2026-11-22)
- Logging must not be a chore and is optional: nothing may break or nag when few Interactions are logged. (user, 2026-11-22)

## D77 Some built-in fields are computed and read-only: an Interaction's name, a Contact's and an Application's Last Contact, an Application's Applied
Date: 2026-11-22, Applied 2026-11-23 · Status: accepted
- An Interaction's name is made from it ("Call with Lena Hartmann"). Rejected: its date, which is already a column and a fact; a summary typed each time, because typing slows logging. (user, 2026-11-22)
- Any date is allowed. One in the future is a planned Interaction: it is listed under Upcoming and does not count in Last Contact. (user, 2026-11-22)
- Applications have a Last Contact too. (user, 2026-11-22)
- Last Contact is a field, not a line on the timeline, so lists sort and filter by it with nothing new, and #22 can add Waiting the same way.
- Applied is read from Stage history, never stored: the first entry in a Stage that is not open after the latest open one, so going back to open and forward again takes the later date. Its picker on the record edits that Stage history entry, so there is one truth. Rejected: a stored date beside the history, because the two could disagree. (user, 2026-11-23)

## D78 Values the app's logic reads are picked by a fixed-list field kind, not an Option list
Date: 2026-11-22 · Status: accepted
- An Interaction's Type (message, call, meeting) and Direction are fixed lists. Rejected: Option lists, because the user could rename what Waiting reads. (user, 2026-11-22)
- Built-in only, not a custom field kind. The Medium, which no logic reads, is an Option list the user edits.

## D79 The record count shows only on desktop list pages, not on a phone or the Pipeline
Date: 2026-11-22 · Status: accepted
- Why: a count wastes a row on a phone. (user, 2026-11-22)
- A choice that "might change". (user, 2026-11-22)
- On a phone it took a full row just for the number. That row stays only for Reset and Save, shown while a view has changes. Desktop list pages keep the count where it was. (user, 2026-11-22)
- Screen readers still hear the number after a search or filter change, through visually hidden text. (user, 2026-11-22)
- Rejected: the count next to the page title, offered and not chosen. (user, 2026-11-22)

## D80 A date filter can hold days from today, stored as `{ days }` and resolved on the browser's local day
Date: 2026-11-23 · Status: accepted
- Each date box holds a day or a signed number of days from today (`{ days: n }`, negative in the past). (user, 2026-11-23) Why: a saved view stays current on later days, and old filters and views read unchanged with no migration. Rejected: a token string such as `"today-7"` in the day slot, a grammar inside a date string; a separate "relative" condition, because it cannot say "before 14 days ago".
- Today is the browser's local calendar day, the zone instants are already read in, so a device in another zone sees its own today; fine for one user. An open list refilters when the day changes.
- The editor gives each box Date, Ago or From Now, with shortcuts Today, Past 7 Days, Past 30 Days and Next 7 Days that write the same shapes as the boxes. Days only: no weeks, months, "this week" or "this month". (user, 2026-11-23) On is a condition and the default for a new date filter.
- After review: a range from N days ago to today prints "past N days" and today to N days ahead "next N days", replacing the "7 days ago to today" of the mock-up the user picked, so chips fit at 360; a second tap on a pressed shortcut clears the filter; Updated filters like every other date field, as nothing had kept it out.

## D81 A Contact's Waiting state reads every Interaction with the Contact, including ones about an Application
Date: 2026-11-23 · Status: accepted
- Why: the design shows it that way. (user, 2026-11-23)
- Applying and the latest Stage change count as activity, so a user who logs nothing still gets sensible states. (user, 2026-11-23) While a thread has a planned Interaction it never reads Quiet.
- Every feature is optional and an unused one stays silent: a user who skips one still has a useful app. It widens D76. (user, 2026-11-23)
- Logging clears the Follow-Ups of the records in its threads, and the toast offers Keep. (user, 2026-11-23)
- A Contact with no past Interaction for Quiet After plus 30 days (`dormantDaysAfterQuiet`) has no state, so one messaged once is not Quiet or Waiting on Me for good; a Follow-Up or a planned Interaction still shows. An Application keeps its state and ends in Closed. Rejected: a setting for the days. (user delegated, 2026-11-23)
- Supersedes: D16, its Contact part (a Contact's personal thread only)
