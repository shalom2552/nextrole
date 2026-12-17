import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { canMove, easingOf } from "../settings/motion";
import { slideHeightFrom } from "./height-motion";

interface Heights {
  floor: number;
}

interface SheetHeights extends Heights {
  moving: Animation | null;
  unlocked: number;
}

const heldHeight = "--held-height";

function hold(surface: HTMLElement, heights: Heights) {
  heights.floor = Math.max(heights.floor, surface.getBoundingClientRect().height);
  surface.style.setProperty(heldHeight, `${heights.floor}px`);
}

const always = () => true;

function useTallestHeight(surface: HTMLElement | null, heights: RefObject<Heights>, mayHold = always) {
  useEffect(() => {
    if (!surface || typeof ResizeObserver === "undefined") return;
    const current = heights.current;
    current.floor = 0;
    surface.style.removeProperty(heldHeight);
    const observer = new ResizeObserver(() => {
      if (mayHold()) hold(surface, current);
    });
    observer.observe(surface);
    return () => observer.disconnect();
  }, [surface, heights, mayHold]);
}

export function useHeldHeight(surface: HTMLElement | null) {
  const heights = useRef<Heights>({ floor: 0 });
  useTallestHeight(surface, heights);
}

export type Turn = (change: () => void) => void;
export type Unlock = () => () => void;

export interface SheetHeight {
  turn: Turn;
  unlock: Unlock;
}

export function useHeldSheetHeight(sheet: HTMLElement | null): SheetHeight {
  const heights = useRef<SheetHeights>({ floor: 0, moving: null, unlocked: 0 });
  const held = useRef<HTMLElement | null>(null);
  const mayHold = useCallback(() => !heights.current.moving && heights.current.unlocked === 0, []);
  useTallestHeight(sheet, heights, mayHold);

  useLayoutEffect(() => {
    held.current = sheet;
    sheet?.style.setProperty("min-height", `min(var(${heldHeight}, 0px), var(--spacing-drawer-height))`);
  }, [sheet]);

  const turn = useCallback(
    (change: () => void) => {
      const surface = held.current;
      if (!surface) return change();
      const current = heights.current;
      const from = surface.getBoundingClientRect().height;
      current.moving?.cancel();
      current.moving = null;
      current.floor = 0;
      surface.style.removeProperty(heldHeight);
      flushSync(change);
      const moving = canMove(surface) ? slideHeightFrom(surface, from, easingOf("--ease-sheet")) : undefined;
      if (!moving) {
        if (mayHold()) hold(surface, current);
        return;
      }
      current.moving = moving;
      moving.onfinish = () => {
        if (current.moving !== moving) return;
        current.moving = null;
        if (mayHold()) hold(surface, current);
      };
    },
    [mayHold],
  );

  const unlock = useCallback(() => {
    const current = heights.current;
    current.unlocked += 1;
    const surface = held.current;
    if (surface && current.unlocked === 1) {
      current.moving?.cancel();
      current.moving = null;
      current.floor = 0;
      surface.style.removeProperty(heldHeight);
    }
    return () => {
      current.unlocked = Math.max(0, current.unlocked - 1);
      const surface = held.current;
      if (surface && mayHold()) hold(surface, current);
    };
  }, [mayHold]);

  return { turn, unlock };
}
