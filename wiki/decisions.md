# Decisions

_Kind: history. Read by heading: `grep -n '^## D' decisions.md`._

## D1 Application is the hub; there is no separate Role entity
Date: 2026-11-10 · Status: accepted
- Why: referrals often have no specific opening yet; a role title and link on the Application covers the rest. One referral mapped to two openings is two Applications. (user)
- Rejected: Role as its own entity, because it only pays off for roles never applied to or applied to twice.

## D3 Pipeline Stages are user-editable, each mapped to a fixed Stage category
Date: 2026-11-10 · Status: accepted
- Why: columns can be added, renamed, reordered and coloured from the UI, while stats and waiting logic read the fixed category (`open`, `active`, `won`, `lost`) and survive renames. (user)
- Rejected: a hardcoded status enum, because every new column would need a code change.

## D4 Stack: TypeScript end to end, React SPA, Fastify, PostgreSQL, one Docker stack on the tailnet
Date: 2026-11-11 · Status: accepted
- Frontend: React + TypeScript + Vite SPA, TanStack Router and TanStack Query. UI: shadcn/ui (Radix + Tailwind). (user)
- Backend: Node TypeScript, Fastify + Zod. Database: PostgreSQL, Drizzle ORM with drizzle-kit SQL migrations. (user)
- Layout: npm workspaces `apps/web`, `apps/api`, `packages/shared`; Zod schemas live in `shared` and type both API and frontend. (user)
- PWA: vite-plugin-pwa, app shell caching only, no offline data. (user)
- Serving: Tailscale sidecar container with declarative `tailscale serve` HTTPS; app ports bound to 127.0.0.1 only. (user)
- One Docker stack for building and daily use, reachable on the tailnet, so changes can be tested from the phone. Can split into dev and prod stacks later. (user)
- Tailscale state lives in an `external` named volume so `docker compose down -v` keeps node identity and cert. Why: lost state means a new Let's Encrypt cert per restart; an earlier setup hit the 5 certs per hostname per week limit this way (as of 2026-05-25).
- Tailscale login is interactive in the browser, once; no auth key in `.env`, no ephemeral nodes. (user)
- `TS_ACCEPT_DNS=false`, and in-container calls use `127.0.0.1`. Why: in an earlier setup, Tailscale's DNS rewrite made `localhost` resolve to `::1` and broke the health check.
- Why: one language means each schema is defined once (engineering, Single source of truth); React has the best maintained libraries for kanban, week board, tables and command palette; the Tailscale setup is already proven in earlier setups. (user)
- Rejected: Next.js, because SSR buys nothing behind a tailnet. SvelteKit, because of a thinner library ecosystem.
- Rejected: Mantine and MUI, because of a generic look and less control over shared components.
- Rejected: Hono and tRPC, because Fastify is more mature and handles Document uploads well. Python FastAPI, because two languages duplicate types.
- Rejected: SQLite, because stats, search (pg_trgm) and saved views (JSONB) favour PostgreSQL. Prisma and Kysely, because Drizzle keeps the schema in TypeScript as the single source.
- Rejected: Tailscale inside the app container, because it mixes infrastructure into the app image. Host `tailscale serve`, because it lives outside the repo.
- Rejected: separate dev and prod stacks for now, because one stack is simpler and the user wants phone testing during development.

## D5 Lint with Biome; test with Vitest, Testing Library and jsdom
Date: 2026-11-11 · Status: accepted
- Why: the repo is on TypeScript 7 and typescript-eslint only supports TypeScript below 6.1, so ESLint would need a second TypeScript install. Biome has no TypeScript dependency. (as of 2026-11-11)
- Why: Vitest reuses Vite's transform and runs both apps with one runner.
- Biome formatter and assist are off in `biome.json`, because issue #3 asked for lint only. Turning on formatting is its own choice.
- Rejected: ESLint + typescript-eslint, because of the TypeScript 7 gap above.
- Rejected: oxlint; the user picked Biome when offered both, no further reason given. (user)
- Rejected: happy-dom, because jsdom is the more complete DOM. node:test for the API, because two runners.

