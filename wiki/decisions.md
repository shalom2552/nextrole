# Decisions

_Kind: history. Read by heading: `grep -n '^## D' decisions.md`._

Each entry says what is in force, why, and what was turned down. How a thing is built is in its code.

## D1 Application is the hub; there is no separate Role entity
Date: 2026-11-10 · Status: accepted
- Why: referrals often have no specific opening yet; a role title and link on the Application covers the rest. One referral mapped to two openings is two Applications. (user)
- Rejected: Role as its own entity, because it only pays off for roles never applied to or applied to twice.

## D3 Pipeline Stages are user-editable, each mapped to a fixed Stage category
Date: 2026-11-10 · Status: accepted
- Why: columns can be added, renamed, reordered and colored from the UI, while stats and waiting logic read the fixed category and survive renames. (user)
- Rejected: a hardcoded status enum, because every new column would need a code change.

## D4 Stack: TypeScript end to end, React SPA, Fastify, PostgreSQL, one Docker stack on the tailnet
Date: 2026-11-11 · Status: accepted
- Frontend: React, Vite, TanStack Router and Query, shadcn/ui (Radix + Tailwind). Backend: Fastify, PostgreSQL, Drizzle with SQL migrations. npm workspaces `apps/web`, `apps/api`, `packages/shared`. PWA: app shell caching only, no offline data. (user)
- Validation is hand-written parsers in `packages/shared`, used by both sides. Zod was planned here and never adopted.
- One Docker stack for building and daily use, reachable on the tailnet through a Tailscale sidecar, so changes can be tested from the phone; app ports bound to 127.0.0.1 only. (user)
- Tailscale state is an `external` volume. Why: lost state means a new certificate per restart, and an earlier setup hit the 5 per hostname per week limit that way (as of 2026-05-25).
- Tailscale login is interactive, once; no auth key in `.env`. (user)
- `TS_ACCEPT_DNS=false`, and in-container calls use `127.0.0.1`. Why: Tailscale's DNS rewrite made `localhost` resolve to `::1` in an earlier setup and broke the health check.
- Why: one language means each schema is defined once; React has the best maintained libraries for kanban, week board, tables and command palette. (user)
- Rejected: Next.js (SSR buys nothing behind a tailnet); SvelteKit (thinner ecosystem); Mantine and MUI (generic look, less control over shared components); Hono and tRPC (Fastify is more mature and handles uploads); FastAPI (two languages duplicate types); SQLite (stats, pg_trgm search and JSONB views favor PostgreSQL); Prisma and Kysely (Drizzle keeps the schema in TypeScript); Tailscale in the app container or on the host (mixes infrastructure into the image, or lives outside the repo); separate dev and prod stacks for now.

## D5 Lint with Biome; test with Vitest, Testing Library and jsdom
Date: 2026-11-11 · Status: accepted
- Why: the repo is on TypeScript 7 and typescript-eslint supports only below 6.1 (as of 2026-11-11); Biome has no TypeScript dependency. Vitest reuses Vite's transform and runs both apps with one runner.
- Formatter and assist are off: issue #3 asked for lint only.
- Rejected: ESLint (the gap above); oxlint (the user picked Biome); happy-dom (jsdom is more complete); node:test for the api (two runners). (user)

## D6 Migrations run in the api on start; credentials live in a gitignored `.env`; the data volume is external
Date: 2026-11-11 · Status: accepted
- Why: a new migration lands on the next reload with no extra step; the one stack holds real data, so its password stays out of git and `docker compose down -v` cannot delete the volume. (user)
- Rejected: a one-shot migrate service (a manual run per migration in dev); credentials in `compose.yaml` (committed).

## D7 Backups run in a `backup` sidecar using `prodrigestivill/postgres-backup-local`, to a host folder
Date: 2026-11-11 · Status: accepted
- Why: a maintained image already does scheduled dumps with retention and a health check; a host folder is visible and easy to copy offsite. (user)
- Rejected: an own script with supercronic (code to own for what the image does); restic (setup not needed yet, still an option for offsite copies); a scheduler inside `api` (mixes infrastructure into the app).

