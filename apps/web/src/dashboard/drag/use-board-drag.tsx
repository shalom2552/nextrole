import { copy, type DropPlace, dropCard, placeOf, samePlace, zonesOf } from "@nextrole/shared";
import { type ComponentProps, type PointerEvent as PressEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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

export interface BoardDrag {
  drop: Drop | null;
  start: (down: PointerEvent, cell: HTMLElement) => void;
  hold: (root: HTMLElement | null) => (() => void) | undefined;
  keys: KeyboardMove;
  region: (region: HTMLElement | null) => void;
}

interface Press {
  lifted: boolean;
  cancel: () => void;
}

interface Session {
  id: string;
  cell: HTMLElement;
  overlay: HTMLElement;
  origin: DropPlace;
  place: DropPlace;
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
  place: Place;
  done: () => void;
}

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
  useEffect(() => () => active.current?.cancel(), []);
  const start = useCallback(
    (down: PointerEvent, cell: HTMLElement) => {
      if (active.current || !down.isPrimary || down.button !== 0) return;
      const press: Press = { lifted: false, cancel: () => undefined };
      active.current = press;
      pressCard(down, cell, {
        press,
        drawn: () => latest.current.drawn,
        show: setDrop,
        slide,
        say,
        place: (aim, to) => latest.current.place?.(aim, to),
        done: () => {
          active.current = null;
        },
      });
    },
    [slide, say],
  );
  const { keyDown, blur } = keys;
  const hold = useCallback(
    (root: HTMLElement | null) => {
      if (!root) return;
      const off = new AbortController();
      const still = (event: TouchEvent) => {
        if (active.current?.lifted) event.preventDefault();
      };
      root.addEventListener("touchmove", still, { passive: false, signal: off.signal });
      root.addEventListener("keydown", (event) => keyDown(event, root), off);
      root.addEventListener("focusout", blur, off);
      return () => off.abort();
    },
    [keyDown, blur],
  );
  return { drop, start, hold, keys, region };
}

function pressCard(down: PointerEvent, cell: HTMLElement, board: Board) {
  const root = cell.closest<HTMLElement>("[data-slot=dashboard-board]");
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
    if (!ended || !root) return;
    board.slide(root, { id: ended.id, box: ended.overlay.getBoundingClientRect() });
    ended.stop();
    board.show(null);
    const { dashboard, fit, layout, titleOf } = board.drawn();
    const to = dropped && !samePlace(ended.place, ended.origin) ? dropCard(dashboard, ended.id, ended.place, fit) : null;
    board.say(to ? words.dropped(titleOf(ended.id), whereText(layout, ended.id, ended.place)) : words.putBack(titleOf(ended.id)));
    if (to) board.place({ id: ended.id }, to);
    else ended.cell.focus({ preventScroll: true });
  };
  const begin = () => {
    session = root && lift(cell, root, { x: down.clientX, y: down.clientY }, board);
    if (!session || !root) return end(false);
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

function lift(cell: HTMLElement, root: Element, start: { x: number; y: number }, { drawn, show, slide, say }: Lift): Session | null {
  const { layout, titleOf } = drawn();
  const id = cell.dataset.widgetId;
  const origin = id === undefined ? null : placeOf(layout, id);
  if (id === undefined || !origin) return null;
  const zones = zonesOf(layout);
  const width = zones.flatMap((zone) => zone.cards).find((card) => card.widget.id === id)?.widget.width ?? 1;
  const scroller = scrollerOf(root);
  const edge = tokenWidth("--spacing-drag-edge");
  const box = cell.getBoundingClientRect();
  const overlay = liftedCopy(cell, box);
  const cells = new Map([...root.querySelectorAll<HTMLElement>("[data-widget-id]")].map((one) => [one.dataset.widgetId, one]));
  const boxOf = (other: string) => cells.get(other)?.getBoundingClientRect() ?? box;
  const pointer = { ...start };
  let refused: DropPlace | null = null;
  let still = 0;
  const offered = (next: DropPlace) => {
    const { dashboard, fit } = drawn();
    return samePlace(next, origin) || dropCard(dashboard, id, next, fit) !== null;
  };
  const aim = () => {
    if (performance.now() < still) return;
    const next = placeAt(hitAt(root, zones, pointer.x, pointer.y), pointer.x, pointer.y, boxOf, id);
    if (!next || samePlace(next, session.place) || (refused && samePlace(next, refused))) return;
    if (!offered(next)) {
      refused = next;
      return;
    }
    session.place = next;
    still = performance.now() + slide(root);
    show({ place: next, width, height: box.height });
    say(words.moved(whereText(layout, id, next)));
  };
  let frame = 0;
  const tick = () => {
    scrollNear(scroller, pointer.y, edge);
    aim();
    frame = requestAnimationFrame(tick);
  };
  const session: Session = {
    id,
    cell,
    overlay,
    origin,
    place: origin,
    move: (x, y) => {
      pointer.x = x;
      pointer.y = y;
      overlay.style.setProperty("translate", `${x - start.x}px ${y - start.y}px`);
    },
    stop: () => {
      cancelAnimationFrame(frame);
      overlay.remove();
      cell.hidden = false;
    },
  };
  frame = requestAnimationFrame(tick);
  cell.hidden = true;
  show({ place: origin, width, height: box.height });
  say(words.lifted(titleOf(id), whereText(layout, id, origin)));
  return session;
}

function liftedCopy(cell: HTMLElement, box: DOMRect): HTMLElement {
  const clone = cell.cloneNode(true) as HTMLElement;
  for (const named of [clone, ...clone.querySelectorAll("[id]")]) named.removeAttribute("id");
  const overlay = document.createElement("div");
  overlay.dataset.slot = "widget-overlay";
  overlay.dataset.lifted = "";
  overlay.inert = true;
  overlay.setAttribute("aria-hidden", "true");
  overlay.className = "pointer-events-none fixed z-50 rounded-card shadow-lg";
  Object.assign(overlay.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  overlay.append(clone);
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
