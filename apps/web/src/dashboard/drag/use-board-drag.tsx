import { addCard, copy, type Dashboard, type DropPlace, drawnLayout, drawnOrder, dropCard, placeOf, samePlace, type Widget, zonesOf } from "@nextrole/shared";
import { type ComponentProps, type PointerEvent as PressEvent, type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { newId } from "@/lib/new-id";
import { dragStart } from "../../components/drag-start";
import { scrollerOf, shownSpan } from "../../components/page-scroller";
import { tokenWidth } from "../../hooks/use-main-reaches";
import { type BoardDrawn, type Latest, type Place, type Say, type Tell, whereText } from "./board-move";
import { drawnBoxes, drawnRows, hitAt, placeAt } from "./target";
import { type Slide, useFlip } from "./use-flip";
import { type KeyboardMove, useKeyboardMove } from "./use-keyboard-move";

export interface Drop {
  place: DropPlace;
  held: string;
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

type End = "drop" | "back" | "gone";

interface Press {
  lifted: boolean;
  end: (how: End) => void;
}

interface Preview {
  overlay: HTMLElement;
  node: ReactNode;
}

interface Held {
  id: string;
  title: string;
  width: number;
  origin: DropPlace | null;
  overlay: HTMLElement;
  height: number;
  holding: (dashboard: Dashboard) => Dashboard;
  stop?: () => void;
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
  tell: Tell;
  paint: (preview: Preview | null) => void;
}

interface Board extends Lift {
  press: Press;
  done: () => void;
}

type Take = (lift: Lift) => Held | null;

const handle = "[data-slot=dashboard-widget] > [data-slot=card] > [data-slot=card-header]";

const headerActions = "[data-slot=widget-header-actions]";

const edgeSpeed = 0.25;

const touchesCancelable = () => undefined;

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
  const slide = useFlip();
  const active = useRef<Press | null>(null);
  const board = useRef<HTMLElement | null>(null);
  const keys = useKeyboardMove(latest, board, place !== undefined, slide, say, tell);
  const run = useCallback(
    (down: PointerEvent, take: Take) => {
      const root = board.current;
      if (!root || active.current || !down.isPrimary || down.button !== 0) return;
      const press: Press = { lifted: false, end: () => undefined };
      active.current = press;
      pressOn(down, root, take, {
        press,
        drawn: () => latest.current.drawn,
        show: setDrop,
        slide,
        say,
        tell,
        paint,
        done: () => {
          active.current = null;
        },
      });
    },
    [slide, say, tell],
  );
  const start = useCallback(
    (down: PointerEvent, cell: HTMLElement) => run(down, (lift) => cardHeld(cell, lift, (aim, to) => latest.current.place?.(aim, to))),
    [run],
  );
  const putBack = useCallback(() => {
    const press = active.current;
    if (!press?.lifted) return false;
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
      window.addEventListener("touchmove", touchesCancelable, { passive: false, signal: off.signal });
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

function pressOn(down: PointerEvent, root: HTMLElement, take: Take, board: Board) {
  const touch = down.pointerType === "touch";
  const off = new AbortController();
  const on = { signal: off.signal };
  let session: Session | null = null;
  let timer = 0;
  const end = (how: End) => {
    window.clearTimeout(timer);
    off.abort();
    board.done();
    const ended = session;
    session = null;
    if (!ended) return;
    const { held } = ended;
    if (how === "gone") {
      ended.stop();
      board.show(null);
      return;
    }
    const { dashboard, fit } = board.drawn();
    const place = how === "drop" && ended.place && !(held.origin && samePlace(ended.place, held.origin)) ? ended.place : null;
    const to = place && dropCard(held.holding(dashboard), held.id, place, fit);
    board.say(to ? words.dropped(held.title, whereText(drawnLayout(to, fit), held.id, drawnRows(root))) : words.putBack(held.title));
    board.slide(root, { id: held.id, box: held.overlay.getBoundingClientRect() });
    ended.stop();
    board.show(null);
    held.landed(to, place);
  };
  const begin = () => {
    const held = take(board);
    session = held && follow(root, held, { x: down.clientX, y: down.clientY }, board);
    if (!session) return end("back");
    board.press.lifted = true;
    root.setPointerCapture(down.pointerId);
    root.addEventListener("lostpointercapture", (event) => event.target === root && end("back"), on);
    document.getSelection()?.removeAllRanges();
  };
  const ours = (event: PointerEvent) => event.pointerId === down.pointerId;
  window.addEventListener(
    "pointermove",
    (event) => {
      if (!ours(event)) return;
      if (!session) {
        const far = Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY);
        if (touch && far > dragStart.tolerance) end("back");
        if (touch || far <= dragStart.distance) return;
        begin();
      }
      session?.move(event.clientX, event.clientY);
    },
    on,
  );
  window.addEventListener("pointerup", (event) => ours(event) && end("drop"), on);
  window.addEventListener("pointercancel", (event) => ours(event) && end("back"), on);
  window.addEventListener("blur", () => end("back"), on);
  window.addEventListener("dragstart", (event) => event.preventDefault(), on);
  document.addEventListener("selectionchange", () => session && document.getSelection()?.removeAllRanges(), on);
  if (touch) {
    window.addEventListener("contextmenu", (event) => event.preventDefault(), on);
    timer = window.setTimeout(begin, dragStart.delay);
    const pressed = down.target;
    const lift = new AbortController();
    const touchOn = { signal: lift.signal, passive: false };
    const hold = (event: Event) => board.press.lifted && event.preventDefault();
    pressed?.addEventListener("touchmove", hold, touchOn);
    pressed?.addEventListener(
      "touchend",
      (event) => {
        lift.abort();
        hold(event);
      },
      touchOn,
    );
    pressed?.addEventListener("touchcancel", () => lift.abort(), touchOn);
  }
  board.press.end = end;
}

function edgeDepth(scroller: Element, y: number, edge: number) {
  const { top, bottom } = shownSpan(scroller);
  return y < top + edge ? Math.max(-edge, y - top - edge) : y > bottom - edge ? Math.min(edge, y - bottom + edge) : 0;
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
  return {
    id,
    title: titleOf(id),
    width,
    origin,
    overlay,
    height: box.height,
    holding: (dashboard) => dashboard,
    landed: (to) => {
      if (to) place({ id }, to);
      else cell.focus({ preventScroll: true });
    },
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
    width: carried.widget.width,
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
  const { id, origin, width, height, overlay } = held;
  const zones = zonesOf(layout);
  const scroller = scrollerOf(root);
  const edge = tokenWidth("--spacing-drag-edge");
  const pointer = { ...start };
  let moved = false;
  let rest = edgeDepth(scroller, start.y, edge);
  let refused: DropPlace | null = null;
  let still = 0;
  const showAt = (place: DropPlace | null) => show(place && { place, held: id, width, height });
  const landed = (next: DropPlace) => {
    if (origin !== null && samePlace(next, origin)) return layout;
    const { dashboard, fit } = drawn();
    const to = dropCard(held.holding(dashboard), id, next, fit);
    return to && drawnLayout(to, fit);
  };
  const aim = () => {
    if (performance.now() < still) return;
    const hit = hitAt(root, zones, pointer.x, pointer.y);
    if (hit === "outside") {
      if (session.place === origin) return;
      session.place = origin;
      still = performance.now() + slide(root);
      showAt(origin);
      return;
    }
    const next = placeAt(hit, pointer.x, pointer.y, drawnBoxes(root), id);
    if (!next || (session.place && samePlace(next, session.place)) || (refused && samePlace(next, refused))) return;
    const shown = landed(next);
    if (!shown) {
      refused = next;
      return;
    }
    const slotKept = session.place !== null && samePlace({ ...next, joins: session.place.joins }, session.place);
    session.place = next;
    if (slotKept) return;
    still = performance.now() + slide(root);
    showAt(next);
    tell(() => words.moved(whereText(shown, id, drawnRows(root))));
  };
  let frame = 0;
  const tick = () => {
    const depth = edgeDepth(scroller, pointer.y, edge);
    if (Math.sign(depth) !== Math.sign(rest)) rest = 0;
    if (moved && Math.abs(depth) > Math.abs(rest)) scroller.scrollTop += (depth - rest) * edgeSpeed;
    aim();
    frame = requestAnimationFrame(tick);
  };
  const session: Session = {
    held,
    place: origin,
    move: (x, y) => {
      pointer.x = x;
      pointer.y = y;
      moved ||= Math.hypot(x - start.x, y - start.y) > dragStart.tolerance;
      overlay.style.setProperty("translate", `${x - start.x}px ${y - start.y}px`);
    },
    stop: () => {
      cancelAnimationFrame(frame);
      overlay.remove();
      held.stop?.();
    },
  };
  frame = requestAnimationFrame(tick);
  showAt(origin);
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
      {drag.preview}
      <p ref={drag.region} aria-live="polite" className="sr-only" />
    </div>
  );
}
