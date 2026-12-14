import { type BlockTimes, blockType, copy, type DatedItem, formatClock, formatClockRange, formatShortClockRange, isBlockItem, zonedWall } from "@nextrole/shared";
import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { shownSpan } from "../components/page-scroller";
import { edgeScroll, keepTouchesCancelable, type Press, type PressEnd, pressOn } from "../components/press";
import { tokenWidth } from "../hooks/use-main-reaches";
import { clickSpan, dayAt, grabOf, minutesAt, moveTimes, pieceKey, type Placed, rangeSpan, resizeTimes, type Span, snapTo, spanTimes } from "./layout";

export interface GridDragOptions {
  days: readonly string[];
  dayLabel: (day: string) => string;
  snap: number;
  timeZone: string;
  timed: ReadonlyMap<string, Placed[]>;
  drafted: ReadonlyMap<string, Placed[]> | null;
  held: string | null;
  onDraft: (times: BlockTimes) => void;
  onPlace: (item: DatedItem, times: BlockTimes) => Promise<boolean> | undefined;
  canLand?: ((item: DatedItem, day: string) => boolean) | undefined;
  onLift: () => () => void;
  onHeld: (id: string | null) => void;
}

export interface GridDragParts {
  grid: RefObject<HTMLElement | null>;
  scroller: RefObject<HTMLElement | null>;
  ghost: RefObject<HTMLElement | null>;
  said: RefObject<HTMLElement | null>;
}

type Kind = "move" | "resize" | "new";

interface Aim {
  kind: Kind;
  piece: Placed | null;
  day: string;
  original: HTMLElement | null;
}

interface Geometry {
  top: number;
  gridLeft: number;
  left: number;
  width: number;
  hour: number;
  shown: { top: number; bottom: number };
  edge: number;
}

const itemSelector = "button[data-slot=calendar-item]";
const handleSelector = "[data-slot=calendar-handle]";
const words = copy.calendar;
const ghostTitle = "[data-slot=calendar-ghost-title]";
const ghostClock = (length: "long" | "short") => `[data-slot=calendar-item-time] [data-clock=${length}]`;

const sameTimes = (a: BlockTimes, b: BlockTimes) => Date.parse(a.start) === Date.parse(b.start) && Date.parse(a.end) === Date.parse(b.end);

function swallowClick(afterRelease: boolean) {
  const off = new AbortController();
  const stop = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
    off.abort();
  };
  const arm = () => {
    window.addEventListener("click", stop, { capture: true, signal: off.signal });
    window.setTimeout(() => off.abort(), 0);
  };
  if (!afterRelease) return arm();
  window.addEventListener("pointerup", arm, { capture: true, once: true, signal: off.signal });
  window.addEventListener("pointercancel", () => off.abort(), { capture: true, signal: off.signal });
}

function pieceAt(timed: ReadonlyMap<string, Placed[]>, day: string, pressed: HTMLElement, selector: string): Placed | null {
  const key = pressed.dataset.itemId ?? "";
  const handle = selector === handleSelector;
  const nth = [...(pressed.closest("fieldset[data-day]")?.querySelectorAll(selector) ?? [])].filter((each) => each instanceof HTMLElement && each.dataset.itemId === key).indexOf(pressed);
  return timed.get(day)?.filter(({ item, ends }) => isBlockItem(item) && pieceKey(item) === key && (!handle || ends))[Math.max(0, nth)] ?? null;
}

function aimAt(target: Element, down: PointerEvent, timed: ReadonlyMap<string, Placed[]>): Aim | null {
  const day = target.closest<HTMLElement>("fieldset[data-day]")?.dataset.day;
  if (!day) return null;
  const handle = target.closest<HTMLElement>(handleSelector);
  if (handle) {
    const piece = pieceAt(timed, day, handle, handleSelector);
    const before = handle.previousElementSibling;
    const original = before instanceof HTMLElement && before.matches(itemSelector) ? before : null;
    return piece && { kind: "resize", piece, day, original };
  }
  const button = target.closest<HTMLElement>("button");
  if (!button) return { kind: "new", piece: null, day, original: null };
  if (!button.matches(itemSelector) || button.dataset.itemType !== blockType.slug) return null;
  const piece = pieceAt(timed, day, button, itemSelector);
  if (!piece) return null;
  const touch = down.pointerType === "touch";
  const edge = touch || !piece.ends ? 0 : Number.parseFloat(getComputedStyle(button, "::after").height) || 0;
  const resize = edge > 0 && down.clientY >= button.getBoundingClientRect().bottom - edge;
  return { kind: resize ? "resize" : "move", piece, day, original: button };
}

