# Gotchas: tooling

_Cap: 60 lines._

Traps in Docker, compose, Vite, TypeScript config, the service worker, Tailscale, backups and the speed harness, and why config that looks needless stays.

## Docker and compose

- Calls inside a container use `127.0.0.1`, not `localhost`.
- Compose recreates a container only when its own settings change, never for a config's content: after a serve config edit, `docker compose up -d --no-deps --force-recreate tailscale`.
- PostgreSQL 18+ keeps data under `/var/lib/postgresql`, not `/var/lib/postgresql/data`: the volume mounts the former.
- The `playwright` version in root `package.json` must equal the `browser` image tag in `compose.yaml`: the image ships browsers for that version only.
- The Tailscale state volume is external: lost state means a new certificate per restart, and those are rate-limited (as of 2026-05-25).
- `TS_DEBUG_FIREWALL_MODE=auto` on `tailscale` is the fix for nftables hosts, where the image's default iptables backend fails.
- Backups cover every schema: Drizzle's migration journal is in `drizzle`, and without it `api` applies the baseline again on a restored database and fails.
- `./start` exports `BACKUP_DIR` as compose resolves it: compose has no project-folder variable, so a relative one reached the Data & Backup tab as typed.
- `backups/.gitkeep` stays: Docker creates a missing bind-mounted `BACKUP_DIR` root-owned, and `backup` exits on start.

## Vite and TypeScript

- `apps/web/tsconfig.json` is solution style (`files: []`), so `tsc -p .` there checks nothing: use `npm run typecheck`.
- The `@/` alias is in `apps/web/tsconfig.json` (the shadcn CLI reads it) and `tsconfig.app.json` (`tsc`, Vite): change both together.
- A tsconfig `paths` entry for an installed package fails in the dev server: use `resolve.alias` in `apps/web/vite.config.ts`.
- The dev proxy stays in object form (`apiProxy`, `apps/web/vite.config.ts`): Vite's string shorthand rewrites `Host`, and the api's Origin check needs the browser's.
- The production build writes `280ms` as `.28s`: read a duration token with `durationOf` (`settings/motion.ts`), or slides run in a fraction of a millisecond.
- A package installed while `web-dev` runs leaves Vite's prebundled deps stale (blank page, 504 "Outdated Optimize Dep"): `docker compose restart web-dev`.
- Vite's watcher in `web-dev` misses some edits made by `sed -i` or a script, and then serves the old module (`index.css` too): `touch` the file (as of 2026-12-05).
- A new `@tiptap/*` package must pin `@tiptap/core`'s exact version, or it nests a second core.
- `public/theme.js` and `public/startup.js` are files, not inline scripts: the built app's CSP blocks inline scripts and the dev server's does not.
- A page module (a registry `load` target) exports only its page: a path or nav piece the shell imports from it drags the whole page into startup. Put those in `paths.ts` or `sections*.ts`.
- `libraryChunks` (`apps/web/vite.config.ts`): a group takes its modules' dependencies too, so a shared dependency belongs to a higher-priority group, or a page-only chunk (`table`, `drag`) loads at startup.

## Service worker and PWA

- The service worker answers navigations with `index.html`: a new non-SPA path prefix goes in `navigateFallbackDenylist`, beside `/api/`.
- The dev service worker precaches `index.html` once per `web-dev` start: an `index.html` edit shows only after `docker compose restart web-dev` and one reload.
- Icons are generated from `apps/web/public/icon.svg` at serve time (`pwaAssets`): commit no PNGs.
- The CSP omits `upgrade-insecure-requests` (`apps/api/src/security.ts`): over plain http it would send the page's scripts to `https://api:3000`.

## Speed harness

- The speed harness runs its api without `--use-aliases` and its web on own volumes, or it takes over the dev web (`perf.sh`).
- The scroll probe swipes the descendant with most room to scroll, so a Widget's inner scroller can win: a page scroll must ask for the page (`wholePage`, `scripts/perf/web.mjs`).
- The speed seed ends with `VACUUM ANALYZE`: without planner statistics, timings are quietly wrong.
- The harness's `reset` ages journal timestamps by a minute, so undo and expiry behave on the first measured write.
- CPU throttling slows only the page's main thread, so scrolling the compositor does stays smooth: compare probe numbers within one profile only.
