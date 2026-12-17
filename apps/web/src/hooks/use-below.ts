import { useSyncExternalStore } from "react";

export const breakpoints = { sm: "40rem", md: "48rem", lg: "64rem", xl: "80rem" } as const;

export type Breakpoint = keyof typeof breakpoints;

function belowQuery(breakpoint: Breakpoint): string {
  return `(width < ${breakpoints[breakpoint]})`;
}

export function useBelow(breakpoint: Breakpoint): boolean {
  return useMatches(belowQuery(breakpoint));
}

export const isBelow = (breakpoint: Breakpoint): boolean => window.matchMedia(belowQuery(breakpoint)).matches;

export function useMatches(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
  );
}
