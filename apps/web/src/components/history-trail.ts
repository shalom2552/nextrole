import { type AnyRouter, useLocation, useRouter } from "@tanstack/react-router";
import { layersAt } from "./history-layers";

interface Visit {
  pathname: string;
  search: Record<string, unknown>;
}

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
  search: Record<string, unknown> | undefined;
  previous: boolean;
}

export function leftAt(router: AnyRouter, pathname: string): LeftAt {
  const trail = trails.get(router);
  const { location } = router.history;
  const index = location.state.__TSR_index - layersAt(location).length;
  for (let at = index - 1; trail && at >= 0; at -= 1) {
    const visit = trail.get(at);
    if (visit?.pathname === pathname) return { search: visit.search, previous: at === index - 1 };
  }
  return { search: undefined, previous: false };
}

export function cameFrom(router: AnyRouter, pathnames: readonly string[]): string | undefined {
  const { location } = router.history;
  const visit = trails.get(router)?.get(location.state.__TSR_index - layersAt(location).length - 1);
  return visit && pathnames.includes(visit.pathname) ? visit.pathname : undefined;
}

export function useLeftAt(pathname: string): LeftAt {
  const router = useRouter();
  useLocation({ select: (location) => location.state.__TSR_index });
  return leftAt(router, pathname);
}

interface Destination {
  to: string;
  search?: Record<string, unknown>;
  replace?: boolean;
  ignoreBlocker?: boolean;
}

export function returnTo(router: AnyRouter, pathname: string, options: Omit<Destination, "to" | "search"> = {}): Promise<void> {
  const left = leftAt(router, pathname);
  return backOr(router, left.previous, { ...options, to: pathname, search: left.search });
}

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
