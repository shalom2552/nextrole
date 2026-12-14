import { addCard, copy, type Dashboard, type DrawnLayout, type DropPlace, drawnLayout, dropCard, placeOf, sameDashboard, samePlace, type Widget, zonesOf } from "@nextrole/shared";
import { type ComponentProps, type PointerEvent as PressEvent, type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { newId } from "@/lib/new-id";
import { scrollerOf, shownSpan } from "../../components/page-scroller";
import { edgeScroll, keepTouchesCancelable, type Press, type PressEnd, pressOn } from "../../components/press";
import { tokenWidth } from "../../hooks/use-main-reaches";
import { type BoardDrawn, type Latest, type Place, type Say, type Tell, whereText } from "./board-move";
import { besideBoard, drawnBoxes, drawnRows, hitAt, placeAt } from "./target";
import { type Slide, type Sliding, useFlip } from "../../components/use-flip";
import { type KeyboardMove, useKeyboardMove } from "./use-keyboard-move";

export interface Drop {
  layout: DrawnLayout;
  held: string;
  height: number;
}

export interface Landing {
  id: string;
  place: DropPlace;
}

export interface Carried {
  widget: Pick<Widget, "kind" | "width" | "options">;
  title: string;
  preview: ReactNode;
  lifted: () => void;
  landed: (at: Landing | null) => void;
}

export interface Carry {
  start: (down: PointerEvent, tile: HTMLElement, carried: Carried) => void;
  escape: () => boolean;
}

export interface BoardDrag {
  drop: Drop | null;
  start: (down: PointerEvent, cell: HTMLElement) => void;
  hold: (root: HTMLElement | null) => (() => void) | undefined;
  keys: KeyboardMove;
  region: (region: HTMLElement | null) => void;
  carry: Carry;
  preview: ReactNode;
}

interface Preview {
  overlay: HTMLElement;
  node: ReactNode;
}

interface Held {
  id: string;
  title: string;
  origin: DropPlace | null;
  overlay: HTMLElement;
  height: number;
  holding: (dashboard: Dashboard) => Dashboard;
  stop?: () => void;
  landed: (to: Dashboard | null, place: DropPlace | null) => void;
}

interface Landed {
  place: DropPlace;
  to: Dashboard | null;
  layout: DrawnLayout;
}

interface Session {
  held: Held;
  landed: Landed | null;
  move: (x: number, y: number) => void;
  stop: () => void;
}

interface Lift {
  drawn: () => BoardDrawn;
  show: (drop: Drop | null) => void;
  slide: Slide;
  say: Say;
  tell: Tell;
  paint: (preview: Preview | null) => void;
}

type Take = (lift: Lift) => Held | null;

const handle = "[data-slot=dashboard-widget] > [data-slot=card]";

const headerActions = "[data-slot=widget-header-actions]";

const widgets: Sliding = { selector: "[data-widget-id], [data-drop-slot]", keyOf: (element) => element.dataset.widgetId ?? "drop-slot" };

const stillParts = "[data-tick], [data-slot=add-task]";

function touchedPart(cell: HTMLElement, x: number, y: number): boolean {
  return [...cell.querySelectorAll(stillParts)].some((part) => {
    const box = part.getBoundingClientRect();
    const hit = getComputedStyle(part, "::after");
    const width = Math.max(box.width, Number.parseFloat(hit.width) || 0);
    const height = Math.max(box.height, Number.parseFloat(hit.height) || 0);
    const [middleX, middleY] = [box.left + box.width / 2, box.top + box.height / 2];
    return Math.abs(x - middleX) <= width / 2 && Math.abs(y - middleY) <= height / 2;
  });
}

const words = copy.dashboard.edit.moving;

export function useBoardDrag(drawn: BoardDrawn, place: Place | undefined): BoardDrag {
  const [drop, setDrop] = useState<Drop | null>(null);
  const [preview, paint] = useState<Preview | null>(null);
  const latest = useRef<Latest>({ drawn, place });
  useLayoutEffect(() => {
    latest.current = { drawn, place };
  });
  const spoken = useRef<HTMLElement | null>(null);
  const region = useCallback((element: HTMLElement | null) => {
    spoken.current = element;
  }, []);
  const say = useCallback((text: string) => {
    if (spoken.current) spoken.current.textContent = text;
  }, []);
  const told = useRef<(() => string) | null>(null);
  const tell = useCallback((text: () => string) => {
    told.current = text;
  }, []);
  useLayoutEffect(() => {
    const text = told.current;
    told.current = null;
    if (text) say(text());
  });
  const slide = useFlip(widgets);
  const active = useRef<Press | null>(null);
  const board = useRef<HTMLElement | null>(null);
  const keys = useKeyboardMove(latest, board, place !== undefined, slide, say, tell);
  const run = useCallback(
    (down: PointerEvent, take: Take) => {
      const root = board.current;
      if (!root || active.current || !down.isPrimary || down.button !== 0) return;
      const lift: Lift = { drawn: () => latest.current.drawn, show: setDrop, slide, say, tell, paint };
      let session: Session | null = null;
      active.current = pressOn(down, root, {
        lift: () => {
          const held = take(lift);
          session = held && follow(root, held, { x: down.clientX, y: down.clientY }, lift);
          return session !== null;
        },
        move: (x, y) => session?.move(x, y),
        end: (how) => {
          active.current = null;
          const ended = session;
          session = null;
          if (ended) settle(root, ended, how, lift);
        },
      });
    },
    [slide, say, tell],
  );
  const start = useCallback((down: PointerEvent, cell: HTMLElement) => run(down, (lift) => cardHeld(cell, lift, (aim, to) => latest.current.place?.(aim, to))), [run]);
  const putBack = useCallback(() => {
    const press = active.current;
    if (!press?.lifted()) return false;
    press.end("back");
    return true;
  }, []);
  const carry = useMemo<Carry>(() => ({ start: (down, tile, carried) => run(down, (lift) => carriedHeld(tile, carried, lift)), escape: putBack }), [run, putBack]);
  const { keyDown, blur } = keys;
  const hold = useCallback(
    (root: HTMLElement | null) => {
      if (!root) return;
      board.current = root;
      const off = new AbortController();
      root.addEventListener("keydown", (event) => keyDown(event, root), off);
      root.addEventListener("focusout", blur, off);
      keepTouchesCancelable(window, off.signal);
      return () => {
        off.abort();
        active.current?.end("gone");
        board.current = null;
      };
    },
    [keyDown, blur],
  );
  return { drop, start, hold, keys, region, carry, preview: preview && createPortal(preview.node, preview.overlay) };
}

function settle(root: HTMLElement, ended: Session, how: PressEnd, { show, slide, say }: Lift) {
  const { held } = ended;
  if (how === "gone") {
    ended.stop();
    show(null);
    return;
  }
  const landed = how === "drop" && ended.landed?.to ? ended.landed : null;
  say(landed ? words.dropped(held.title, whereText(landed.layout, held.id, drawnRows(root))) : words.putBack(held.title));
  slide(root, { id: held.id, box: held.overlay.getBoundingClientRect() });
  ended.stop();
  show(null);
  held.landed(landed?.to ?? null, landed?.place ?? null);
}

function cardHeld(cell: HTMLElement, { drawn }: Lift, place: Place): Held | null {
  const { layout, titleOf } = drawn();
  const id = cell.dataset.widgetId;
  const origin = id === undefined ? null : placeOf(layout, id);
  if (id === undefined || !origin) return null;
  const box = cell.getBoundingClientRect();
  const overlay = overlayAt(box, box.height);
  overlay.append(cleanCopy(cell));
  return {
    id,
    title: titleOf(id),
    origin,
    overlay,
    height: box.height,
    holding: (dashboard) => dashboard,
    landed: (to) => place({ id }, to),
  };
}

function carriedHeld(tile: HTMLElement, carried: Carried, { paint }: Lift): Held {
  const id = newId();
  const overlay = overlayAt(tile.getBoundingClientRect());
  flushSync(() => paint({ overlay, node: carried.preview }));
  carried.lifted();
  return {
    id,
    title: carried.title,
    origin: null,
    overlay,
    height: overlay.getBoundingClientRect().height,
    holding: (dashboard) => addCard(dashboard, { ...carried.widget, id, home: "main", stack: 0 }),
    stop: () => paint(null),
    landed: (to, place) => carried.landed(to && place ? { id, place } : null),
  };
}

function follow(root: HTMLElement, held: Held, start: { x: number; y: number }, { drawn, show, slide, say, tell }: Lift): Session {
  const { layout } = drawn();
  const { id, origin, height, overlay } = held;
  const zones = zonesOf(layout);
  const scroller = scrollerOf(root);
  const edge = tokenWidth("--spacing-drag-edge");
  const pointer = { ...start };
  let refused: DropPlace | null = null;
  let still = 0;
  const home: Landed | null = origin && { place: origin, to: null, layout };
  const landedAt = (next: DropPlace): Landed | null => {
    if (home && samePlace(next, home.place)) return home;
    const { dashboard, fit } = drawn();
    const to = dropCard(held.holding(dashboard), id, next, fit);
    return to && { place: next, to, layout: drawnLayout(to, fit) };
  };
  const redraw = (landed: Landed | null) => {
    session.landed = landed;
    still = performance.now() + slide(root);
    show(landed && { layout: landed.layout, held: id, height });
  };
  const aim = () => {
    if (performance.now() < still) return;
    if (besideBoard(root, pointer.x)) {
      if (session.landed === home) return;
      redraw(home);
      tell(() => words.outside);
      return;
    }
    const span = shownSpan(scroller);
    const y = Math.min(Math.max(pointer.y, span.top), span.bottom - 1);
    const now = session.landed;
    const next = placeAt(hitAt(root, zones, pointer.x, y), pointer.x, y, drawnBoxes(root), id);
    if (!next || (now && samePlace(next, now.place)) || (refused && samePlace(next, refused))) return;
    const landed = landedAt(next);
    if (!landed) {
      refused = next;
      return;
    }
    const base = drawn().dashboard;
    if (now && sameDashboard(now.to ?? base, landed.to ?? base)) {
      session.landed = landed;
      return;
    }
    redraw(landed);
    tell(() => words.moved(whereText(landed.layout, id, drawnRows(root))));
  };
  let frame = 0;
  const tick = () => {
    const by = edgeScroll(shownSpan(scroller), pointer.y, start.y, edge);
    if (by !== 0) scroller.scrollTop += by;
    aim();
    frame = requestAnimationFrame(tick);
  };
  const session: Session = {
    held,
    landed: home,
    move: (x, y) => {
      pointer.x = x;
      pointer.y = y;
      overlay.style.setProperty("translate", `${x - start.x}px ${y - start.y}px`);
    },
    stop: () => {
      cancelAnimationFrame(frame);
      overlay.remove();
      held.stop?.();
    },
  };
  frame = requestAnimationFrame(tick);
  show(home && { layout, held: id, height });
  say(words.lifted(held.title, origin ? whereText(layout, id, drawnRows(root)) : undefined));
  return session;
}

function cleanCopy(cell: HTMLElement): HTMLElement {
  const clone = cell.cloneNode(true) as HTMLElement;
  for (const named of [clone, ...clone.querySelectorAll("[id]")]) named.removeAttribute("id");
  return clone;
}

function overlayAt(box: DOMRect, height?: number): HTMLElement {
  const overlay = document.createElement("div");
  overlay.dataset.slot = "widget-overlay";
  overlay.dataset.lifted = "";
  overlay.inert = true;
  overlay.setAttribute("aria-hidden", "true");
  overlay.className = "pointer-events-none fixed z-50 rounded-card shadow-lg";
  Object.assign(overlay.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: height === undefined ? "" : `${height}px` });
  document.body.append(overlay);
  return overlay;
}

export function DragRoot({ drag, movable, children, ...props }: ComponentProps<"div"> & { drag: BoardDrag; movable: boolean }) {
  const lift = (event: PressEvent<HTMLDivElement>) => {
    const header = event.target instanceof Element && !event.target.closest(headerActions) ? event.target.closest(handle) : null;
    const cell = header?.closest<HTMLElement>("[data-widget-id]");
    if (cell && event.currentTarget.contains(cell) && !touchedPart(cell, event.clientX, event.clientY)) drag.start(event.nativeEvent, cell);
  };
  return (
    <div ref={movable ? drag.hold : undefined} data-movable={movable ? "" : undefined} onPointerDown={movable ? lift : undefined} {...props}>
      {children}
      {drag.preview}
      <p ref={drag.region} aria-live="polite" className="sr-only" />
    </div>
  );
}
