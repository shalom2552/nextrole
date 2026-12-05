import { addCard, copy, type Dashboard, type DropPlace, drawnLayout, drawnOrder, dropCard, placeOf, samePlace, type Widget, zonesOf } from "@nextrole/shared";
import { type ComponentProps, type PointerEvent as PressEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { newId } from "@/lib/new-id";
import { mouseDrag } from "../../components/SortableRows";
import { tokenWidth } from "../../hooks/use-main-reaches";
import { type BoardDrawn, type Latest, type Place, type Say, whereText } from "./board-move";
import { hitAt, placeAt } from "./target";
import { type Slide, useFlip } from "./use-flip";
import { type KeyboardMove, useKeyboardMove } from "./use-keyboard-move";

export interface Drop {
  place: DropPlace;
  width: number;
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
  still: (element: HTMLElement | null) => void;
}

export interface BoardDrag {
  drop: Drop | null;
  start: (down: PointerEvent, cell: HTMLElement) => void;
  hold: (root: HTMLElement | null) => (() => void) | undefined;
  keys: KeyboardMove;
  region: (region: HTMLElement | null) => void;
  carry: Carry;
}

interface Press {
  lifted: boolean;
  cancel: () => void;
}

interface Held {
  id: string;
  title: string;
  width: number;
  origin: DropPlace | null;
  overlay: HTMLElement;
  height: number;
  holding: (dashboard: Dashboard) => Dashboard;
  stop: () => void;
  landed: (to: Dashboard | null, place: DropPlace | null) => void;
}

interface Session {
  held: Held;
  place: DropPlace | null;
  move: (x: number, y: number) => void;
  stop: () => void;
}

interface Lift {
  drawn: () => BoardDrawn;
  show: (drop: Drop | null) => void;
  slide: Slide;
  say: Say;
}

interface Board extends Lift {
  press: Press;
  done: () => void;
}

type Take = (lift: Lift) => Held | null;

const handle = "[data-slot=dashboard-widget] > [data-slot=card] > [data-slot=card-header]";

const mouseStart = mouseDrag.activationConstraint.distance;

const touchStart = { delay: 250, tolerance: 8 };

const edgeSpeed = 0.25;

const words = copy.dashboard.edit.moving;

export function useBoardDrag(drawn: BoardDrawn, place: Place | undefined): BoardDrag {
  const [drop, setDrop] = useState<Drop | null>(null);
  const slide = useFlip();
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
  const keys = useKeyboardMove(latest, place !== undefined, slide, say);
  const active = useRef<Press | null>(null);
  const board = useRef<HTMLElement | null>(null);
  useEffect(() => () => active.current?.cancel(), []);
  const run = useCallback(
    (down: PointerEvent, take: Take) => {
      const root = board.current;
      if (!root || active.current || !down.isPrimary || down.button !== 0) return;
      const press: Press = { lifted: false, cancel: () => undefined };
      active.current = press;
      pressOn(down, root, take, {
        press,
        drawn: () => latest.current.drawn,
        show: setDrop,
        slide,
        say,
        done: () => {
          active.current = null;
        },
      });
    },
    [slide, say],
  );
  const start = useCallback(
    (down: PointerEvent, cell: HTMLElement) => run(down, (lift) => cardHeld(cell, lift, (aim, to) => latest.current.place?.(aim, to))),
    [run],
  );
  const halt = useCallback((event: TouchEvent) => {
    if (active.current?.lifted) event.preventDefault();
  }, []);
  const still = useCallback((element: HTMLElement | null) => element?.addEventListener("touchmove", halt, { passive: false }), [halt]);
  const carry = useMemo<Carry>(() => ({ start: (down, tile, carried) => run(down, () => carriedHeld(tile, carried)), still }), [run, still]);
  const { keyDown, blur } = keys;
  const hold = useCallback(
    (root: HTMLElement | null) => {
      if (!root) return;
      board.current = root;
      still(root);
      const off = new AbortController();
      root.addEventListener("keydown", (event) => keyDown(event, root), off);
      root.addEventListener("focusout", blur, off);
      return () => {
        off.abort();
        board.current = null;
      };
    },
    [keyDown, blur, still],
  );
  return { drop, start, hold, keys, region, carry };
}

function pressOn(down: PointerEvent, root: HTMLElement, take: Take, board: Board) {
  const touch = down.pointerType === "touch";
  const off = new AbortController();
  const on = { signal: off.signal };
  let session: Session | null = null;
  let timer = 0;
  const end = (dropped: boolean) => {
    window.clearTimeout(timer);
    off.abort();
    board.done();
    const ended = session;
    session = null;
    if (!ended) return;
    const { held } = ended;
    board.slide(root, { id: held.id, box: held.overlay.getBoundingClientRect() });
    ended.stop();
    board.show(null);
    const { dashboard, fit } = board.drawn();
    const place = dropped && ended.place && !(held.origin && samePlace(ended.place, held.origin)) ? ended.place : null;
    const to = place && dropCard(held.holding(dashboard), held.id, place, fit);
    board.say(to ? words.dropped(held.title, whereText(drawnLayout(to, fit), held.id)) : words.putBack(held.title));
    held.landed(to, place);
  };
  const begin = () => {
    const held = take(board);
    session = held && follow(root, held, { x: down.clientX, y: down.clientY }, board);
    if (!session) return end(false);
    board.press.lifted = true;
    root.setPointerCapture(down.pointerId);
    root.addEventListener("lostpointercapture", () => end(false), on);
    document.getSelection()?.removeAllRanges();
  };
  const ours = (event: PointerEvent) => event.pointerId === down.pointerId;
  window.addEventListener(
    "pointermove",
    (event) => {
      if (!ours(event)) return;
      if (!session) {
        const far = Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY);
        if (touch && far > touchStart.tolerance) end(false);
        if (touch || far <= mouseStart) return;
        begin();
      }
      session?.move(event.clientX, event.clientY);
    },
    on,
  );
  window.addEventListener("pointerup", (event) => ours(event) && end(true), on);
  window.addEventListener("pointercancel", (event) => ours(event) && end(false), on);
  window.addEventListener("blur", () => end(false), on);
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      if (session) event.preventDefault();
      end(false);
    },
    { ...on, capture: true },
  );
  window.addEventListener("dragstart", (event) => event.preventDefault(), on);
  document.addEventListener("selectionchange", () => session && document.getSelection()?.removeAllRanges(), on);
  if (touch) {
    window.addEventListener("contextmenu", (event) => event.preventDefault(), on);
    timer = window.setTimeout(begin, touchStart.delay);
  }
  board.press.cancel = () => end(false);
}

