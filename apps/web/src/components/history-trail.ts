import { type AnyRouter, useLocation, useRouter } from "@tanstack/react-router";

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
  const { state } = router.history.location;
  // An open sheet's entries sit on top of the page's own.
  const index = state.__TSR_index - (state.layers?.length ?? 0);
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

// Back to a page the user came from (the list a record was opened from), or else to the page as they last left it, in
// place of this entry. Resolves once there.
export function returnTo(router: AnyRouter, pathname: string): Promise<void> {
  const left = leftAt(router, pathname);
  if (!left.previous) return router.navigate({ to: pathname, search: left.search, replace: true, ignoreBlocker: true });
  return new Promise((resolve) => {
    const stop = router.subscribe("onResolved", () => {
      stop();
      resolve();
    });
    router.history.back({ ignoreBlocker: true });
  });
}
