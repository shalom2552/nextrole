import { useSyncExternalStore } from "react";

// Tailwind's breakpoints (its theme's `--breakpoint-*`; a test keeps them equal), for layout CSS alone cannot do: what
// renders, not how it looks. Asked as the same media query Tailwind's `max-md:` compiles to, so JS and CSS agree at
// every width, a zoomed window's fractional ones included; `window.innerWidth` is rounded and would not.
export const breakpoints = { sm: "40rem", md: "48rem", lg: "64rem" } as const;

export type Breakpoint = keyof typeof breakpoints;

export function belowQuery(breakpoint: Breakpoint): string {
  return `(width < ${breakpoints[breakpoint]})`;
}

export function useBelow(breakpoint: Breakpoint): boolean {
  const query = belowQuery(breakpoint);
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
  );
}
