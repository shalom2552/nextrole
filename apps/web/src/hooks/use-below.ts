import { useLayoutEffect, useState, useSyncExternalStore } from "react";

// Tailwind's breakpoints (its theme's `--breakpoint-*`; a test keeps them equal), for layout CSS alone cannot do: what
// renders, not how it looks. Asked as the same media query Tailwind's `max-md:` compiles to, so JS and CSS agree at
// every width, a zoomed window's fractional ones included; `window.innerWidth` is rounded and would not.
export const breakpoints = { sm: "40rem", md: "48rem", lg: "64rem" } as const;

type Breakpoint = keyof typeof breakpoints;

function belowQuery(breakpoint: Breakpoint): string {
  return `(width < ${breakpoints[breakpoint]})`;
}

export const railBesideWidth = "42rem";

// The main panel marks itself with this slot (shadcn's SidebarInset).
const mainPanel = '[data-slot="sidebar-inset"]';

// `rail-beside` is a container width (index.css) on the main panel, which the sidebar narrows from `md`, so the
// panel's own content width answers it. The viewport answers until the panel is measured, and where there is no panel.
export function useBelowRail(): boolean {
  const viewport = useMatches(`(width < ${railBesideWidth})`);
  const [panel, setPanel] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const element = document.querySelector(mainPanel);
    if (!element) return;
    const edge = Number.parseFloat(railBesideWidth) * Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const observer = new ResizeObserver(([entry]) => entry && setPanel(entry.contentRect.width < edge));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return panel ?? viewport;
}

export function useBelow(breakpoint: Breakpoint): boolean {
  return useMatches(belowQuery(breakpoint));
}

function useMatches(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
  );
}
