import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { motionIsReduced } from "../settings/motion";

interface Heights {
  floor: number;
  moving: Animation | null;
}

const heldHeight = "--held-height";

function hold(surface: HTMLElement, heights: Heights) {
  heights.floor = Math.max(heights.floor, surface.offsetHeight);
  surface.style.setProperty(heldHeight, `${heights.floor}px`);
}

function useTallestHeight(surface: HTMLElement | null, heights: RefObject<Heights>) {
  useEffect(() => {
    if (!surface || typeof ResizeObserver === "undefined") return;
    const current = heights.current;
    current.floor = 0;
    surface.style.removeProperty(heldHeight);
    const observer = new ResizeObserver(() => {
      if (!current.moving) hold(surface, current);
    });
    observer.observe(surface);
    return () => observer.disconnect();
  }, [surface, heights]);
}

export function useHeldHeight(surface: HTMLElement | null) {
  const heights = useRef<Heights>({ floor: 0, moving: null });
  useTallestHeight(surface, heights);
}

export type Turn = (change: () => void) => void;

export function useHeldSheetHeight(sheet: HTMLElement | null): Turn {
  const heights = useRef<Heights>({ floor: 0, moving: null });
  const held = useRef<HTMLElement | null>(null);
  useTallestHeight(sheet, heights);

  useLayoutEffect(() => {
    held.current = sheet;
    sheet?.style.setProperty("min-height", `min(var(${heldHeight}, 0px), var(--spacing-drawer-height))`);
  }, [sheet]);

  return useCallback((change: () => void) => {
    const surface = held.current;
    if (!surface) return change();
    const current = heights.current;
    const from = surface.getBoundingClientRect().height;
    current.moving?.cancel();
    current.moving = null;
    current.floor = 0;
    surface.style.removeProperty(heldHeight);
    flushSync(change);
    const to = surface.getBoundingClientRect().height;
    if (Math.abs(to - from) < 1 || motionIsReduced()) return hold(surface, current);
    const root = getComputedStyle(document.documentElement);
    const moving = surface.animate(
      { height: [`${from}px`, `${to}px`] },
      { duration: parseFloat(root.getPropertyValue("--duration-surface")) || 0, easing: root.getPropertyValue("--ease-sheet") || "ease-out" },
    );
    current.moving = moving;
    moving.onfinish = () => {
      if (current.moving !== moving) return;
      current.moving = null;
      hold(surface, current);
    };
  }, []);
}
