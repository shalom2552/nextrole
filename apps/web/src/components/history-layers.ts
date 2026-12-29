import { type AnyRouter, type RouterHistory, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useReducer, useRef } from "react";
import { useBelow } from "../hooks/use-below";

declare module "@tanstack/history" {
  interface HistoryState {
    layers?: string[];
    panel?: string[];
  }
}

interface Layer {
  id: string;
  openedAt: number;
  onBack: () => void;
}

type Location = RouterHistory["location"];

export const layersAt = (location: Location): string[] => location.state.layers ?? [];
const sameLayers = (a: string[], b: string[]) => a.length === b.length && a.every((id, at) => id === b[at]);
const ownState = ({ state: { layers: _, key: _key, __TSR_key: _tsrKey, __TSR_index: _index, ...own } }: Location) => JSON.stringify(own);
const panelShut = ({ search, state: { panel } }: Location) => panel !== undefined && !panel.some((key) => new URLSearchParams(search).has(key));
function placeBehind(panel: Location, keys: readonly string[]): string {
  const search = new URLSearchParams(panel.search);
  for (const key of keys) search.delete(key);
  return `${panel.pathname}${search.size > 0 ? `?${search}` : ""}`;
}

const session = Math.random().toString(36).slice(2, 8);
let lastId = 0;
let lastOpened = 0;

class Layers {
  private readonly open: Layer[] = [];
  private readonly history: RouterHistory;
  private seen: Location;
  private queue: Promise<void> = Promise.resolve();
  private queued = 0;
  private reconciling = false;
  private waitingForPop: (() => void)[] = [];
  private restacking = false;
  stepped = false;

  constructor(private readonly router: AnyRouter) {
    const history: RouterHistory = router.history;
    this.history = history;
    this.seen = history.location;
    history.subscribe(({ location, action }) => this.changed(location, action.type === "GO" || action.type === "BACK"));
    router.subscribe("onResolved", ({ fromLocation, toLocation }) => {
      if (fromLocation?.pathname !== toLocation.pathname && panelShut(history.location)) this.run(() => this.unwind(1));
    });
    history.block({
      enableBeforeUnload: false,
      blockerFn: ({ currentLocation, nextLocation, action }) => {
        const had = layersAt(currentLocation);
        if (had.length === 0 || (action !== "PUSH" && action !== "REPLACE")) return false;
        if (action === "REPLACE" && sameLayers(had, layersAt(nextLocation))) return false;
        this.run(async () => {
          await this.unwind(layersAt(history.location).length);
          (action === "PUSH" ? history.push : history.replace)(nextLocation.href, nextLocation.state);
        });
        return true;
      },
    });
  }

  add(openedAt: number, onBack: () => void): string {
    lastId += 1;
    const id = `${session}-${lastId}`;
    const above = this.open.findIndex((layer) => layer.openedAt > openedAt);
    this.open.splice(above < 0 ? this.open.length : above, 0, { id, openedAt, onBack });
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
    this.restacking = true;
    await this.unwind(entries.length - kept).finally(() => {
      this.restacking = false;
    });
    for (const layer of this.open.slice(kept)) {
      const { location } = this.history;
      await this.router.navigate({
        href: location.href,
        state: { ...location.state, layers: [...layersAt(location), layer.id] },
        resetScroll: false,
        ignoreBlocker: true,
      });
    }
  }

  private unwind(count: number): Promise<void> {
    if (count <= 0 || count > this.history.location.state.__TSR_index) return Promise.resolve();
    return new Promise((resolve) => {
      this.waitingForPop.push(resolve);
      this.history.go(-count, { ignoreBlocker: true });
    });
  }

  private changed(location: Location, traversed: boolean) {
    const before = this.seen;
    this.seen = location;
    const now = layersAt(location);
    const had = layersAt(before);
    this.stepped = before.pathname === location.pathname && !sameLayers(had, now);
    const samePage = traversed && before.pathname === location.pathname;
    if (samePage && had.length > now.length && (before.href !== location.href || ownState(before) !== ownState(location))) {
      this.history.replace(before.href, { ...before.state, layers: now }, { ignoreBlocker: true });
    } else if (samePage && before.state.panel && !location.state.panel) {
      const place = placeBehind(before, before.state.panel);
      if (place !== location.href) this.history.replace(place, location.state, { ignoreBlocker: true });
    }
    for (const layer of this.restacking ? [] : [...this.open].reverse()) {
      if (now.includes(layer.id) || !had.includes(layer.id)) continue;
      this.open.splice(this.open.indexOf(layer), 1);
      layer.onBack();
    }
    if (traversed) for (const resolve of this.waitingForPop.splice(0)) resolve();
  }
}

const installed = new WeakMap<AnyRouter, Layers>();

export function installLayers(router: AnyRouter): Layers {
  let layers = installed.get(router);
  if (!layers) {
    layers = new Layers(router);
    installed.set(router, layers);
  }
  return layers;
}

export const layerStepped = (router: AnyRouter): boolean => installed.get(router)?.stepped ?? false;

export function useBackCloses(depth: number, onBack: () => void) {
  const router = useRouter({ warn: false }) as AnyRouter | undefined;
  const phone = useBelow("md");
  const wanted = router && phone ? depth : 0;
  const open = wanted > 0;
  const openedAt = useMemo(() => (open ? ++lastOpened : 0), [open]);
  const ids = useRef<string[]>([]);
  const latest = useRef(onBack);
  latest.current = onBack;
  const [pops, notePop] = useReducer((count: number) => count + 1, 0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `pops` runs it again after a pop, so an overlay that stayed open takes a new entry.
  useEffect(() => {
    if (!router) return;
    const layers = installLayers(router);
    while (ids.current.length < wanted) {
      const id = layers.add(openedAt, () => {
        ids.current = ids.current.filter((other) => other !== id);
        latest.current();
        notePop();
      });
      ids.current.push(id);
    }
    while (ids.current.length > wanted) layers.remove(ids.current.pop() as string);
  }, [router, wanted, pops, openedAt]);

  useEffect(() => {
    if (!router) return;
    return () => {
      for (const id of ids.current.splice(0).reverse()) installLayers(router).remove(id);
    };
  }, [router]);
}