## D8 Routes are code-based, built from the Workspace and entity type lists
Date: 2026-11-11 · Status: accepted
- Why: every URL and its page are traceable in one file; about 10 fixed pages, the rest come from the entity type list. (user)
- Rejected: TanStack file-based routing, because it adds a generated route tree and a Vite plugin for little gain at this size. (user)

## D9 Real-browser checks are on demand, not in `check`
Date: 2026-11-11 · Status: accepted
- Why: a browser run is slow and heavy, and needed only when a change needs eyes. (user)
- Rejected: Playwright tests in `check`; revisit once real screens exist. (user)

## D11 One entity-type registry in `packages/shared` describes every type; api and web extend it by slug
Date: 2026-11-11 · Status: accepted
- Nav, lists, the relation picker, mentions, search, export, Calendar and custom fields all read it. (user)
- Api and web add their part per slug in a typed map, so a missing part is a type error.
- A type is added when its phase builds its table. (user)
- Rejected: one object per type holding everything (pulls Drizzle and lucide into `shared`); entries for types with no table yet (every consumer would need "exists yet" branches).

## D12 Meaningful relations are foreign keys or join tables; generic `(type, id)` links only where "any entity" is the requirement
Date: 2026-11-11 · Status: accepted
- Generic links serve Tasks, Blocks and Tags; everything else is a real foreign key. Why: generic links cannot enforce integrity or cascade. (user)
- Every table has a UUID v7 id, `created_at` and `updated_at`. Why: ids stay unique across types, which generic links, mentions and export rely on. (user) Rejected: serial ids.
- Interactions link many-to-many to Contacts, Applications and Organizations. Rejected: one foreign key each, because a panel call has two people and a recruiter can pitch two roles. (user)

