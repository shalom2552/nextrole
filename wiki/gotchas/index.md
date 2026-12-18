# Gotchas

_Index, cap 60._

Traps actually hit, and why code that looks needless stays. Read only the pages whose "Read when" matches; on a page, list its headings first (`grep -n '^## ' <page>`). A reason the code cannot show goes on the page for its area, pointing at the symbol.

| Page | Read when |
| --- | --- |
| [api](api.md) | the api, database, locks, undo journal or `packages/shared` surprise you, or code there looks needless |
| [tests](tests.md) | writing a Vitest test, or one fails oddly, hangs, or fails only in a full run |
| [browser-scripts](browser-scripts.md) | writing a Playwright or CDP script, or running a live check on the dev app |
| [tooling](tooling.md) | Docker, compose, Vite, TypeScript config, the service worker, Tailscale, backups or the speed harness misbehaves |
| [css](css.md) | a style does not apply, a layout is off, a phone size or tap area is wrong, or a page restyles slowly |
| [browsers](browsers.md) | a browser draws, focuses, scrolls or fills a form differently from another or from emulation |
| [overlays](overlays.md) | Radix, cmdk, vaul, Sonner, dnd-kit or tiptap surprises you: focus, Escape, pickers, sheets, toasts, drag |
| [react](react.md) | React, TanStack Query, Router or Virtual surprises you, or Calendar web code looks needless |
