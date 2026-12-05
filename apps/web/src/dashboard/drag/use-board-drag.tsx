import {
  type Announcements,
  type DndContextProps,
  MouseSensor,
  type MouseSensorOptions,
  TouchSensor,
  type TouchSensorOptions,
  useDraggable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS, getEventCoordinates } from "@dnd-kit/utilities";
import { type Dashboard, type DrawnLayout, type DropPlace, dropCard, placeOf, samePlace, zonesOf } from "@nextrole/shared";
import { type ComponentProps, type MouseEvent as PressEvent, type TouchEvent as HoldEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { mouseDrag } from "../../components/SortableRows";
import { tokenWidth } from "../../hooks/use-main-reaches";
import { hitAt, placeAt } from "./target";
import { type Slide, useFlip } from "./use-flip";

export interface Drop {
  place: DropPlace;
  width: number;
  height: number;
}

export type OnDrop = (id: string, place: DropPlace) => void;

export interface BoardDrawn {
  dashboard: Dashboard;
  fit: number;
  layout: DrawnLayout;
}

interface Session {
  id: string;
  root: Element;
  cell: HTMLElement;
  overlay: HTMLElement;
  origin: DropPlace;
  place: DropPlace;
  stop: () => void;
}

const handle = "[data-slot=dashboard-widget] > [data-slot=card] > [data-slot=card-header]";

const boardId = "dashboard-board";

const touchDrag = { activationConstraint: { delay: 250, tolerance: 8 } };

const edgeSpeed = 0.25;

const onHeader = (target: EventTarget) => target instanceof Element && target.closest(handle) !== null;

const [press] = MouseSensor.activators;
const [hold] = TouchSensor.activators;

class HeaderMouseSensor extends MouseSensor {
  static override activators = [{ eventName: "onMouseDown" as const, handler: (event: PressEvent, options: MouseSensorOptions) => onHeader(event.target) && press?.handler(event, options) === true }];
}

class HeaderTouchSensor extends TouchSensor {
  static override activators = [{ eventName: "onTouchStart" as const, handler: (event: HoldEvent, options: TouchSensorOptions) => onHeader(event.target) && hold?.handler(event, options) === true }];
}

const silent = () => undefined;

const announcements: Announcements = { onDragStart: silent, onDragOver: silent, onDragEnd: silent, onDragCancel: silent };

export function useBoardDrag(drawn: BoardDrawn, onDrop: OnDrop | undefined): { drop: Drop | null; context: DndContextProps } {
  const [drop, setDrop] = useState<Drop | null>(null);
  const slide = useFlip();
  const latest = useRef({ drawn, onDrop });
  useLayoutEffect(() => {
    latest.current = { drawn, onDrop };
  });
  const sensors = useSensors(useSensor(HeaderMouseSensor, mouseDrag), useSensor(HeaderTouchSensor, touchDrag));
  const context = useMemo<DndContextProps>(() => {
    let session: Session | null = null;
    const finish = (dropped: boolean) => {
      const ended = session;
      session = null;
      if (!ended) return;
      slide(ended.root, { id: ended.id, box: ended.overlay.getBoundingClientRect() });
      ended.stop();
      setDrop(null);
      if (dropped && !samePlace(ended.place, ended.origin)) latest.current.onDrop?.(ended.id, ended.place);
      else ended.cell.focus({ preventScroll: true });
    };
    return {
      sensors,
      autoScroll: false,
      accessibility: { announcements },
      onDragStart: ({ activatorEvent }) => {
        session = lift(activatorEvent, () => latest.current.drawn, setDrop, slide);
      },
      onDragEnd: () => finish(true),
      onDragCancel: () => finish(false),
    };
  }, [sensors, slide]);
  return { drop, context };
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

function lift(event: Event | null, drawn: () => BoardDrawn, show: (drop: Drop) => void, slide: Slide): Session | null {
  const start = event && getEventCoordinates(event);
  if (!start || !(event?.target instanceof Element)) return null;
  const { layout } = drawn();
  const cell = event.target.closest<HTMLElement>("[data-widget-id]");
  const root = cell?.closest("[data-slot=dashboard-board]");
  const id = cell?.dataset.widgetId;
  const origin = id === undefined ? null : placeOf(layout, id);
  if (!cell || !root || id === undefined || !origin) return null;
  const zones = zonesOf(layout);
  const width = zones.flatMap((zone) => zone.cards).find((card) => card.widget.id === id)?.widget.width ?? 1;
  const scroller = scrollerOf(root);
  const edge = tokenWidth("--spacing-drag-edge");
  const box = cell.getBoundingClientRect();
  const overlay = liftedCopy(cell, box);
  const cells = new Map([...root.querySelectorAll<HTMLElement>("[data-widget-id]")].map((one) => [one.dataset.widgetId, one]));
  const boxOf = (other: string) => cells.get(other)?.getBoundingClientRect() ?? box;
  const pointer = { ...start };
  const session: Session = { id, root, cell, overlay, origin, place: origin, stop: () => undefined };
  let refused: DropPlace | null = null;
  let still = 0;
  const offered = (place: DropPlace) => {
    const { dashboard, fit } = drawn();
    return samePlace(place, origin) || dropCard(dashboard, id, place, fit) !== null;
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
  };
  let frame = 0;
  const tick = () => {
    scrollNear(scroller, pointer.y, edge);
    aim();
    frame = requestAnimationFrame(tick);
  };
  const move = (moved: PointerEvent) => {
    pointer.x = moved.clientX;
    pointer.y = moved.clientY;
    overlay.style.transform = CSS.Translate.toString({ x: pointer.x - start.x, y: pointer.y - start.y, scaleX: 1, scaleY: 1 }) ?? "";
  };
  window.addEventListener("pointermove", move);
  frame = requestAnimationFrame(tick);
  session.stop = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("pointermove", move);
    overlay.remove();
    cell.hidden = false;
  };
  cell.hidden = true;
  show({ place: origin, width, height: box.height });
  return session;
}

function liftedCopy(cell: HTMLElement, box: DOMRect): HTMLElement {
  const clone = cell.cloneNode(true) as HTMLElement;
  for (const named of [clone, ...clone.querySelectorAll("[id]")]) named.removeAttribute("id");
  const overlay = document.createElement("div");
  overlay.dataset.slot = "widget-overlay";
  overlay.inert = true;
  overlay.setAttribute("aria-hidden", "true");
  overlay.className = "pointer-events-none fixed z-50 rounded-card shadow-lg";
  Object.assign(overlay.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  overlay.append(clone);
  document.body.append(overlay);
  return overlay;
}

export function DragRoot({ movable, ...props }: ComponentProps<"div"> & { movable: boolean }) {
  const { listeners, setNodeRef } = useDraggable({ id: boardId, disabled: !movable });
  return <div ref={setNodeRef} data-movable={movable ? "" : undefined} {...listeners} {...props} />;
}
