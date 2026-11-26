import { type RefObject, useCallback, useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { motionIsReduced } from "../settings/motion";

interface Heights {
  floor: number;
  moving: Animation | null;
}

const held = "--held-height";

function hold(surface: HTMLElement, heights: Heights) {
  heights.floor = Math.max(heights.floor, surface.offsetHeight);
  surface.style.setProperty(held, `${heights.floor}px`);
}

function useTallestHeight(surface: HTMLElement | null, heights: RefObject<Heights>) {
  useEffect(() => {
    if (!surface || typeof ResizeObserver === "undefined") return;
    const current = heights.current;
    current.floor = 0;
    surface.style.removeProperty(held);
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
  useTallestHeight(sheet, heights);

  useEffect(() => {
    sheet?.style.setProperty("min-height", `min(var(${held}, 0px), var(--spacing-drawer-height))`);
  }, [sheet]);

  return useCallback(
    (change: () => void) => {
      if (!sheet) return flushSync(change);
      const current = heights.current;
      const from = sheet.getBoundingClientRect().height;
      current.moving?.cancel();
      current.moving = null;
      current.floor = 0;
      sheet.style.removeProperty(held);
      flushSync(change);
      const to = sheet.getBoundingClientRect().height;
      if (Math.abs(to - from) < 1 || motionIsReduced()) return hold(sheet, current);
      const root = getComputedStyle(document.documentElement);
      const moving = sheet.animate({ height: [`${from}px`, `${to}px`] }, { duration: parseFloat(root.getPropertyValue("--duration-surface")) || 0, easing: root.getPropertyValue("--ease-sheet") || "ease-out" });
      current.moving = moving;
      moving.onfinish = () => {
        if (current.moving !== moving) return;
        current.moving = null;
        hold(sheet, current);
      };
    },
    [sheet],
  );
}
