import { type Announcements, type DndContextProps, MouseSensor, type MouseSensorOptions, useDraggable, useSensor, useSensors } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { type DrawnLayout, type DropPlace, zonesOf } from "@nextrole/shared";
import { type ComponentProps, type MouseEvent as PressEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { mouseDrag } from "../../components/SortableRows";
import { hitAt, placeAt, placeOf, samePlace } from "./target";

export interface Drop {
  place: DropPlace;
  width: number;
  height: number;
}

export type OnDrop = (id: string, place: DropPlace) => void;

interface Session {
  id: string;
  cell: HTMLElement;
  origin: DropPlace;
  place: DropPlace;
  stop: () => void;
}

const handle = "[data-slot=dashboard-widget] > [data-slot=card] > [data-slot=card-header]";

const boardId = "dashboard-board";

const [press] = MouseSensor.activators;

class HeaderSensor extends MouseSensor {
  static override activators = [
    {
      eventName: "onMouseDown" as const,
      handler: (event: PressEvent, options: MouseSensorOptions) => event.target instanceof Element && event.target.closest(handle) !== null && press?.handler(event, options) === true,
    },
  ];
}

const silent = () => undefined;

const announcements: Announcements = { onDragStart: silent, onDragOver: silent, onDragEnd: silent, onDragCancel: silent };

export function useBoardDrag(layout: DrawnLayout, onDrop: OnDrop | undefined): { drop: Drop | null; context: DndContextProps } {
  const [drop, setDrop] = useState<Drop | null>(null);
  const latest = useRef({ layout, onDrop });
  useLayoutEffect(() => {
    latest.current = { layout, onDrop };
  });
  const sensors = useSensors(useSensor(HeaderSensor, mouseDrag));
  const context = useMemo<DndContextProps>(() => {
    let session: Session | null = null;
    const finish = (dropped: boolean) => {
      const ended = session;
      session = null;
      if (!ended) return;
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
        session = lift(activatorEvent, latest.current.layout, setDrop);
      },
      onDragEnd: () => finish(true),
      onDragCancel: () => finish(false),
    };
  }, [sensors]);
  return { drop, context };
}

function lift(event: Event | null, layout: DrawnLayout, show: (drop: Drop) => void): Session | null {
  if (layout.phone || !(event instanceof MouseEvent) || !(event.target instanceof Element)) return null;
  const cell = event.target.closest<HTMLElement>("[data-widget-id]");
  const root = cell?.closest("[data-slot=dashboard-board]");
  const id = cell?.dataset.widgetId;
  const origin = id === undefined ? null : placeOf(layout, id);
  if (!cell || !root || id === undefined || !origin) return null;
  const zones = zonesOf(layout);
  const width = zones.flatMap((zone) => zone.cards).find((card) => card.widget.id === id)?.widget.width ?? 1;
  const box = cell.getBoundingClientRect();
  const overlay = liftedCopy(cell, box);
  const cells = new Map([...root.querySelectorAll<HTMLElement>("[data-widget-id]")].map((one) => [one.dataset.widgetId, one]));
  const boxOf = (other: string) => cells.get(other)?.getBoundingClientRect() ?? box;
  const pointer = { x: event.clientX, y: event.clientY };
  const session: Session = { id, cell, origin, place: origin, stop: () => undefined };
  const aim = () => {
    const next = placeAt(hitAt(root, zones, pointer.x, pointer.y), pointer.x, pointer.y, boxOf, id);
    if (!next || samePlace(next, session.place)) return;
    session.place = next;
    show({ place: next, width, height: box.height });
  };
  const move = (moved: PointerEvent) => {
    pointer.x = moved.clientX;
    pointer.y = moved.clientY;
    overlay.style.transform = CSS.Translate.toString({ x: pointer.x - event.clientX, y: pointer.y - event.clientY, scaleX: 1, scaleY: 1 }) ?? "";
    aim();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("scroll", aim, { capture: true, passive: true });
  session.stop = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("scroll", aim, { capture: true });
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
