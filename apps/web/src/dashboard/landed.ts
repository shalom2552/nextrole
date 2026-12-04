import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext } from "react";
import { storedValue, storeValue } from "@/lib/stored";
import { placedOn } from "./api";

export type Landed = { rows: number; more: boolean } | { height: number };

const storageKey = "widgetLanded";

function isLanded(value: unknown): value is Landed {
  if (typeof value !== "object" || value === null) return false;
  if ("height" in value) return typeof value.height === "number";
  return "rows" in value && typeof value.rows === "number" && "more" in value && typeof value.more === "boolean";
}

function landedAll(): Record<string, Landed> {
  const all: Record<string, Landed> = {};
  try {
    const read: unknown = JSON.parse(storedValue(storageKey) ?? "{}");
    if (typeof read === "object" && read !== null) {
      for (const [id, value] of Object.entries(read)) if (isLanded(value)) all[id] = value;
    }
  } catch {}
  return all;
}

export const LandedWidget = createContext<string | null>(null);

export function useLanded(): Landed | undefined {
  const id = useContext(LandedWidget);
  return id === null ? undefined : landedAll()[id];
}

export function useLandedHeight(): number | undefined {
  const landed = useLanded();
  return landed && "height" in landed ? landed.height : undefined;
}

export function useKeepLanded(): (next: Landed) => void {
  const id = useContext(LandedWidget);
  const queryClient = useQueryClient();
  return useCallback(
    (next: Landed) => {
      if (id === null) return;
      const all = landedAll();
      if (JSON.stringify(all[id]) === JSON.stringify(next)) return;
      const kept = Object.fromEntries(Object.entries(all).filter(([other]) => placedOn(queryClient, other)));
      kept[id] = next;
      storeValue(storageKey, JSON.stringify(kept));
    },
    [id, queryClient],
  );
}

export function useKeepHeight(): (node: HTMLElement | null) => (() => void) | undefined {
  const keep = useKeepLanded();
  return useCallback(
    (node: HTMLElement | null) => {
      if (!node) return;
      const observer = new ResizeObserver(() => keep({ height: node.offsetHeight }));
      observer.observe(node);
      return () => observer.disconnect();
    },
    [keep],
  );
}
