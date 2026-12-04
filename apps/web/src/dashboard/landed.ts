import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext } from "react";
import { storedValue, storeValue } from "@/lib/stored";
import { placedOn } from "./api";

type Landed = { height: number };

const storageKey = "widgetLanded";
const settlePauseMs = 200;

function isLanded(value: unknown): value is Landed {
  return typeof value === "object" && value !== null && "height" in value && typeof value.height === "number";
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

export function useLandedHeight(): number | undefined {
  const id = useContext(LandedWidget);
  return id === null ? undefined : landedAll()[id]?.height;
}

export function useKeepHeight(): (node: HTMLElement | null) => (() => void) | undefined {
  const id = useContext(LandedWidget);
  const queryClient = useQueryClient();
  return useCallback(
    (node: HTMLElement | null) => {
      if (!node || id === null) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let height = node.offsetHeight;
      const write = () => {
        timer = undefined;
        const all = landedAll();
        if (all[id]?.height === height) return;
        const kept = Object.fromEntries(Object.entries(all).filter(([other]) => placedOn(queryClient, other)));
        kept[id] = { height };
        storeValue(storageKey, JSON.stringify(kept));
      };
      const observer = new ResizeObserver(() => {
        height = node.offsetHeight;
        clearTimeout(timer);
        timer = setTimeout(write, settlePauseMs);
      });
      observer.observe(node);
      return () => {
        observer.disconnect();
        if (timer !== undefined) {
          clearTimeout(timer);
          write();
        }
      };
    },
    [id, queryClient],
  );
}
