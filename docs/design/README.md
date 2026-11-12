# Design reference

A clickable prototype of the whole app, made in Claude Design. It shows how the user wants the app to look, feel and behave. Read it before building or changing a screen.

## How to treat it

- Loose reference, not a spec. Take the look, layout and behavior; improve on them and fill the gaps they miss.
- The wiki's decisions (`wiki/decisions.md`) and the user win over it.
- Write app code fresh. The prototype code is buggy; read it only to understand intended behavior.
- Read-only: the folder stays exactly as exported. Record anything you learn from it in the wiki.
- Tokens in `reference/tokens.md` are the prototype's values. The app's own tokens live in code (see `wiki/ui.md`, "Tokens").

## How to read it

1. `reference/README.md`: what each screen is for, its states and how you reach it, plus the shared components.
2. Screenshots: `reference/screens/<area>/<screen>--<state>--<desktop|mobile>.png`. List an area's folder to find the state you need, then open only those images. Desktop is 1440x900, phone 390x844.
3. `reference/features.md`: behavior the design adds beyond the screens (undo, bulk actions, relevance sort and more), with the screenshot for each.
4. `reference/source/src/*.js`: only when a screenshot leaves behavior unclear. `reference/README.md` says which file holds what.

`reference/gallery.html` shows every screenshot on one page for a human in a browser; the screenshot folders hold the same images. `reference/source/jt-bundle.js` is a bundled copy of `source/src/`, and `source/index.html` (template and CSS), `source/support.js` and `source/vendor/` run the prototype. Open `source/index.html` in a browser to click through it.

## Tooling

No build, lint, typecheck or test tooling touches this folder. Biome excludes it in `biome.json`; the other tools only look inside `apps/` and `packages/`.
