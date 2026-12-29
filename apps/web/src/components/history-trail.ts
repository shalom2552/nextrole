import { type AnyRouter, type RouterHistory, useLocation, useRouter } from "@tanstack/react-router";
import { layersAt } from "./history-layers";

interface Visit {
  pathname: string;
  search: Record<string, unknown>;
}

interface Return {
  index: number;
  pathname: string;
  from: string;
}

const trails = new WeakMap<AnyRouter, Map<number, Visit>>();
const returns = new WeakMap<AnyRouter, Return>();

export function installTrail(router: AnyRouter) {
  if (trails.has(router)) return;
  const trail = new Map<number, Visit>();
  trails.set(router, trail);
  router.subscribe("onResolved", ({ toLocation }) => {
    trail.set(toLocation.state.__TSR_index, { pathname: toLocation.pathname, search: toLocation.search });
  });
  const history: RouterHistory = router.history;
  let at = history.location;
  history.subscribe(({ location }) => {
    const step = location.state.__TSR_index - at.state.__TSR_index;
    if (step < 0) returns.set(router, { index: location.state.__TSR_index, pathname: location.pathname, from: at.pathname });
    else if (step > 0) returns.delete(router);
    at = location;
  });
}

function useFrom(of: WeakMap<AnyRouter, Return>): string | undefined {
  const router = useRouter();
  const index = useLocation({ select: (location) => location.state.__TSR_index });
  const visit = of.get(router);
  return visit?.index === index && visit.pathname === router.history.location.pathname ? visit.from : undefined;
}

export const useReturnedFrom = (): string | undefined => useFrom(returns);

interface LeftAt {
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

export function cameFrom(router: AnyRouter): string | undefined {
  const { location } = router.history;
  return trails.get(router)?.get(location.state.__TSR_index - layersAt(location).length - 1)?.pathname;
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

export function returnPast(router: AnyRouter, gone: (pathname: string) => boolean, pathname: string, options: Omit<Destination, "to" | "search"> = {}): Promise<void> {
  const trail = trails.get(router);
  const { location } = router.history;
  const index = location.state.__TSR_index - layersAt(location).length;
  let at = index - 1;
  while (at >= 0 && gone(trail?.get(at)?.pathname ?? "")) at -= 1;
  const visit = trail?.get(at);
  return visit?.pathname === pathname ? goBy(router, at - index, options.ignoreBlocker) : router.navigate({ ...options, to: pathname, search: leftAt(router, pathname).search });
}

function goBy(router: AnyRouter, steps: number, ignoreBlocker: boolean | undefined): Promise<void> {
  return new Promise((resolve) => {
    const stop = router.subscribe("onResolved", () => {
      stop();
      resolve();
    });
    router.history.go(steps, { ignoreBlocker });
  });
}

export function backOr(router: AnyRouter, back: boolean, destination: Destination): Promise<void> {
  return back ? goBy(router, -1, destination.ignoreBlocker) : router.navigate(destination);
}
