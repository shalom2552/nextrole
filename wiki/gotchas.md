# Gotchas

_Kind: current. Cap: 60 lines._

## Web UI

- A token class passed into a generated shadcn piece (`text-card-title`) kept the piece's own size and weight: the `cn` package's default merger does not know custom theme names. Way around: decisions D45.
- A tsconfig `paths` entry for an installed package's bare name works in tests and `tsc` but not in the dev server: Vite's dep optimizer prebundles the package first. Redirect it with `resolve.alias` in `apps/web/vite.config.ts`.
- `SidebarSeparator`'s own `w-auto` loses to the Separator primitive's `data-horizontal:w-full`, so with its side margins it sticks out past the sidebar's edge. Way around: pass `data-horizontal:w-auto` (`NavSeparator` in `apps/web/src/shell/AppShell.tsx`).
