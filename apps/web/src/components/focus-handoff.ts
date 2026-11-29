import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { focusLost, focusLostOrOnToast, focusPastToast } from "@/lib/focus-lost";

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

interface Away {
  key: string;
  action: string | undefined;
  to: Element | null;
}

interface FocusHandoffOptions {
  keys: readonly string[];
  itemOf: (key: string) => Element | null | undefined;
  targetIn: (item: Element, action: string | undefined) => HTMLElement | null | undefined;
  fallback: () => HTMLElement | null | undefined;
}

const onToast = (target: EventTarget | null) => target instanceof Element && target.closest("[data-sonner-toaster]") !== null;

export function useFocusHandoff(options: FocusHandoffOptions) {
  const pending = useRef<Handoff | null>(null);
  const away = useRef<Away | null>(null);
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    const forget = (event: FocusEvent) => {
      const hand = pending.current;
      if (hand && !(event.target instanceof Node && latest.current.itemOf(hand.key)?.contains(event.target))) pending.current = null;
      if (away.current && event.target !== away.current.to && !onToast(event.target)) away.current = null;
    };
    document.addEventListener("focusin", forget);
    return () => document.removeEventListener("focusin", forget);
  }, []);

  useLayoutEffect(() => {
    const { keys, itemOf, targetIn, fallback } = latest.current;
    const back = away.current;
    const returned = back && itemOf(back.key);
    if (back && returned) {
      away.current = null;
      const target = targetIn(returned, back.action);
      if (target && (focusLostOrOnToast() || document.activeElement === back.to)) focusPastToast(target);
    }
    const hand = pending.current;
    if (!hand) return;
    const item = itemOf(hand.key);
    if (!focusLost()) {
      if (!item?.contains(document.activeElement)) pending.current = null;
      return;
    }
    const near = nearestTarget(keys, hand.index, (key) => {
      const other = itemOf(key);
      return other && targetIn(other, hand.action);
    });
    const to = near?.target ?? fallback();
    if (!item) {
      pending.current = null;
      away.current = { key: hand.key, action: hand.action, to: to ?? null };
    }
    to?.focus();
  });

  return useMemo(
    () => ({
      hand: (key: string, action?: string) => {
        const { keys, itemOf, targetIn } = latest.current;
        pending.current = { key, index: keys.indexOf(key), action };
        away.current = null;
        const item = itemOf(key);
        if (item && focusLost()) targetIn(item, action)?.focus();
      },
      cancel: () => {
        pending.current = null;
      },
    }),
    [],
  );
}
