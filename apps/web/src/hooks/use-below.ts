import { useEffect, useState } from "react";

// Tailwind's default breakpoints, for layout that CSS alone cannot do (what renders, not how it looks).
const breakpoints = { sm: 640, md: 768 } as const;

export type Breakpoint = keyof typeof breakpoints;

export function useBelow(breakpoint: Breakpoint): boolean {
  const width = breakpoints[breakpoint];
  const [below, setBelow] = useState(() => window.innerWidth < width);

  useEffect(() => {
    const query = window.matchMedia(`(max-width: ${width - 1}px)`);
    const update = () => setBelow(window.innerWidth < width);
    query.addEventListener("change", update);
    update();
    return () => query.removeEventListener("change", update);
  }, [width]);

  return below;
}
