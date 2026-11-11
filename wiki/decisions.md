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

## D10 PWA icons are generated from one SVG by `@vite-pwa/assets-generator`
Date: 2026-11-11 · Status: accepted
- Why: one file is the single source; sizes, maskable and Apple variants and the manifest icon list derive from it (engineering, Single source of truth). (user)
- Rejected: committed PNGs, because sizes and manifest entries would be kept in sync by hand.
