import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { focusLost } from "@/lib/focus-lost";

export function nearestTarget(keys: readonly string[], index: number, targetOf: (key: string) => HTMLElement | null | undefined): { key: string; target: HTMLElement } | undefined {
  for (const key of [keys[index], keys[index - 1]]) {
    const target = key === undefined ? undefined : targetOf(key);
    if (key !== undefined && target) return { key, target };
  }
  return undefined;
}

interface Handoff {
  key: string;
  index: number;
  action: string | undefined;
}

interface FocusHandoffOptions {
  keys: readonly string[];
  itemOf: (key: string) => Element | null | undefined;
  targetIn: (item: Element, action: string | undefined) => HTMLElement | null | undefined;
  fallback: () => HTMLElement | null | undefined;
}

export function useFocusHandoff(options: FocusHandoffOptions) {
  const pending = useRef<Handoff | null>(null);
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    const forget = (event: FocusEvent) => {
      const hand = pending.current;
      if (hand && !(event.target instanceof Node && latest.current.itemOf(hand.key)?.contains(event.target))) pending.current = null;
    };
    document.addEventListener("focusin", forget);
    return () => document.removeEventListener("focusin", forget);
  }, []);

  useLayoutEffect(() => {
    const hand = pending.current;
    if (!hand) return;
    const { keys, itemOf, targetIn, fallback } = latest.current;
    if (!focusLost()) {
      if (!itemOf(hand.key)?.contains(document.activeElement)) pending.current = null;
      return;
    }
    pending.current = null;
    const near = nearestTarget(keys, hand.index, (key) => {
      const item = itemOf(key);
      return item && targetIn(item, hand.action);
    });
    (near?.target ?? fallback())?.focus();
  });

  return useMemo(
    () => ({
      hand: (key: string, action?: string) => {
        pending.current = { key, index: latest.current.keys.indexOf(key), action };
      },
      cancel: () => {
        pending.current = null;
      },
    }),
    [],
  );
}
