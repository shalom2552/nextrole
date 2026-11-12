# Gotchas

_Kind: current. Cap: 60 lines._

## Web UI

- A token class passed into a generated shadcn piece (`text-card-title`) kept the piece's own size and weight: the `cn` package's default merger does not know custom theme names. Way around: decisions D45.
- A tsconfig `paths` entry for an installed package's bare name works in tests and `tsc` but not in the dev server: Vite's dep optimizer prebundles the package first. Redirect it with `resolve.alias` in `apps/web/vite.config.ts`.
- dnd-kit's `DndContext` moves a dragged item on both axes, even with `verticalListSortingStrategy`; inside an `overflow-x-auto` frame the drag scrolls it sideways (bugs B6). Way around: an inline modifier zeroing `x` (`verticalOnly`, `apps/web/src/option-lists/OptionListRows.tsx`).
- A width check on `window.innerWidth` disagreed with Tailwind's `md:` classes while resizing a zoomed window: `innerWidth` is rounded, and a `(max-width: 767px)` listener never fires between 767 and 768. The tab bar went missing or showed beside the sidebar. Way around: ask `matchMedia` the same `(width < 48rem)` query the classes compile to (`useBelow`, decisions D61).
- Biome cannot parse a named container variant inside `@variant` in CSS (`@variant @max-rail-beside/main`). Way around: the unnamed `@variant @max-rail-beside`, on an element whose nearest container is the one meant (`config-page` in `apps/web/src/index.css`).
