import { type BlockTimes, blockType, copy, type DatedItem, formatClock, zonedWall } from "@nextrole/shared";
import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { type Press, type PressEnd, pressOn, swallowClick } from "../components/press";
import { moveTimes, pieceKey } from "./layout";

export interface MonthDragOptions {
  cells: ReadonlyMap<string, readonly DatedItem[]>;
  timeZone: string;
  dayLabel: (day: string) => string;
  onPlace: (item: DatedItem, times: BlockTimes) => Promise<boolean> | undefined;
  onLift: () => () => void;
}

export interface MonthDragParts {
  root: RefObject<HTMLElement | null>;
  ghost: RefObject<HTMLElement | null>;
  said: RefObject<HTMLElement | null>;
}

interface Held {
  item: DatedItem & { at: string; end: string };
  day: string;
  chip: HTMLElement;
}

const words = copy.calendar;
const chipSelector = `[data-slot=calendar-chip][data-item-type="${blockType.slug}"]`;
const cellSelector = "[data-slot=calendar-month-cell][data-day]";

function heldAt(target: Element, cells: MonthDragOptions["cells"]): Held | null {
  const chip = target.closest<HTMLElement>(chipSelector);
  const day = chip?.closest<HTMLElement>(cellSelector)?.dataset.day;
  if (!chip || !day || chip.closest("[inert]")) return null;
  const item = cells.get(day)?.find((each) => each.type === blockType.slug && pieceKey(each) === chip.dataset.itemId);
  return item?.at && item.end ? { item: { ...item, at: item.at, end: item.end }, day, chip } : null;
}

function cellAt(root: HTMLElement, x: number, y: number): HTMLElement | null {
  const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>(cellSelector) ?? null;
  return cell && root.contains(cell) && !cell.closest("[inert]") ? cell : null;
}

function cleanCopy(chip: HTMLElement): HTMLElement {
  const clone = chip.cloneNode(true) as HTMLElement;
  for (const named of [clone, ...clone.querySelectorAll("[id]")]) named.removeAttribute("id");
  clone.removeAttribute("data-dragged");
  clone.removeAttribute("data-selected");
  return clone;
}

export function useMonthDrag(parts: MonthDragParts, options: MonthDragOptions | null) {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const settle = useRef<(() => void) | null>(null);
  const cells = options?.cells;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new layout is drawn, so the dropped chip can come back.
  useLayoutEffect(() => {
    settle.current?.();
  }, [cells]);
  const on = options !== null;
  const { root: rootRef, ghost: ghostRef, said: saidRef } = parts;

  useEffect(() => {
    const root = rootRef.current;
    if (!on || !root) return;
    const off = new AbortController();
    let active: Press | null = null;
    const say = (text: string) => {
      if (saidRef.current) saidRef.current.textContent = text;
    };

    const onDown = (down: PointerEvent) => {
      const current = latest.current;
      if (!current || active || down.pointerType === "touch" || !down.isPrimary || down.button !== 0 || !(down.target instanceof Element) || root.closest("[data-paging]")) return;
      const held = heldAt(down.target, current.cells);
      if (!held) return;
      settle.current?.();
      const ghost = ghostRef.current;
      const box = held.chip.getBoundingClientRect();
      const grab = { x: down.clientX - box.left, y: down.clientY - box.top };
      let target: HTMLElement | null = null;
      let release: (() => void) | null = null;
      const keys = new AbortController();
      const aim = (x: number, y: number) => {
        ghost?.style.setProperty("translate", `${x - grab.x}px ${y - grab.y}px`);
        const next = cellAt(root, x, y);
        if (next === target) return;
        target?.removeAttribute("data-drop");
        target = next;
        target?.setAttribute("data-drop", "");
      };
      const clear = () => {
        held.chip.removeAttribute("data-dragged");
        if (settle.current === clear) settle.current = null;
      };
      const finish = (how: PressEnd) => {
        keys.abort();
        target?.removeAttribute("data-drop");
        root.removeAttribute("data-dragging");
        if (ghost) {
          ghost.hidden = true;
          ghost.replaceChildren();
        }
        const day = how === "drop" ? target?.dataset.day : undefined;
        if (how === "drop") swallowClick(false);
        const { item } = held;
        if (day && day !== held.day) {
          const { timeZone, dayLabel, onPlace } = latest.current ?? current;
          const times = moveTimes({ start: item.at, end: item.end }, day, zonedWall(item.at, timeZone).minutes, 1, timeZone).times;
          settle.current = clear;
          void onPlace(item, times)?.then((kept) => {
            if (kept || settle.current !== clear) return;
            clear();
            say(words.putBack(item.title));
          });
          say(words.movedTo(item.title, dayLabel(day), words.timeRange(formatClock(times.start, timeZone), formatClock(times.end, timeZone))));
        } else {
          clear();
          if (how !== "gone") say(words.putBack(item.title));
        }
        release?.();
      };
      const press = pressOn(down, root, {
        lift: () => {
          release = current.onLift();
          held.chip.setAttribute("data-dragged", "");
          root.setAttribute("data-dragging", "");
          if (ghost) {
            ghost.replaceChildren(cleanCopy(held.chip));
            ghost.style.width = `${box.width}px`;
            ghost.hidden = false;
          }
          window.addEventListener(
            "keydown",
            (event) => {
              if (event.key !== "Escape") return;
              event.preventDefault();
              event.stopPropagation();
              swallowClick(true);
              active?.end("back");
            },
            { capture: true, signal: keys.signal },
          );
          aim(down.clientX, down.clientY);
          return true;
        },
        move: aim,
        end: (how) => {
          active = null;
          if (press.lifted()) finish(how);
        },
      });
      active = press;
    };
    root.addEventListener("pointerdown", onDown, { signal: off.signal });
    return () => {
      off.abort();
      active?.end("gone");
      settle.current?.();
    };
  }, [on, rootRef, ghostRef, saidRef]);
}