## D13 Option lists share one shape, each in its own table; colors come from an editable Palette
Date: 2026-11-11 · Status: accepted
- Shape: name, position, Palette color, plus extras per list (Stage category, an Organization kind's `can_employ`). (user)
- Fixed meanings that logic depends on stay in code and are not editable: Stage categories, `can_employ`, Interaction kind and direction. (user)
- The Palette is itself an Option list; every color in the app is picked from it, so changing one updates every use. (user)
- Deleting an option in use asks for a replacement and moves its records, or clears it where the field is optional (D71). (user)
- Rejected: one generic options table with a `list` column, because a foreign key there cannot enforce that a Stage is a Stage.

## D14 Users add custom fields to any entity type from the UI
Date: 2026-11-11 · Status: accepted
- Why: the user wants to configure, not ask for code changes. Built-in fields stay in code where logic depends on them. (user)
- Definitions live in one table; values in a JSONB column per entity table, relation values too (D72).
- The registry merges built-in and custom fields, so search, filter, sort, group, views, export and Calendar treat them the same. (user)
- Changing a field's type converts values; when some would be lost, a preview lists them first (D71). (user)
- Rejected: `ALTER TABLE` at runtime, because the database would drift from the typed schema and migrations.

## D15 Every change is undoable through a server change journal; deletes are hard
Date: 2026-11-11 · Status: accepted
- Covers edits, moves, deletes with their cascades and bulk actions. Retention is a fixed 24 hours, not a setting. (user)
- Rejected: soft delete (every query and unique index would have to filter it); delaying deletes in the browser (closing the tab loses or skips the change).

## D16 Waiting state is derived per subject: an Application, or a Contact's personal thread
Date: 2026-11-11 · Status: accepted
- A Follow-up overrides the latest Interaction. Logging an Interaction offers clear (default), keep or move for the subject's Follow-up. (user)
- Rejected: a Thread entity grouped by hand (an extra chore); a per-Interaction "awaiting reply" flag (cannot express Waiting on me). (user)

## D17 One editable calendar component for all dated items
Date: 2026-11-11 · Status: accepted
- The Workspace Calendar shows every dated type with a toggle per type; the Calendar view type on an entity list is the same component for one type. Editable in place; drags snap to a step set in settings. (user)
- Dated items come from the registry, so a new dated type appears without Calendar changes.

## D18 Notes are one rich-text field per record, stored as editor JSON with a mentions table
Date: 2026-11-11 · Status: accepted
- TipTap JSON, a derived plain-text copy for search, and a `mentions` table rebuilt on save for backlinks. (user)
- One notes field per record, not dated note entries: Interactions are already the timeline. (user)
- Rejected: markdown with inline refs, because mentions would be parsed out of text instead of stored as nodes.

## D19 Settings live in a typed single-row table
Date: 2026-11-11 · Status: accepted
- One column per setting, declared once in `packages/shared`. Settings of one record (a Stage's color) live on that record. (user)
- Setting kinds ship complete, before a setting uses each. Why: the Settings page is built finished, not rebuilt as each kind arrives. (user)
- Rejected: key-value or JSON settings, because the database stops checking types and defaults.

## D20 `updated_at` is set by Drizzle in `baseColumns()`, not by a database trigger
Date: 2026-11-11 · Status: accepted
- Why: defined once with no per-table SQL; every write goes through the api, undo included. (user)
- Trap: raw SQL edits leave `updated_at` stale.
- Rejected: a trigger per table, because Drizzle does not generate triggers. (user)

## D24 The change journal is captured by one generic Postgres trigger; undo is a stack with linear redo
Date: 2026-11-11 · Status: accepted
- Why a trigger: it sees writes Postgres makes itself (cascades, SET NULL), which the api never sees. (user)
- The api attaches it after migrations to every table in the schema, so a new table cannot be missed.
- Undo restores the exact before state and is refused when an affected row changed since. Redo is linear: a new change puts every undone change out of reach. (user)
- Writes outside a change fail unless they opt out explicitly. Why: a route that forgets the journal fails its tests instead of shipping an undo gap. (user)
- Rejected: an undo tree (user); journaling in api code (cascades re-implemented per entity) (user); deferrable foreign keys to undo in reverse order (Drizzle cannot declare them; undo orders by foreign key rank instead); skipping unmarked writes silently (user).

## D28 Option lists are declared once in `packages/shared`; each gets its table from one helper and one generic api
Date: 2026-11-11 · Status: accepted
- Extras reuse setting kinds, so an extra gets column, validation and control from there.
- A list joins with its entity's ticket: no table before its feature. (user)
- A save names the options it deletes. Why: a save from a stale list must not drop an option added since.
- Deleting an option in use finds every foreign key pointing at the list from the schema, so a new referencing table needs no extra step.
- Rejected: up/down buttons for reorder, because Kanban and the Dashboard need drag anyway. (user)

## D29 Option lists are edited on the Fields & lists page and from any picker
Date: 2026-11-11 · Status: accepted
- Settings keeps behavior only. The page is named "Fields & lists" because it holds more than Option lists. (user)
- Every picker can add an option from its search and ends in an "Edit list" row. (user)
- Rejected: the editor inside Settings, as #63 first said. (user)

## D31 The rich-text schema lives in `packages/shared`; the api validates documents and derives their plain text
Date: 2026-11-11 · Status: accepted
- Why: the text can never disagree with the document, and a new node (mentions) reaches search with no entity changes. (user)
- Rejected: the client sending both (they could disagree, and the api could not reject invalid documents); a Postgres generated column (SQL cannot keep block breaks or mention labels). (user)

## D32 Entities are generic: registry fields drive validation, storage, api and pages
Date: 2026-11-11 · Status: accepted
- Each field kind has one parser, one storage part and one control and list cell; one api and one set of pages serve every type. (user)
- Field kinds ship complete, before most are used. (user) Relation exists as a custom field only (D72).
- Why: the list toolkit, custom fields, search and export all read the registry, so per-type code would be rebuilt into this anyway.
- A multi option field's link table is `<type>_<field>_links`. Why: `<type>_<field>` reads like the option list's own table. (user)
- Rejected: hand-written table, routes and pages per entity; kinds added by the ticket that first uses them. (user)

## D34 Records: quick create in a dialog or a full page, edited in place, delete at once unless referenced
Date: 2026-11-11 · Status: accepted
- New opens a dialog with the title and option fields; "Open full page" carries what was typed to the new page. (user)
- Delete undoes from the toast; it asks first only when other records point at the record. (user)
- Why: quick capture stays one step and every field stays one click away. (user)

## D35 Record lists use one `DataTable` on `@tanstack/react-table`; every row is one line
Date: 2026-11-12 · Status: accepted
- A table from `md`, a stacked list below. Rows never wrap: text truncates, badges collapse to "+N". Why: tags and hints made rows uneven; the fix belongs in the shared piece, not per cell. (user)
- Columns share the width in proportion to their minimum, so the table scrolls sideways only below the sum of minimums. (user)
- Why the engine: the list toolkit adds sort, filter and grouping as table features.
- Rejected: line clamping or wrapping per cell (rows still change height) (user); hiding columns by priority as the width shrinks (data disappears without notice).

## D37 Page buttons are a typed list that `Page` lays out
Date: 2026-11-12 · Status: accepted
- Why: screens never style their own bar buttons, and extra buttons fold into a menu instead of crowding a phone. (user)
- An action that is not primary is a bordered icon button; only `primary` is filled with a label. Why: bare icons looked like they floated. (user)
- Rejected: a floating action button. (user)

## D38 Every non-confirmation dialog is a `ResponsiveDialog` with a view stack
Date: 2026-11-12 · Status: accepted
- A modal from `md`, a bottom drawer below. A view can push another; dismissing goes back one view first. (user)
- Rejected: a side sheet over the dialog, because two overlays stacked. (user)

## D39 Page width follows the page's kind
Date: 2026-11-12 · Status: accepted
- `collection` is wide, `record` fits two field columns, `config` has a nav rail beside its sections (D56). (user)
- Rejected: one wider width for every page, because inputs and lines of text get too long. (user)

## D44 Help text appears once, on the field it explains
Date: 2026-11-12 · Status: accepted
- Why: one setting carried four lines of explanation (page, section, card, field). (user)
- Exceptions the user asked for, like the design: a Fields & lists section has one short description; an Option list's card has one short hint after its title. (user)
- Rejected: descriptions at every level, because they repeat each other and bury the controls.

## D51 The Planner is a Workspace page for planning the week; the Calendar stays the only place time is edited
Date: 2026-11-12 · Status: accepted
- Planner tabs: Week plan and Routine template. Its day cards open the Calendar. (user)
- Week Target progress is the sum of the week's Block Targets; no separate weekly numbers. Why: in the design reference the two sources disagree and nothing reconciles them. (user)
- Rejected: Planner parts only as Dashboard Widgets; dropping the week plan. (user)

## D52 Records can be archived: hidden by default, never deleted, restorable
Date: 2026-11-12 · Status: accepted
- Lists, Widgets and Notifications leave archived records out; lists have a Show archived toggle; the command palette still finds them, ranked after live ones. (user)
- An Archive page lists them by type with Restore, and finished Applications with Archive all finished. (user)
- Why: chosen by the user when reviewing the design reference; it reverses the vision line "no separate archive".
- Rejected: no archive, telling old records apart by date; an outcomes page that hides nothing. (user)

## D53 Record-level pages show a back arrow and a breadcrumb `<list> > <title>` in the page bar
Date: 2026-11-12 · Status: accepted
- The arrow goes back in history, to wherever the user came from; the breadcrumb says where the record sits. The title truncates first, so the bar stays one line on a phone. (user)
- The current page is the h1, not the breadcrumb primitive's span, so the heading stays the page title.
- Rejected: the arrow going to the parent (the breadcrumb does that); one title only, which the user tried on 2026-11-14 and dropped. (user)

## D54 Density follows the design reference
Date: 2026-11-12 · Status: accepted
- Phones step up a size; inputs stay 16px below `md` so phones do not zoom on focus. (user)
- Rejected: stock shadcn sizes with only colors changed, because the app would not read like the design. (user)

## D56 Config pages: sections in a raised panel, with a rail beside it or tabs above it
Date: 2026-11-12 · Status: accepted
- The sections sit in a raised panel, each group of rows in a card inside it, as in the design. The user asked for the panel back on 2026-11-15 after a day on one flat surface. (user)
- When the main panel is too narrow for the rail, the sections are a row of tabs above the panel, as in the design. An index page with a back arrow per section was tried and dropped on 2026-11-15: the user wanted the tabs back. (user)
- Every section has a title, so the panel never opens untitled. (user)
- One section per view, as sub-routes. Why: a scroll-spy rail over short sections did nothing visible; macOS, GitHub and Linear do the same. (user)
- Rejected: the rail with a right border and its own surface, because it did not read like the design. (user)

## D57 Toasts: one at a time; an Undo button only where a change destroys something; Ctrl+Z undoes any change
Date: 2026-11-12 · Status: accepted
- Undo shows on deletes, archives, bulk changes and field changes that clear values. Other changes get a toast without it, and plain switches none (D71). (user)
- Why: the design reference does it this way. (user)
- Rejected: an Undo button on every toast. (user)

## D58 Below `md` a bottom tab bar and a More sheet replace the sidebar; both draw from the one nav list
Date: 2026-11-12 · Status: accepted
- Why one list: a new tab plugs in with one entry. (user)
- A tab keeps the sidebar's name ("Dashboard", not the design's "Home"), so one page has one name.
- Rejected: keeping a sidebar sheet as well (two ways into the same nav); hiding unbuilt pages from the nav, because the user reviews the placeholders (2026-11-14); the More sheet as a list instead of a grid. (user)

## D59 Values are edited in place and each saves on its own: no Save button, no edit mode
Date: 2026-11-12 · Status: accepted
- A value reads as plain text until pointed at or focused. Typed values save on Enter or blur, Escape reverts; a choice saves at once; an invalid value shows its error and is not saved. (user)
- Holds for record pages, settings and Option list rows. Create flows keep their form and Create button. (user)
- On the Settings page a control keeps its box at rest, as in the design, so rows read as controls; it still saves on its own (2026-11-15). (user)
- Each save is one change, so undo and redo cover every one. (user)
- Rejected: staging edits until a card's Save. (user)

## D60 A record's page: a header with the name and a facts line, a notes box, a fields card, then related cards
Date: 2026-11-12 · Status: accepted
- One layout for every type; each type's registry entry places its fields, so a new type is one entry. (user)
- Actions sit at the header's top right, primary ones first, then the more menu, which holds Delete. Not in the page bar. (user)
- A choice on the facts line reads as its plain value: no badge, no chevron. (user)
- Rejected: hiding empty fields; the Details card alone under the header; chips on the facts line and a resting fill on touch screens (the user disliked the look, 2026-11-14). (user)

## D61 The shell has three nav levels by window width: a tab bar below `md`, an icon rail from `md`, the full sidebar from `lg`
Date: 2026-11-12 · Status: accepted
- The edges are Tailwind's `md` and `lg`, not the design's 720 and 1000px, so one set of breakpoints serves every class.
- Layout inside the main panel follows the panel's width, not the window's.
- Why: the user found the shell buggy when resizing and wants the design's three levels. (user)
- Rejected: each piece checking the window on its own, because the checks disagreed at the edges.

## D62 Option lists show their options as plain text; there is no Color switch
Date: 2026-11-13 · Status: accepted
- Why: the design shows organization kinds as plain text; colored badges are for stages and tags. The per-list Color switch was removed on 2026-11-15: the user did not need it. (user)
- Every option still stores a Palette color, so a list that logic needs colored (Stages, Tags) turns it on in its definition.
- The Colors page stays for now; the user may remove it later. (user)

## D65 Contacts keep fixed Email and Phone; every other way to reach one is a custom field
Date: 2026-11-14 · Status: accepted
- Why: the conventional phone-book shape; the user asked for Email and Phone fixed in code. (user)
- The Contact methods list and its field kind were removed on 2026-11-15: LinkedIn and websites are plain URL custom fields. (user)

## D66 A mention shows its record's live name, greys out when the record is deleted, and cannot create a record
Date: 2026-11-14 · Status: accepted
- Why live: a renamed Contact should read right everywhere at once. The stored label feeds notes search only. (user)
- A mention of a deleted record keeps its last name, greyed and not a link; undoing the delete restores it. Rejected: removing it from every note, because that edits other records and is hard to undo. (user)
- The @ list picks existing records only. (user)
- Backlinks show in a "Mentioned in" card on every record page, hidden when empty. (user)

## D67 Custom fields come after built-ins; built-ins stay locked
Date: 2026-11-15 · Status: accepted
- Built-in fields: no hide, no reorder, no rename. Why: the user sees them as the system's own fields and wants everything else editable. (user)
- A Select field picks an Option list. Rejected: options typed inline per field, because they could not be shared or colored in one place. (user)
- The URL type is labeled "URL", not the design's "Link", which the glossary uses for record links. (user)
- Custom fields show in Details only: not on the facts line, not in the quick-create dialog.

## D68 Fields & lists is organized by record type; a field opens in a sheet; users make their own lists
Date: 2026-11-15 · Status: accepted
- One Fields section with a switch between record types, each listing every field in record order, then Lists, then Colors. Why: every mature CRM checked starts from the record type; a nav entry per type would grow with every new type (2026-11-15). (user)
- Users make their own Option lists, on the Lists section or from a field. (user)
- Built-in fields are the core only: Organization Name, Kind, Location and About; Contact Name, Email, Phone and About. Everything else is a custom field the user adds (2026-11-15, reversing the wider built-in set). (user)
- Deleting a list a field uses is blocked and names the fields.

## D69 A field's kind is called its "Type"; values are pressed to edit
Date: 2026-11-15 · Status: accepted
- Why "Type": as in Notion and Airtable, and it no longer clashes with the Kind field on Organizations and Contacts. (user)
- Press a value (Type, list) to change it; no separate "Change" or "Edit" buttons. (user)
- The type that picks from an Option list is "Select", with an "Allow multiple" switch. (user)
- Number fields stay numbers so filters can compare them. (user)

## D70 Lists open in a sheet from an index
Date: 2026-11-15 · Status: accepted (the sheet's place and layout: D73)
- Index rows show name and option count. The sheet holds the options, "Used by" as plain pills below them, and Delete. (user)
- A list used by a built-in field says "Built-in" in its sheet and offers no Rename or Delete; its options stay editable.
- `/fields/lists/<slug>` opens the index with that sheet open, so links keep working.
- Why: a page per small list was mostly empty and repeated its title three times. Attio, HubSpot, Airtable and Monday edit options in a panel.

## D71 Fewer confirms, lists made where you are
Date: 2026-11-15 · Status: accepted
- A type change that clears nothing saves at once; the loss preview shows only when values would clear, and the change gets an Undo toast. (user)
- A new Select field defaults to a new list named after the field, created only on save. Every List picker has a "New list" row. (user)
- Deleting a field with values keeps the confirm and adds Undo. (user)
- Plain switches save silently. (user)
- Deleting an option in use offers "Clear" beside "Move to" on fields that are not required. (user)

## D72 Relation fields keep record ids in the record's JSONB and strip them when a record is deleted
Date: 2026-11-15 · Status: accepted
- Why: one place for every custom value, so list, search and export read it alike. Rejected: a join table per field, because fields are made at runtime.
- Integrity is code, not a foreign key: a write holds the target rows, a delete strips the id from every value in the same change.
- Trap: undoing an older change that added a target can leave an id nothing holds, since the journal checks foreign keys only. Reads drop ids that no record has.
- A type change into a Relation clears every value; out of one, titles carry over as text.

## D73 From `xl`, a field or list opens in a panel docked beside the rows
Date: 2026-11-15 · Status: accepted
- The panel sits at the config panel's right; the rows stay usable, and pressing another row swaps it. Below `xl` it is the modal, below `md` the bottom sheet, as before. Why: the rows only filled the left of a wide window, and a modal hid them. (user)
- Escape from the rows or the panel closes it, as it would a modal.
- A list's panel: its name is the title, pressed to rename (no Name row); an Options card, then a Used by card whose rows open each field; Delete in the footer. A field's panel keeps its Name row. (user)
- Each field has an address, `/fields/<type>/<field key or id>`, like a list's, so Used by rows link to it.
- Rejected: a slide-over sheet over a dimmed page, because it hides the rows like the modal did. Rejected: tabs or a summary line for Used by, because sections read clearer (demo, 2026-11-15). (user)
- Supersedes: D70's "Used by as plain pills".
