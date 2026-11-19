import { type AnyRouter, useLocation, useRouter } from "@tanstack/react-router";
import { layersAt } from "./history-layers";

interface Visit {
  pathname: string;
  search: Record<string, unknown>;
}

// The pages this tab has shown, by their place in its history. Places before the current one never change while the
// app runs, so the last one under a path is where the user left that page.
const trails = new WeakMap<AnyRouter, Map<number, Visit>>();

export function installTrail(router: AnyRouter) {
  if (trails.has(router)) return;
  const trail = new Map<number, Visit>();
  trails.set(router, trail);
  router.subscribe("onResolved", ({ toLocation }) => {
    trail.set(toLocation.state.__TSR_index, { pathname: toLocation.pathname, search: toLocation.search });
  });
}

export interface LeftAt {
  // The page's search params as the user left it, if they were there in this tab.
  search: Record<string, unknown> | undefined;
  // The entry just before this one is that page, so stepping back returns to it as it was, scroll included.
  previous: boolean;
}

export function leftAt(router: AnyRouter, pathname: string): LeftAt {
  const trail = trails.get(router);
  const { location } = router.history;
  // An open sheet's entries sit on top of the page's own.
  const index = location.state.__TSR_index - layersAt(location).length;
  for (let at = index - 1; trail && at >= 0; at -= 1) {
    const visit = trail.get(at);
    if (visit?.pathname === pathname) return { search: visit.search, previous: at === index - 1 };
  }
  return { search: undefined, previous: false };
}

export function useLeftAt(pathname: string): LeftAt {
  const router = useRouter();
  // Read again on every move through history.
  useLocation({ select: (location) => location.state.__TSR_index });
  return leftAt(router, pathname);
}

interface Destination {
  to: string;
  search?: Record<string, unknown>;
  replace?: boolean;
  ignoreBlocker?: boolean;
}

// Back to a page the user came from (the list a record was opened from), or else to the page as they last left it.
export function returnTo(router: AnyRouter, pathname: string, options: Omit<Destination, "to" | "search"> = {}): Promise<void> {
  const left = leftAt(router, pathname);
  return backOr(router, left.previous, { ...options, to: pathname, search: left.search });
}

// Steps back when the entry before is where the user is going, so it comes back as left, scroll included; else goes
// there. Resolves once there.
export function backOr(router: AnyRouter, back: boolean, destination: Destination): Promise<void> {
  if (!back) return router.navigate(destination);
  return new Promise((resolve) => {
    const stop = router.subscribe("onResolved", () => {
      stop();
      resolve();
    });
    router.history.back({ ignoreBlocker: destination.ignoreBlocker });
  });
}