function scrollerOf(root: Element): Element {
  for (let at = root.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if ((overflowY === "auto" || overflowY === "scroll") && at.scrollHeight > at.clientHeight) return at;
  }
  return document.scrollingElement ?? document.documentElement;
}

function scrollNear(scroller: Element, y: number, edge: number) {
  const { top, bottom } = scroller === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
  const into = y < top + edge ? Math.max(-edge, y - top - edge) : y > bottom - edge ? Math.min(edge, y - bottom + edge) : 0;
  if (into !== 0) scroller.scrollTop += into * edgeSpeed;
}

function cardHeld(cell: HTMLElement, { drawn }: Lift, place: Place): Held | null {
  const { layout, titleOf } = drawn();
  const id = cell.dataset.widgetId;
  const origin = id === undefined ? null : placeOf(layout, id);
  if (id === undefined || !origin) return null;
  const width = drawnOrder(layout).find((card) => card.widget.id === id)?.widget.width ?? 1;
  const box = cell.getBoundingClientRect();
  const overlay = overlayAt(box, box.height);
  overlay.append(cleanCopy(cell));
  cell.hidden = true;
  return {
    id,
    title: titleOf(id),
    width,
    origin,
    overlay,
    height: box.height,
    holding: (dashboard) => dashboard,
    stop: () => {
      cell.hidden = false;
    },
    landed: (to) => {
      if (to) place({ id }, to);
      else cell.focus({ preventScroll: true });
    },
  };
}