export function useGridDrag(parts: GridDragParts, options: GridDragOptions) {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const settle = useRef<(() => void) | null>(null);
  const { timed, drafted } = options;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new layout or draft is drawn, so the dropped preview can go.
  useLayoutEffect(() => {
    settle.current?.();
  }, [timed, drafted]);
  const { grid: gridRef, scroller, ghost, said } = parts;

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const off = new AbortController();
    let active: Press | null = null;
    keepTouchesCancelable(grid, off.signal);

    const deselectOnTap = (down: PointerEvent) => {
      const { held, onHeld } = latest.current;
      if (down.pointerType !== "touch" || held === null) return;
      const target = down.target instanceof Element ? down.target : null;
      if (target?.closest(`[data-item-id="${held}"]`)) return;
      const onItem = Boolean(target?.closest(itemSelector));
      const tap = new AbortController();
      const ours = (event: PointerEvent) => event.pointerId === down.pointerId;
      window.addEventListener(
        "pointerup",
        (event) => {
          if (!ours(event)) return;
          tap.abort();
          if (active?.lifted()) return;
          onHeld(null);
          if (!onItem) swallowClick(false);
        },
        { capture: true, signal: tap.signal },
      );
      window.addEventListener("pointercancel", (event) => ours(event) && tap.abort(), { capture: true, signal: tap.signal });
    };

    const onDown = (down: PointerEvent) => {
      if (active || !down.isPrimary || down.button !== 0 || !(down.target instanceof Element) || grid.closest("[data-paging]")) return;
      settle.current?.();
      deselectOnTap(down);
      const aim = aimAt(down.target, down, latest.current.timed);
      if (!aim) return;
      let drag: Drag | null = null;
      let ended = false;
      const back = () => active?.end("back");
      const press = pressOn(down, grid, {
        lift: () => {
          drag = liftDrag(grid, down, aim, { grid: gridRef, scroller, ghost, said }, latest.current, settle, back);
          return drag !== null;
        },
        move: (x, y) => drag?.move(x, y),
        end: (how) => {
          ended = true;
          active = null;
          drag?.end(how);
          drag = null;
        },
      });
      if (!ended) active = press;
    };
    grid.addEventListener("pointerdown", onDown, { signal: off.signal });
    return () => {
      off.abort();
      active?.end("gone");
      settle.current?.();
    };
  }, [gridRef, scroller, ghost, said]);
}

interface Drag {
  move: (x: number, y: number) => void;
  end: (how: PressEnd) => void;
}

