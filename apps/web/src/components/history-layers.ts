import { type AnyRouter, type RouterHistory, useRouter } from "@tanstack/react-router";
import { useEffect, useReducer, useRef } from "react";
import { useBelow } from "../hooks/use-below";

declare module "@tanstack/history" {
  interface HistoryState {
    // The overlays open over the page in this entry, outermost first.
    layers?: string[];
  }
}

interface Layer {
  id: string;
  onBack: () => void;
}

type Location = RouterHistory["location"];

const layersAt = (location: Location): string[] => location.state.layers ?? [];
const pathnameOf = (path: string) => new URL(path, "http://x").pathname;
const session = Math.random().toString(36).slice(2, 8);
let lastId = 0;

// On a phone each open overlay (a sheet, a sheet's pushed view, a picker, a menu) owns one history entry: the page's own
// URL with the overlay added to `layers` in its state. Back pops that entry, which closes the overlay and nothing else.
// Closing it any other way steps back over the entry, so none is left behind. A navigation made while overlays are open
// first steps back over their entries, so Back from where it lands skips them; a replace that stays on the page (a list's
// filter changed in its sheet) keeps them, and the page entry takes the URL they ended on.
class Layers {
  private readonly open: Layer[] = [];
  private readonly history: RouterHistory;
  private readonly original: Pick<RouterHistory, "push" | "replace" | "back" | "go">;
  private seen: Location;
  private queue: Promise<void> = Promise.resolve();
  private queued = 0;
  private reconciling = false;
  private opening = false;
  private landed: (() => void)[] = [];

  constructor(private readonly router: AnyRouter) {
    const history: RouterHistory = router.history;
    this.history = history;
    this.seen = history.location;
    this.original = { push: history.push, replace: history.replace, back: history.back, go: history.go };
    history.subscribe(({ location, action }) => this.changed(location, action.type === "GO" || action.type === "BACK"));
    history.push = (path, state, options) => {
      if (this.opening) return this.original.push(path, state, options);
      this.leave(() => this.original.push(path, state, options));
    };
    history.replace = (path, state, options) => {
      if (pathnameOf(path) !== history.location.pathname) return this.leave(() => this.original.replace(path, state, options));
      const stay = () => {
        const layers = layersAt(history.location);
        this.original.replace(path, layers.length > 0 ? { ...state, layers } : state, options);
      };
      if (this.queued === 0) stay();
      else this.run(stay);
    };
    history.back = (options) => this.leave(() => this.original.back(options));
  }

  add(onBack: () => void): string {
    lastId += 1;
    const id = `${session}-${lastId}`;
    this.open.push({ id, onBack });
    this.schedule();
    return id;
  }

  remove(id: string) {
    const at = this.open.findIndex((layer) => layer.id === id);
    if (at < 0) return;
    this.open.splice(at, 1);
    this.schedule();
  }

  private run(task: () => void | Promise<void>) {
    this.queued += 1;
    this.queue = this.queue
      .then(task)
      .catch((error: unknown) => console.error(error))
      .finally(() => {
        this.queued -= 1;
      });
  }

  // Runs at once when no overlay entry is in the way, so plain navigation keeps the router's own timing.
  private leave(navigate: () => void) {
    if (this.queued === 0 && layersAt(this.history.location).length === 0) return navigate();
    this.run(async () => {
      await this.unwind(layersAt(this.history.location).length);
      navigate();
    });
  }

  // Opening and closing in one go (a picker closing as the next view opens) settle together.
  private schedule() {
    if (this.reconciling) return;
    this.reconciling = true;
    this.run(() => this.reconcile());
  }

  private async reconcile() {
    this.reconciling = false;
    const entries = layersAt(this.history.location);
    let kept = 0;
    while (kept < entries.length && entries[kept] === this.open[kept]?.id) kept += 1;
    await this.unwind(entries.length - kept);
    for (const layer of this.open.slice(kept)) this.pushEntry(layer.id);
  }

  private pushEntry(id: string) {
    const { location } = this.history;
    this.opening = true;
    try {
      void this.router.navigate({
        href: location.href,
        state: { ...location.state, layers: [...layersAt(location), id] },
        resetScroll: false,
        ignoreBlocker: true,
      });
    } finally {
      this.opening = false;
    }
    // The browser history batches writes made in one tick into one, which would merge two entries.
    this.history.flush();
  }

  private unwind(count: number): Promise<void> {
    const index = this.history.location.state.__TSR_index;
    if (count <= 0 || count > index) return Promise.resolve();
    this.history.flush();
    return new Promise((resolve) => {
      this.landed.push(resolve);
      this.original.go(-count, { ignoreBlocker: true });
      // A traversal the browser drops sends no event, and navigation waits on this queue.
      setTimeout(resolve, 1000);
    });
  }

  private changed(location: Location, traversed: boolean) {
    const before = this.seen;
    this.seen = location;
    const now = layersAt(location);
    const had = layersAt(before);
    if (traversed && had.length > now.length && before.pathname === location.pathname && before.href !== location.href) {
      this.original.replace(before.href, location.state, { ignoreBlocker: true });
      this.history.flush();
    }
    // Only overlays whose entry was just left: one opened and still waiting for its entry stays.
    for (const layer of [...this.open].reverse()) {
      if (now.includes(layer.id) || !had.includes(layer.id)) continue;
      this.open.splice(this.open.indexOf(layer), 1);
      layer.onBack();
    }
    if (traversed) for (const resolve of this.landed.splice(0)) resolve();
  }
}

const installed = new WeakMap<AnyRouter, Layers>();

// Installed with the router, so its history listener runs before the router's own and a URL carried back to the page
// entry is the one the page renders.
export function installLayers(router: AnyRouter): Layers {
  let layers = installed.get(router);
  if (!layers) {
    layers = new Layers(router);
    installed.set(router, layers);
  }
  return layers;
}

// Gives `depth` overlays (a sheet and the views pushed in it) a history entry each on a phone, so Back calls `onBack` to
// close the top one. If it stays open (a prompt to keep typed text), it takes a new entry.
export function useBackCloses(depth: number, onBack: () => void) {
  const router = useRouter({ warn: false }) as AnyRouter | undefined;
  const phone = useBelow("md");
  const wanted = router && phone ? depth : 0;
  const ids = useRef<string[]>([]);
  const latest = useRef(onBack);
  latest.current = onBack;
  const [pops, notePop] = useReducer((count: number) => count + 1, 0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `pops` runs it again after a pop, so an overlay that stayed open takes a new entry.
  useEffect(() => {
    if (!router) return;
    const layers = installLayers(router);
    while (ids.current.length < wanted) {
      const id = layers.add(() => {
        ids.current = ids.current.filter((other) => other !== id);
        latest.current();
        notePop();
      });
      ids.current.push(id);
    }
    while (ids.current.length > wanted) layers.remove(ids.current.pop() as string);
  }, [router, wanted, pops]);

  useEffect(() => {
    if (!router) return;
    return () => {
      for (const id of ids.current.splice(0).reverse()) installLayers(router).remove(id);
    };
  }, [router]);
}