function carriedHeld(tile: HTMLElement, carried: Carried): Held {
  const id = newId();
  const overlay = overlayAt(tile.getBoundingClientRect());
  const preview = createRoot(overlay);
  flushSync(() => preview.render(carried.preview));
  carried.lifted();
  return {
    id,
    title: carried.title,
    width: carried.widget.width,
    origin: null,
    overlay,
    height: overlay.getBoundingClientRect().height,
    holding: (dashboard) => addCard(dashboard, { ...carried.widget, id, home: "main", stack: 0 }),
    stop: () => preview.unmount(),
    landed: (to, place) => carried.landed(to && place ? { id, place } : null),
  };
}

function follow(root: HTMLElement, held: Held, start: { x: number; y: number }, { drawn, show, slide, say }: Lift): Session {
  const { layout } = drawn();
  const { id, origin, width, height, overlay } = held;
  const zones = zonesOf(layout);
  const scroller = scrollerOf(root);
  const edge = tokenWidth("--spacing-drag-edge");
  const cells = new Map([...root.querySelectorAll<HTMLElement>("[data-widget-id]")].map((one) => [one.dataset.widgetId, one]));
  const boxOf = (other: string) => cells.get(other)?.getBoundingClientRect() ?? overlay.getBoundingClientRect();
  const pointer = { ...start };
  let refused: DropPlace | null = null;
  let still = 0;
  const landed = (next: DropPlace) => {
    if (origin !== null && samePlace(next, origin)) return layout;
    const { dashboard, fit } = drawn();
    const to = dropCard(held.holding(dashboard), id, next, fit);
    return to && drawnLayout(to, fit);
  };
  const aim = () => {
    if (performance.now() < still) return;
    const hit = hitAt(root, zones, pointer.x, pointer.y);
    if (hit === "outside" && origin === null && session.place) {
      session.place = null;
      still = performance.now() + slide(root);
      show(null);
      return;
    }
    const next = placeAt(hit, pointer.x, pointer.y, boxOf, id);
    if (!next || (session.place && samePlace(next, session.place)) || (refused && samePlace(next, refused))) return;
    const shown = landed(next);
    if (!shown) {
      refused = next;
      return;
    }
    session.place = next;
    still = performance.now() + slide(root);
    show({ place: next, width, height });
    say(words.moved(whereText(shown, id)));
  };
  let frame = 0;
  const tick = () => {
    scrollNear(scroller, pointer.y, edge);
    aim();
    frame = requestAnimationFrame(tick);
  };
  const session: Session = {
    held,
    place: origin,
    move: (x, y) => {
      pointer.x = x;
      pointer.y = y;
      overlay.style.setProperty("translate", `${x - start.x}px ${y - start.y}px`);
    },
    stop: () => {
      cancelAnimationFrame(frame);
      overlay.remove();
      held.stop();
    },
  };
  frame = requestAnimationFrame(tick);
  if (origin) show({ place: origin, width, height });
  say(words.lifted(held.title, origin ? whereText(layout, id) : undefined));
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
    const header = event.target instanceof Element ? event.target.closest(handle) : null;
    const cell = header?.closest<HTMLElement>("[data-widget-id]");
    if (cell && event.currentTarget.contains(cell)) drag.start(event.nativeEvent, cell);
  };
  return (
    <div
      ref={movable ? drag.hold : undefined}
      data-movable={movable ? "" : undefined}
      onPointerDown={movable ? lift : undefined}
      {...props}
    >
      {children}
      <p ref={drag.region} aria-live="polite" className="sr-only" />
    </div>
  );
}