function liftDrag(grid: HTMLElement, down: PointerEvent, aim: Aim, parts: GridDragParts, options: GridDragOptions, settle: RefObject<(() => void) | null>, back: () => void): Drag | null {
  const ghost = parts.ghost.current;
  const scroller = parts.scroller.current;
  if (!ghost || !scroller) return null;
  const { days, dayLabel, snap, timeZone, canLand } = options;
  const columns = [...grid.querySelectorAll<HTMLElement>("fieldset[data-day]")].filter((column) => !column.closest("[inert]"));
  const index = days.indexOf(aim.day);
  if (columns.length !== days.length || index < 0) return null;
  const item = aim.piece?.item ?? null;
  const times = item?.at && item.end ? { start: item.at, end: item.end } : null;
  if (aim.kind !== "new" && !times) return null;

  const touch = down.pointerType === "touch";
  const off = new AbortController();
  const listen = { signal: off.signal };
  const geometry = {} as Geometry;
  const measure = () => {
    const box = grid.getBoundingClientRect();
    const first = columns[0]?.getBoundingClientRect();
    const last = columns.at(-1)?.getBoundingClientRect();
    geometry.top = box.top;
    geometry.gridLeft = box.left;
    geometry.left = (first?.left ?? box.left) - box.left;
    geometry.width = (last?.right ?? box.right) - (first?.left ?? box.left);
    geometry.hour = box.height / 24;
    geometry.shown = shownSpan(scroller);
    geometry.edge = tokenWidth("--spacing-drag-edge");
  };
  measure();
  const pointer = { x: down.clientX, y: down.clientY };
  const pressedMinutes = minutesAt(down.clientY - geometry.top, geometry.hour);
  const start = times && zonedWall(times.start, timeZone);
  const grab = start ? grabOf(start, aim.day, pressedMinutes) : 0;
  const pull = aim.piece ? pressedMinutes - aim.piece.span.bottom : 0;
  const startReach = snapTo(pressedMinutes, snap);
  let moved = !touch;
  let liftKey: string | null = null;
  let changed = false;
  let drawn: { key: string; span: Span; times: BlockTimes } | null = null;
  let height = -1;
  let width = -1;
  let frame = 0;

  const [longClock, shortClock] = [ghost.querySelector(ghostClock("long")), ghost.querySelector(ghostClock("short"))];

  const aimed = (): { span: Span; times: BlockTimes } => {
    const minutes = minutesAt(pointer.y - geometry.top, geometry.hour);
    if (aim.kind === "move" && times && item) {
      const pointed = days[dayAt(pointer.x - geometry.gridLeft - geometry.left, geometry.width, days.length)] ?? aim.day;
      const day = pointed === aim.day || !canLand || canLand(item, pointed) ? pointed : aim.day;
      return moveTimes(times, day, minutes - grab, snap, timeZone);
    }
    if (aim.kind === "resize" && times && aim.piece) return resizeTimes(times, aim.piece.span, minutes - pull, snap, timeZone);
    if (snapTo(minutes, snap) !== startReach) moved = true;
    const span = moved ? rangeSpan(aim.day, pressedMinutes, minutes, snap) : clickSpan(aim.day, pressedMinutes, snap);
    return { span, times: spanTimes(span, timeZone) };
  };

  const draw = () => {
    const next = aimed();
    const key = `${next.span.day}:${next.span.top}:${next.span.bottom}`;
    if (liftKey === null) liftKey = key;
    else if (key !== liftKey) changed = true;
    if (drawn?.key === key) return;
    drawn = { key, ...next };
    const column = geometry.width / days.length;
    const x = days.indexOf(next.span.day) * column;
    const y = (next.span.top / 60) * geometry.hour;
    const tall = ((next.span.bottom - next.span.top) / 60) * geometry.hour;
    ghost.style.setProperty("translate", `${x}px ${y}px`);
    if (tall !== height) {
      height = tall;
      ghost.style.height = `calc(${tall}px - var(--spacing-calendar-item-below))`;
    }
    if (column !== width) {
      width = column;
      ghost.style.width = `calc(${column}px - var(--spacing-calendar-item-gap) - var(--calendar-end-inset))`;
    }
    if (longClock) longClock.textContent = formatClockRange(next.times.start, next.times.end, timeZone);
    if (shortClock) shortClock.textContent = formatShortClockRange(next.times.start, next.times.end, timeZone);
  };

  const tick = () => {
    frame = 0;
    const by = edgeScroll(geometry.shown, pointer.y, down.clientY, geometry.edge);
    if (by !== 0) scroller.scrollTop += by;
    draw();
    if (by !== 0) frame = requestAnimationFrame(tick);
  };
  const soon = () => {
    if (frame === 0) frame = requestAnimationFrame(tick);
  };
  window.addEventListener(
    "scroll",
    () => {
      const box = grid.getBoundingClientRect();
      geometry.top = box.top;
      geometry.gridLeft = box.left;
      soon();
    },
    { ...listen, capture: true, passive: true },
  );
  window.addEventListener(
    "resize",
    () => {
      measure();
      width = -1;
      height = -1;
      drawn = null;
      soon();
    },
    listen,
  );
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (!touch) swallowClick(true);
      back();
    },
    { ...listen, capture: true },
  );

  const title = ghost.querySelector(ghostTitle);
  if (title) title.textContent = item ? item.title : copy.records.page.new(copy.terms.block);
  ghost.dataset.kind = aim.kind === "new" ? "new" : "block";
  const tint = aim.original?.style.getPropertyValue("--option-color") ?? "";
  ghost.toggleAttribute("data-tint", tint !== "");
  ghost.style.setProperty("--option-color", tint);
  draw();
  ghost.dataset.lifted = "";
  ghost.hidden = false;
  aim.original?.setAttribute("data-dragged", "");
  const layer = ghost.parentElement;
  if (layer) layer.dataset.dragging = aim.kind;
  const release = options.onLift();
  if (aim.kind === "new" && touch) options.onHeld(null);

  const said = (text: string) => {
    if (parts.said.current) parts.said.current.textContent = text;
  };
  const clear = () => {
    ghost.hidden = true;
    aim.original?.removeAttribute("data-dragged");
    if (settle.current === clear) settle.current = null;
  };

  return {
    move: (x, y) => {
      pointer.x = x;
      pointer.y = y;
      soon();
    },
    end: (how) => {
      off.abort();
      cancelAnimationFrame(frame);
      if (layer) delete layer.dataset.dragging;
      delete ghost.dataset.lifted;
      if (how === "drop") {
        draw();
        if (!touch) swallowClick(false);
      }
      const landed = how === "drop" ? drawn : null;
      const placed = landed && item && times && changed && !sameTimes(landed.times, times) ? landed : null;
      if (placed && item) {
        settle.current = clear;
        const placing = options.onPlace(item, placed.times);
        void placing?.then((kept) => {
          if (kept || settle.current !== clear) return;
          clear();
          said(words.putBack(item.title));
        });
        said(
          aim.kind === "move"
            ? words.movedTo(item.title, dayLabel(placed.span.day), words.timeRange(formatClock(placed.times.start, timeZone), formatClock(placed.times.end, timeZone)))
            : words.endsAt(item.title, formatClock(placed.times.end, timeZone)),
        );
      } else if (landed && aim.kind === "new") {
        settle.current = clear;
        options.onDraft(landed.times);
      } else {
        clear();
        if (how === "back" && item) said(words.putBack(item.title));
      }
      release();
      if (touch && item && how !== "gone") options.onHeld(pieceKey(item));
    },
  };
}