## D6 Migrations run in the api on start; database credentials live in a gitignored `.env`; the data volume is external
Date: 2026-11-11 · Status: accepted
- Why: `api` applies pending Drizzle migrations before it listens, so a new migration lands on the next hot reload with no extra step. (user)
- Why: the one stack holds real data (decisions D4), so its password stays out of git. (user)
- The data volume is `external`, so `docker compose down -v` cannot delete it; a fresh setup creates it once (README). Why: the stack holds real data and backups are not built yet (issue #5). (user)
- Rejected: a separate one-shot migrate service, because a new migration in dev would need a manual run or restart.
- Rejected: credentials fixed in `compose.yaml`, because they would be committed.

## D7 Database backups run in a `backup` sidecar using `prodrigestivill/postgres-backup-local`, to a host folder
Date: 2026-11-11 · Status: accepted
- Why: a maintained image already does scheduled `pg_dump` with daily, weekly and monthly retention and a health check (engineering, Reuse before build). (user)
- Why: default location `./backups` bind mount is visible on the host and easy to copy offsite; `BACKUP_DIR` points it elsewhere. (user)
- Why uid 1000: dumps are owned by the host user, not root; the `node` image makes the same assumption.
- Rejected: own script with supercronic, because it is code we would own and test for what the image already does.
- Rejected: restic, because repo init and password add setup the user did not need yet. It stays an option for #42 or offsite copies.
- Rejected: scheduler inside `api`, because it mixes infrastructure into the app image and needs a Postgres client there.

## D8 Routes are code-based: `createAppRouter` builds them from the Workspace and entity type lists
Date: 2026-11-11 · Status: accepted
- Why: every URL and its page are traceable in one file (engineering, Explicit over implicit); about 10 fixed pages, the rest come from the entity type list. (user)
- Rejected: TanStack file-based routing, because it adds a generated `routeTree.gen.ts` and a Vite plugin for little gain at this size. Switching later only changes where pages are registered. (user)

## D9 Real-browser checks are on demand, not in `check`
Date: 2026-11-11 · Status: accepted
- Agents drive the running app with Playwright in a `browser` service behind a compose profile; `check` stays lint, typecheck and jsdom tests. (user)
- Why: a browser run is slow and heavy; it is needed only when a change needs eyes (layout, phone width). (user)
- Rejected: Playwright tests in `check`, because layout of placeholder pages does not justify the cost yet; revisit once real screens exist. (user)

## D11 One entity-type registry in `packages/shared` describes every type; api and web extend it by slug
Date: 2026-11-11 · Status: accepted
- Each entry: slug, labels, title field, fields with a kind (and a role `start`/`end`/`due` for dates), searchable fields, capabilities (`taggable`, `linkable`, `inNav`). Nav, list toolkit, relation picker, @mentions, Ctrl+K, export, Calendar and custom fields all read it. (user)
- The api adds table and routes, the web adds icon and pages, each as `Record<Slug, ...>`, so a missing piece is a type error.
- A type is added when its phase builds its table; the entry shape is final now (engineering, Built to expand). (user)
- Rejected: one object per type holding everything, because it pulls Drizzle and lucide into `shared`.
- Rejected: entries for types whose tables do not exist yet, because every consumer would need "exists yet" branches.

## D12 Meaningful relations are foreign keys or join tables; generic `(type, id)` links only where "any entity" is the requirement
Date: 2026-11-11 · Status: accepted
- Generic links serve Tasks, Blocks, Tags and @mentions; everything else (Application to Organization, Interaction to Contact, Source referrer, ...) is a real foreign key. (user)
- Why: generic links cannot enforce integrity or cascade.
- Every table has a UUID v7 id (`uuidv7()` in Postgres 18), `created_at` and `updated_at`. Why: ids stay unique across types, which generic links, mentions and export rely on. (user)
- Rejected: serial ids, because they collide across types once links are generic.
- Interactions link many-to-many to Contacts, Applications and Organizations, at least one link. Rejected: one foreign key each, because a panel call has two people and a recruiter can pitch two roles. (user)

## D13 Option lists share one shape, each in its own table; colours come from an editable palette
Date: 2026-11-11 · Status: accepted
- Option lists: Stages, Source channels, Organization kinds, Contact types, contact method kinds, Interaction mediums, work modes, Application roles; later Document kinds, Interview step types. Shape: name, position, palette colour, plus extras per list (Stage category, the Organization kind `can_employ` flag). (user)
- A picker with 7 or more options quick-adds a value from its search; shorter lists add through the picker's Edit list row. Deleting a value in use asks for a replacement and moves its records. (user)
- Fixed meanings logic depends on stay in code and are not editable: Stage categories, `can_employ`, Interaction kind and direction. (user)
- The palette is itself an option list; every colour in the app is picked from it, so changing one updates every use. (user)
- Rejected: one generic options table with a `list` column, because a foreign key there cannot enforce that a Stage is a Stage.

## D14 Users add custom fields to any entity type from the UI
Date: 2026-11-11 · Status: accepted
- Why: the user wants to configure, not ask for code changes. Built-in fields stay in code where logic depends on them. (user)
- Definitions live in one table (entity type, key, label, kind, position), editable from the UI. Values live in a JSONB column per entity table; relation values too (D72).
- Kinds: text, long text, number, date (optional time), checkbox, URL, email, phone, single option, multi option, relation. (user)
- The registry merges built-in and custom fields, so search, filter, sort, group, views, export and Calendar treat them the same. (user)
- Changing a field's kind converts values; when some would be lost, a dialog lists them first. Built-in fields can be hidden and reordered but not renamed, so the UI keeps glossary terms. (user)
- Rejected: `ALTER TABLE` at runtime, because the database would drift from the typed schema and migrations.

## D15 Every change is undoable through a server change journal; deletes are hard
Date: 2026-11-11 · Status: accepted
- Each write records before and after state; undo writes the before state back. Undo with Ctrl+Z, or the toast's Undo where decisions D57 offers it, covering edits, moves, deletes with their cascades, and bulk actions. Retention is a fixed 24 hours, not a setting (2026-11-14). (user)
- Confirm dialogs remain only where an action affects other records (cascades, deleting an option in use). (user)
- Rejected: soft delete, because every query and unique index would have to filter it.
- Rejected: delaying deletes in the browser, because closing the tab inside the window loses or skips the change.

## D16 Waiting state is derived per subject: an Application, or a Contact's personal thread
Date: 2026-11-11 · Status: accepted
- A Contact's personal thread is its Interactions not about any Application. Only Applications in `open` or `active` Stages have a state. (user)
- A Follow-up overrides the latest Interaction. Logging an Interaction offers clear (default), keep or move for the subject's Follow-up. (user)
- Rejected: a Thread entity grouped by hand, because it is an extra chore. A per-Interaction "awaiting reply" flag, because it cannot express Waiting on me. (user)

## D17 One editable calendar component for all dated items
Date: 2026-11-11 · Status: accepted
- The Workspace Calendar (Day, Week, Month) shows every dated type with a toggle per type; the Calendar view type on an entity list is the same component for one type. (user)
- Fully editable in place: drag, resize, click to edit or create; drags snap to a step set in settings. (user)
- Dated items come from the registry's date roles (decisions D11), so a new dated type appears without Calendar changes.
- Time is edited only on the Calendar; the week is planned on the Planner (decisions D51).

## D18 Notes are one rich-text field per record, stored as editor JSON with a mentions table
Date: 2026-11-11 · Status: accepted
- TipTap (ProseMirror) JSON, a derived plain-text copy for search, and a `mentions` table (from record, to record) rebuilt on save for backlinks. Typing @ opens the shared search. (user)
- One notes field per record, not dated note entries: Interactions are already the timeline. (user)
- Rejected: markdown with inline refs, because mentions would be parsed out of text instead of stored as nodes.

## D19 Settings live in a typed single-row table
Date: 2026-11-11 · Status: accepted
- One column per setting (Quiet days, grace window, Calendar snap step, ...), with defaults. Settings of one record (a Stage's colour) live on that record. (user)
- Rejected: key-value or JSON settings, because the database stops checking types and defaults.

## D20 `updated_at` is set by Drizzle in `baseColumns()`, not by a database trigger
Date: 2026-11-11 · Status: accepted
- Why: defined once with no per-table SQL; every write goes through the api and Drizzle, undo included (decisions D15). (user)
- Trap: raw SQL edits (psql, hand-written bulk fixes) leave `updated_at` stale.
- Rejected: a Postgres trigger per table, because Drizzle does not generate triggers and each migration would need hand-written SQL. (user)

## D24 The change journal is captured by one generic Postgres trigger; undo is a stack with linear redo
Date: 2026-11-11 · Status: accepted
- A row trigger on every journaled table writes before and after JSON into `change_rows`, keyed by a transaction-local change id the api sets. Why: it sees writes Postgres makes itself (cascades, SET NULL), which the api never sees. (user)
- Triggers are attached by the api after migrations, to every table in `schema.ts`. Why: no per-table SQL (as decisions D20), and a new table cannot be missed.
- Undo restores the exact before state, `updated_at` included, and is refused when any affected row changed since. A toast's Undo (where decisions D57 offers it) undoes its own change; Ctrl+Z undoes the latest not yet undone. (user)
- Ctrl+Shift+Z redoes the last change undone, writing its after state back under the same check; linear, not a tree: a new change puts every change undone before it out of reach. (user) The change keeps its journal row and place, so undo and redo walk one stack.
- Rejected: an undo tree, because redo should stay linear. (user)
- Rejected: journaling in api code, because cascades would have to be re-implemented per entity and a missed child would be lost on undo. (user)
- Rejected: deferrable foreign keys to undo in reverse journal order, because Drizzle cannot declare them; undo orders by foreign key rank instead.

## D26 Writes outside a change fail; system writes opt out explicitly
Date: 2026-11-11 · Status: accepted
- The journal trigger raises on a write to a journaled table with no change id, unless `jobtracker.unjournaled` is on. Why: a route that forgets `journal.record` fails its tests instead of silently shipping an undo gap. (user)
- Migrations run on a connection with the flag on, so seed data still loads on an existing database.
- Rejected: skipping unmarked writes silently, because nothing would catch a missing wrapper. (user)

## D27 Each setting is declared once in `packages/shared`; setting kinds ship complete, not when first used
Date: 2026-11-11 · Status: accepted
- A setting's definition gives its column, validation and control; its place on the page is a card in `settingsLayout`.
- Kinds `integer`, `boolean` and `select` ship now, before any setting uses the last two, each one file per app part. Why: the Settings page is built finished, not shaped by its one setting (engineering, Built to expand). (user)
- The single row is created by the api on first read, as a system write (decisions D26).
- Rejected: adding kinds when a setting first needs one, because the page would be rebuilt as each arrives. (user)

## D28 Option lists are declared once in `packages/shared`; each gets its table from one helper and one generic api
Date: 2026-11-11 · Status: accepted
- `optionLists` holds each list's slug, labels, colour source and extras; extras reuse setting kinds, so an extra such as Stage category gets column, validation and control from the setting kind code (decisions D27).
- Lists join with their entity's ticket; #63 ships the mechanism and the Palette only. (user)
- Why: same as entity types (decisions D11), no table before its feature.
- Every option has a Palette colour; a new option gets the next one in turn. (user)
- The Palette itself stores a hex per colour and is seeded by migration.
- A save names the options it deletes. Why: a save from a stale list must not drop an option added since.
- Deleting an option in use moves its records to a chosen replacement: every foreign key pointing at the list's table is found from the schema, so a new referencing table needs no extra step.
- Option and multi option fields in the registry name their list (`list`).
- Rejected: up/down buttons for reorder, because Kanban and the Dashboard need drag anyway; dnd-kit. (user)

## D29 Option lists are edited on the Fields & lists page and from any picker
Date: 2026-11-11 · Status: accepted
- Settings keeps behaviour only; the Fields & lists page (sidebar footer, decisions D48, D63) shows the Palette and every list as cards. (user)
- A picker shows a "Search or create" field only with 7 or more options (a typed name not in the list is added at once, undoable); shorter lists are a plain menu. Every picker ends in an "Edit list" row (decisions D38). (user)
- Each add, rename, color, reorder and delete saves at once, one undo step each (decisions D59); deleting an option in use asks for its replacement first. (user)
- Rejected: the editor inside Settings, as #63 first said. (user)

## D31 The rich-text schema lives in `packages/shared`; the api validates documents and derives their plain text
Date: 2026-11-11 · Status: accepted
- One extension list (StarterKit) serves the web editor and the api, so `packages/shared` depends on `@tiptap/core` and `@tiptap/starter-kit` (no React). (user)
- The client sends the document only; the api rejects documents the schema cannot read, stores the normalized document and derives the text. Why: the text can never disagree with the document, and @mentions (#65) add one extension whose label then reaches search with no entity changes. (user)
- Two columns per field, `<key>` jsonb and `<key>_text` text, both null when empty. Why: search and "has notes" filters read a plain column.
- Rejected: the client sending both, because the stored text could disagree with the document and the api could not reject invalid ones. (user)
- Rejected: a Postgres generated column, because SQL cannot keep block breaks or mention labels. (user)

## D32 Entities are generic: registry fields drive validation, storage, api and pages
Date: 2026-11-11 · Status: accepted
- Each field kind has one parser (shared), one storage part (api) and one control and list cell (web); one api (`/api/entities/:slug`) and one set of list, new and record pages serve every type. A type adds only its registry entry, tables and icon. (user)
- Why: the list toolkit, custom fields (decisions D14), search and export all read the registry, so per-type code would be rebuilt into this anyway.
- A multi option field is a link table named `<type>_<field>_links`. Why: `<type>_<field>` (`organizations_kind`) reads like the option list's own table (`organization_kinds`). (user)
- Rejected: hand-written table, routes and pages per entity, because Contacts, Applications and the rest would repeat them. (user)

## D33 Field kinds ship complete now; relation arrives with its picker
Date: 2026-11-11 · Status: accepted
- All kinds but relation get parser, columns, control and cell with #10, before most are used; date takes `time` for a date and time. (user)
- A relation needs its target type, so it exists as a custom field only (D72).
- Exception: `labeledValues` (decisions D65) was added with #11, after this; it is generic, so later types reuse it.
- Rejected: kinds added by the ticket that first uses them, because forms and lists would be reworked as each arrives. (user)

## D34 Records: quick create in a dialog or a full page, edited in place, delete at once unless referenced
Date: 2026-11-11 · Status: accepted
- New opens a dialog with the title and option fields; "Open full page" carries them to the record page as a draft, saved with Save. (user)
- The record page edits each value in place (decisions D59), laid out per decisions D60. (user)
- Delete (placed per decisions D60) undoes from the toast; it asks first only when other records point at the record (decisions D15). (user)
- Why: quick capture stays one step and every field stays one click away. (user)

## D35 Record lists use one `DataTable` on `@tanstack/react-table`; every row is one line
Date: 2026-11-12 · Status: accepted
- `DataTable` (headless `@tanstack/react-table` under the shadcn `Table`) shows every record list: a table from `md`, a stacked list below. (user)
- Rows never wrap: columns size per decisions D43, text truncates, option badges collapse to "+N". (user) Why: tags and hints made rows taller and uneven; the fix belongs in the shared pieces, not per cell. (user)
- Why the engine: the list toolkit (#13 to #15) adds sort, filter and grouping as table features without rewriting the table. (user)
- Rejected: line clamping or wrapping per cell, because rows still change height. (user)

## D37 Page buttons are a typed list that `Page` lays out
Date: 2026-11-12 · Status: accepted
- Below `sm` every action is an icon button. Past three actions (two below `sm`) the rest go into a "More actions" menu. Button look: decisions D42. (user)
- Why: screens never style their own bar buttons, and more buttons cannot crowd the bar on a phone. (user)
- Rejected: a floating action button. (user)

## D38 Every non-confirmation dialog is a `ResponsiveDialog` with a view stack
Date: 2026-11-12 · Status: accepted
- Hung near the top from `md`, a bottom drawer below; the viewport's `interactive-widget=resizes-content` keeps it above the Android keyboard. (user)
- A view can push another: back arrow and the top title; views below stay mounted with their drafts; leaving a view with unsaved edits asks first. Dismissing goes back one view before it closes the dialog.
- "Edit list" in a picker pushes the list editor inside a dialog, or opens it in its own dialog elsewhere. (user)
- Rejected: a side sheet over the dialog, because two overlays stacked. (user)

## D39 Page width follows the page's kind
Date: 2026-11-12 · Status: accepted
- `collection` is wide (capped at 1536px), `record` fits two field columns, `config` is a nav rail beside the sections on the main panel (decisions D56). Below `lg` the others are one column. (user)
- Rejected: one wider width for every page, because inputs and lines of text get too long. (user)

## D42 Actions that are not primary are bordered icon buttons
Date: 2026-11-12 · Status: accepted
- A record's actions sit at the top right of its header (decisions D60).
- Every action that is not primary is a bordered icon button; only `primary` gives a filled button with its label, even when alone. Why: bare icons looked like they floated (user); a per-action flag is explicit where "a lone action keeps its label" changed with the count.

## D43 Table columns fill the width in proportion to their minimum width; the table scrolls only below the sum
Date: 2026-11-12 · Status: accepted
- The table must fit its space instead of scrolling sideways when there is room. (user) Each kind gives a column `minWidth`; columns share the width in that proportion, so the table only scrolls when narrower than all minimums together.
- Rows still never wrap (decisions D35): cells truncate.
- Rejected: column priorities that hide columns as the width shrinks, because data disappears without notice; offered to the user as the alternative.

## D44 Help text appears once, on the field it explains
Date: 2026-11-12 · Status: accepted
- Settings and Lists read lean: one setting carried four lines of explanation (page, section, card, field). (user)
- Settings sections and cards have no description; settings and list extras keep theirs (shown under the label, or as the column header's tooltip). Since 2026-11-13 a Fields & lists tab's section has one short description under its title, like the design (D63). (user)
- An Option list's card carries one short hint after its title in the header row, like the design (`hint` in its definition). The user asked for it (2026-11-12, design parity). (user)
- Rejected: descriptions at every level, because they repeat each other and bury the controls.

## D45 Generated shadcn pieces merge classes with the app's own `cn`, which knows the tokens
Date: 2026-11-12 · Status: accepted
- Why: type roles, spacing steps and sizes are Tailwind theme variables (`text-card-title`, `gap-fields`, `h-bar`). The `cn` package's default merger does not know custom names, so a role passed to a generated piece kept its own `text-base font-medium leading-snug` and CSS order decided.
- The app's merger is `createCn` taught the token names, a type role replacing size, weight and leading (`apps/web/src/lib/utils.ts`). `resolve.alias` in `apps/web/vite.config.ts` points the bare `cn` import at it, so generated files stay as the CLI wrote them. (user)
- Rejected: hand-editing generated files, because the CLI owns them (user); a wrapper per primitive, because it doubles every piece; `paths` in tsconfig, because in dev Vite's dep optimizer resolves the installed package first.

## D48 The sidebar entry and page are named Fields & lists; its tabs keep Lists and Colors
Date: 2026-11-12 · Status: accepted
- Sidebar entry and page title "Fields & lists" (sliders-horizontal icon), routes `/fields`, `/fields/lists`, `/fields/colors`; `/fields` opens the first tab, no redirect from `/lists`. Why: the page holds more than Option lists (Colors, later Fields), so "Lists" named one tab as the whole. (user)
- Code says Fields for the page and Lists for the Option lists tab.

## D51 The Planner is a Workspace page for planning the week; the Calendar stays the only place time is edited
Date: 2026-11-12 · Status: accepted
- Planner tabs: Week plan (day summary, week goals, focus Applications, last-week review) and Routine template. Its day cards open the Calendar. (user)
- Week Target progress is the sum of the week's Block Targets; no separate weekly Target numbers or per-week overrides. (user) Why: in the design reference the two sources disagree and nothing reconciles them.
- Why: chosen by the user over the options below when reviewing the design reference.
- Rejected: Planner parts only as Dashboard Widgets with no Planner page; dropping the week plan. (user)

## D52 Records can be archived: hidden by default, never deleted, restorable
Date: 2026-11-12 · Status: accepted
- Any record can be archived. Lists, Dashboard Widgets and Notifications leave archived records out; lists have a Show archived toggle; the command palette still finds them, marked and ranked after live ones. (user)
- An Archive page lists archived records by type with Restore, and finished Applications (`won` or `lost` Stage) with Archive all finished. (user)
- Why: chosen by the user over the options below when reviewing the design reference; it reverses the vision line "no separate archive".
- Rejected: no archive, telling old records apart by date. Rejected: an outcomes page that hides nothing. (user)

## D53 Record-level pages show a back arrow and a breadcrumb `<list> > <title>` in the page bar
Date: 2026-11-12 · Status: accepted
- `Page` takes a `parent` (label and link). The bar shows a back arrow, then the parent as a link, a chevron, then the title as the h1; the parent reads quieter than the title. Pages without a parent show the title alone. Record and new record pages pass their type's list. (user)
- The arrow goes back in the tab's history, to wherever the user came from (another record, a search), not up the breadcrumb; opened with no history in the app it goes to the parent. (user) The breadcrumb says where the record sits. (user)
- The parent and separator never shrink; the title truncates, so the bar stays one line on a phone. (user)
- Built on the shadcn `breadcrumb` primitive (nav landmark, ordered list); the current page is the h1 with `aria-current="page"`, not the primitive's `BreadcrumbPage` span, so the heading stays the page title and no fake disabled link wraps it.
- Why: the design reference has both, and the user approved the arrow on 2026-11-12. Chevron and quieter parent follow the design reference.
- Rejected: the arrow going to the parent, because the breadcrumb already does that. (user)
- Rejected (2026-11-14): one title only (phone "< Organizations" back, desktop parent crumb, name only in the header), because the user tried it and kept the arrow plus breadcrumb. (user)

## D54 Density follows the design reference
Date: 2026-11-12 · Status: accepted
- Sizes and the type scale are in `apps/web/src/index.css` (Tailwind's own `text-xs`, `text-sm` and shadows are re-tuned there so generated pieces follow without hand edits). Phones step up a size; inputs stay 16px below `md` so phones do not zoom on focus. (user)
- Why: the user chose the design reference's density over the stock Card size kept on 2026-11-11. (user)
- Rejected: keeping stock card and control sizes with only colors changed, because the app would not read like the design. (user)

## D56 Config pages: an icon rail beside the sections, which sit on the main panel
Date: 2026-11-12 · Status: accepted
- The `PageNav` rail (an icon per item, no border) sits at the main panel's left; the sections sit beside it with no surface of their own, so the cards sit straight on the main panel (one surface, updated 2026-11-14), content capped at `--spacing-panel`. When the main panel is narrower than `--container-rail-beside` the rail is a sideways bar above the sections, which sit closer to the edges. (user)
- Every section has a title, the Colors tab's included, so the panel never opens untitled. (user)
- Why: the design reference lays config pages out this way; the user chose it on 2026-11-12. (user)
- Rejected: the rail with a right border and the cards on the main panel, because it did not read like the design. (user)

## D57 Toasts: one at a time at the bottom center; an Undo button only on deletes, archives and bulk changes; Ctrl+Z undoes any change
Date: 2026-11-12 · Status: accepted
- A new toast replaces the last. With Undo it stays 6.5s, without 2.8s, as in the design reference. (user)
- A write offers Undo through `useUndoableMutation`'s `undoable`: a record delete, and an option list save that deletes options. Archive (#76) and bulk actions (#73) pass it when built.
- Edits and other changes get a toast without the button; Ctrl+Z still undoes them (decisions D24). (user)
- Why: the design reference does it this way; the user chose it on 2026-11-12. (user)
- Rejected: an Undo button on every toast, because it did not follow the design. (user)

## D58 Below `md` a bottom tab bar and a More sheet replace the sidebar; both draw from the one nav registry
Date: 2026-11-12 · Status: accepted
- Below `md` the sidebar gives way to a tab bar fixed to the bottom: the nav entries marked `phoneTab`, then More, which opens a bottom sheet with every other entry. From `md` the sidebar (decisions D61).
- One `Nav` (`apps/web/src/shell/nav.ts`) feeds the sidebar, the tab bar and the sheet; adding a tab is `phoneTab: true` on an entry. Why: the user wants new tabs to plug in with one entry. (user)
- Only destinations that have a page link: Dashboard, Calendar, Pipeline as tabs. The design reference's Planner tab, profile row, theme switch, search, counts and Log stay out until built.
- The tab keeps the sidebar's name ("Dashboard", not the design reference's "Home"), so one page has one name.
- Why: the design reference does it this way; the user chose to build it on 2026-11-12. (user)
- Rejected: keeping the sidebar sheet behind a page bar button as well, because the More sheet already reaches every entry and two ways into the same nav compete.
- Rejected (2026-11-14): hiding unbuilt pages from the nav so phone tabs are built pages only, because the user reviews the placeholder pages and builds them soon. Also rejected: the More sheet as a 48px list instead of the grid. (user)

## D59 Values are edited in place and each saves on its own: no Save button, no edit mode
Date: 2026-11-12 · Status: accepted
- A value reads as plain text; pointing at it gives a soft fill, focus gives its input's box. A typed value saves on Enter or on leaving the field, and Escape puts it back; a choice (checkbox, picker, color) saves at once. An invalid value shows its error at the field and is not saved. (user) One piece does it everywhere: `InlineField` (`apps/web/src/components/InlineField.tsx`).
- Option list rows, on the Fields & lists page and in a picker's editor: each add, rename, color, reorder and delete saves at once; rows run edge to edge, ruled apart; under them the add row is a plain input ("Add option", updated 2026-11-14); a badge preview sits at the row's right (from `sm`, only when the list's color is on, updated 2026-11-14); a delete's toast names the option and keeps its Undo (decisions D57). (user)
- Record pages: always editable in place (the name in the header, every Details field, notes); no Edit button, no edit mode; Delete stays. Create flows (the dialog, the new record page) keep their form and Create button. (user)
- Settings: each setting saves when changed; no card Save. (user)
- Each save is one change, so Ctrl+Z and Ctrl+Shift+Z cover every one (decisions D24). (user)
- Why: the user wants fields that do not look like edit mode until used, which makes edit mode unnecessary; the design reference edits this way. (user)
- Rejected: staging edits until a card's Save, because the user chose in-place saves on 2026-11-12. (user)

## D60 A record's page: a header with the name and a facts line, a notes box, a fields card, then related cards
Date: 2026-11-12 · Status: accepted
- One layout for every record type (`RecordLayout`): the type's icon in a tile, the name large, and a facts line under it; the notes box; a fields card under the small grey label "Details", each property's label left and value right, as many to a row as fit, long text across all; under it, room for cards of related records (Applications, People, Documents), empty until they exist. (user)
- Each type's registry entry places its fields (`recordPage` in `packages/shared`: `facts`, `notes`); the title field is the name, every other field goes to the card in declared order, so a new type is one entry. (user)
- The record's actions sit at the header's top right, on the name's row: primary ones (a future "New application") first, then the more menu (`⋯`), always in the corner, which holds Delete. Not in the page bar. (user)
- A choice on the facts line reads as its plain value: no badge, no chevron. (user)
- Rejected: hiding empty fields. (user)
- Why: the design reference lays record pages out this way, and the user wants the app to look like it. (user)
- Rejected: the Details card alone under the header, and the record's actions as bordered buttons on that card. (user)
- Rejected (2026-11-14): chips on the facts line and a resting fill on Details values under `pointer: coarse`, because the user disliked the look; plain facts stand. (user)

## D61 The shell has three nav levels by window width: a tab bar below `md`, an icon rail from `md`, the full sidebar from `lg`
Date: 2026-11-12 · Status: accepted
- Below `md` the tab bar and More sheet (decisions D58); from `md` to `lg` the sidebar is always its icon rail, with no toggle; from `lg` the full sidebar, which its toggle collapses to the same rail. (user)
- The edges are Tailwind's `md` and `lg`. Code asks the same media query as the classes (`useBelow`, `apps/web/src/hooks/use-below.ts`), and so does the generated sidebar's `useIsMobile`. Why: checks on `window.innerWidth`, which rounds, disagreed with CSS while resizing (no tab bar, or the panel short of the window's bottom).
- Layout inside the main panel follows the main panel's width (`@container/main` on the shell's panel), not the window's.
- The design reference switches at 720px and 1000px; the app keeps 768 and 1024 so one set of breakpoints serves every class.
- Why: the user found the shell buggy when resizing and wants the design's three levels. (user)
- Rejected: each piece checking the window on its own, because the checks disagreed at the edges.

## D62 Each Palette-colored Option list has a Color switch, off by default; its setting is derived from `optionLists`
Date: 2026-11-13 · Status: accepted
- A list with its color off shows its options as plain text and hides the row's color control and "Change color"; options keep their stored color, so turning it back on restores them. The Palette has no switch. Organization kinds and Locations start off: the design shows organization kinds as plain text; colored badges are for stages and tags. (user)
- The switch sits in the list card's header, labeled "Color"; Ctrl+Z undoes it like any change. (user)
- Stored as one boolean setting per list (`optionListColorSettings`, `packages/shared/src/settings/settings.ts`), named from the slug, kept off the Settings page. Why: the settings row is already journaled and typed, and a new list gets its column from `db:generate` with no hand wiring.
- Rejected: a column on each list's table or a per-list flags table, because each would need its own journaled write path beside settings.
- Rejected (2026-11-14): naming each Color switch from its list and widening its hit area, because the user declined; the label stays "Color". (user)

## D63 Fields & lists tabs are Lists, Colors, Built-in; Built-in has a card per entity type
Date: 2026-11-13 · Status: superseded by D68
- Tabs Lists (every list but the Palette), Colors, Built-in; routes `/fields/lists` (first), `/fields/colors`, `/fields/built-in`. Built-in stacks one locked card of fields per entity type from `entityTypes`, no sub-tabs; a new type appears with no edit. Each tab's section has a short description under its title, like the design. Custom fields (#66) join as their own tab. (user)
- Every field is built-in until custom fields (#66); no add-field control yet.

## D64 Settings shows one section per view, as sub-routes like Fields & lists
Date: 2026-11-13 · Status: accepted
- `/settings/<section>` from `settingsLayout`, `/settings` opens the first; `PageNav` links the sections; each section's settings are ruled rows in one card. Approved by the user on 2026-11-13. (user)
- Why: a scroll-spy rail over two short sections did nothing visible, and macOS, GitHub and Linear show one section per view.

## D65 Contacts keep fixed Email and Phone fields plus a Contact methods list
Date: 2026-11-14 · Status: accepted
- A Contact has `email` and `phone` fields, and a `methods` field of any number of rows, each a kind from the Contact method kinds Option list and a text value. Why: the user asked for the ticket's list and for Email and Phone fixed in code, then left the rest to the agent; this is the conventional shape (phone-book style). (user)
- The list needs a new generic field kind, `labeledValues` (option plus text value per row, own value table), which D33's "kinds ship complete" did not foresee. Later types can reuse it.
- Rejected: an "Opens as" setting per method kind, because the user did not want it. (user)
- Rejected: a "primary" toggle per kind, because the fixed Email and Phone are the primary ones.
- The Types field and Contact types list were renamed to Kind and Contact kinds on 2026-11-14, to match Organizations' Kind; it still picks several. (user)

## D66 A mention shows its record's live name, greys out when the record is deleted, and cannot create a record
Date: 2026-11-14 · Status: accepted
- The stored label feeds notes search only and refreshes when that note is saved again. Why: a renamed Contact should read right everywhere at once. (user)
- A mention of a deleted record keeps its last name, greyed and not a link; undoing the delete makes it a link again. Its `mentions` rows stay. Rejected: removing it from every note, because that edits other records and is hard to undo. (user)
- The @ list picks existing records only. This narrows vision.md "Create inline" and #65's create criterion. (user)
- Backlinks show in a "Mentioned in" card on every record page, hidden when empty. (user)

## D67 Custom fields: per-type sub-tabs, fields pick an Option list, built-ins stay locked and some become starter custom fields
Date: 2026-11-15 · Status: accepted, partly superseded by D68
- The Custom fields tab shows per-type sub-tabs with counts above one table, as in the design. Each row has a Table switch (show as a list column) and a "N filled" count. (user)
- A list field picks an existing Option list and a Several switch; a relation field picks a target type and the same Several switch. Rejected: options typed inline per field, because options could not be shared or colored in one place. (user)
- Custom fields come after built-ins on a record; the tab orders custom fields only. The URL kind is labeled "URL", not the design's "Link", which the glossary uses for record links. (user)
- Built-in fields stay locked: no hide, no reorder, no rename. Organizations' Website, LinkedIn page and Location and Contacts' Location move to starter custom fields, with their data. This drops #66's "built-ins can be hidden and reordered" criterion and narrows D14. (user)
- Why: the user sees built-ins as the system's own fields and wants everything else editable.
- Settings per kind (list + Several, number Min/Max, date Include time) sit on a second line under the field's row, like the design's chips. (user)
- Custom fields show in Details only: not in the header facts line, not in the quick-create dialog. So Location left both when it moved (2026-11-15). The user left it to the agent; kept lean, since no field setting for either exists yet.

## D68 Fields & lists is organized by record type; a field opens in a sheet; users make their own lists
Date: 2026-11-15 · Status: accepted
- Pages: one per record type (from `entityTypes`), listing every field in record order, built-ins locked, then Lists (an index with search, counts and "used by", a page per list) and Colors. Replaces the Lists, Custom fields and Built-in tabs and the per-type sub-tabs. (user)
- A tap on a field opens a field sheet (`ResponsiveDialog`) holding name, kind, kind settings, list options, the list-column switch and delete. Kind settings move off the row's second line. A kind change shows what happens to the values before saving. (user)
- Users make their own Option lists, on the Lists page or from a field, inside #66. (user)
- Below `rail-beside`, Fields & lists and Settings open on a short index page instead of a sideways bar; each section gets a back arrow. (user)
- Organizations' Website, LinkedIn page and Location and Contacts' Location go back to built-in fields, the conventional choice in CRMs (HubSpot, Attio, Twenty ship them as standard). The user asked for whatever is most conventional and does not mind the migration. (user)
- Agent's calls, not objected to: text to list adds the distinct text values as options; the list-column switch stays until saved views (#15) take it over; record pages get an "Edit fields" menu entry; deleting a list a field uses is blocked and names the fields.
- Why: every mature CRM checked starts from the record type; inline editing broke at 360px. Study: `docs/agents/research/fields-and-lists-ux.md`.
- Supersedes: D63; parts of D67 (sub-tabs, second-line settings, starter custom fields); amends D56 (phone index) and D29 (lists index and pages).

## D69 Field "Type", press to edit, CRM list fields on Organizations
Date: 2026-11-15 · Status: accepted
- A field's kind (Text, Number, List, ...) is called its Type in the UI, as in Notion and Airtable, so it no longer clashes with the Kind field on Organizations and Contacts. (user)
- Settings follow the app's press-to-edit style: press a value (Type, list, ...) to change it, with no separate "Change kind" or "Edit options" buttons. (user)
- Organizations get built-in list fields like Size and Industry, CRM-style, so lists can filter by them later (#14). Built inside #66. (user)
- Number fields stay numbers so filters can compare them (less than, between); #14 updated 2026-11-15. (user)
- Wording: short, generic, CRM-native labels and hints, e.g. "Show in table" not "Show in the Organizations list". Applies to every #66 screen. (user)
- Field types: the type that picks from an Option list is "Select", with an "Allow multiple" switch (was List and Several). Pressing the list value opens a picker to switch lists, with an "Edit list" row at the bottom. (user)
- A type or settings change that clears values gets an Undo toast, like delete. (user)
- Agent's calls: Settings skips its phone index while it has one section; New field picks the type with the same menu as the sheet; a lock marks every list a built-in field uses, Locations included, on index and list page.
- Amends: D68, D67 (List and Several names).

## D70 Lists open in a sheet
Date: 2026-11-15 · Status: accepted
- The Lists index stays, each row with a preview of its options. A row opens the list in a sheet (a bottom drawer on phone), not its own page. The field sheet's "Edit list" opens the same editor inside the field sheet. (user)
- The sheet footer holds "Used by" and Delete. Each used-by name opens that field's sheet. (user)
- Agent's call (user left it open): no lock on index rows; a list used by a built-in field says "Built-in" once in its sheet and offers no Rename or Delete. Options stay editable.
- `/fields/lists/<slug>` opens the index with that list's sheet open, so links keep working.
- Why: a page per small, rarely edited list was mostly empty and repeated the title three times. Attio, HubSpot, Airtable and Monday edit options in a panel from where you are. Study: `docs/agents/research/lists-page-options.md`.
- Amends: D68 (a page per list), D69 (lock on index and list page), D29.

## D71 Fewer confirms, lists made where you are
Date: 2026-11-15 · Status: accepted
- A type change that clears nothing saves at once, with an Undo toast; the loss preview shows only when values would clear. (agent, user asked why the confirm)
- A new Select field defaults to a new list named after the field; picking an existing list instead means no new list is made. The list is created only on save. (user)
- Every List picker gets a "New list" row. (agent, user agreed the gap)
- Deleting a field with values keeps the confirm and adds Undo. (user)
- Plain switches (Show in table, ...) save silently; a toast only when values clear, and it names the change. (user)
- Deleting an option in use offers "Clear" beside "Move to" on fields that aren't required. (user)
- Study: `docs/agents/research/fields-ux-flows.md`.
- Amends: D69 (Undo toast), D68 (blocked delete stays for lists, not options).

## D72 Relation fields keep record ids in the record's JSONB and strip them when a record is deleted
Date: 2026-11-15 · Status: accepted
- A Relation custom field has a target (Organizations or Contacts) and Allow multiple. Values are record ids in `custom`; reads add `EntityRecord.related` for chips. Built-in fields cannot be relations.
- Why: one place for every custom value (D67), so list, search and export read it alike. Rejected: a join table per field, because fields are made at runtime and a table per field is migration work with no gain for a single user.
- Integrity is code, not a foreign key: a write holds the target rows (`FOR KEY SHARE`), a delete strips the id from every value in the same journaled change. Lock order: definitions, target rows, records. Two deletes that point at each other queue on an advisory lock.
- Trap: undoing an older change that added a target (not undo-latest) can leave an id nothing holds, since the journal checks foreign keys only. Reads drop ids that no record has.
- Type change: into a Relation clears every value, with the preview and Undo of other lossy changes. Out of a Relation, titles carry over as text. Changing the target type clears; Allow multiple off keeps the first record.
- Amends: D14 (join table), D33.

## D73 Used by as quiet pills
Date: 2026-11-15 · Status: accepted
- The list sheet keeps the D70 layout. "Used by" moves below the options as compact inline pills ("Organizations · Location"), plain info: no link, not pressable. (user)
- Lists index rows show name and option count only; the options preview was dropped. (user)
- Amends: D70 (Used by names open the field sheet; options preview on rows).
