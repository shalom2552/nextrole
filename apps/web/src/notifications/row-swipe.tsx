import type { LucideIcon } from "lucide-react";
import { type MouseEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface RowAction {
  label: string;
  icon: LucideIcon;
  run: () => void;
  leaves?: boolean;
}

interface Drag {
  pointer: number;
  x: number;
  y: number;
  width: number;
  swiping: boolean;
}

const slop = 10;

const reach = 0.35;

const clickAfter = 400;

const leaveWait = 3000;

export function useRowSwipe({ enabled, left, right }: { enabled: boolean; left?: RowAction; right?: RowAction }) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<Drag | null>(null);
  const swipedAt = useRef(Number.NEGATIVE_INFINITY);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(leaving.current), []);

  const held = (dx: number) => (dx < 0 ? (left ? dx : 0) : right ? dx : 0);
  const finish = (event: PointerEvent<HTMLElement>, act: boolean) => {
    const start = drag.current;
    if (!start || start.pointer !== event.pointerId) return;
    drag.current = null;
    if (!start.swiping) return;
    swipedAt.current = event.timeStamp;
    setDragging(false);
    const dx = held(event.clientX - start.x);
    const action = act && Math.abs(dx) >= start.width * reach ? (dx < 0 ? left : right) : undefined;
    if (action?.leaves) {
      setOffset(Math.sign(dx) * start.width);
      leaving.current = setTimeout(() => setOffset(0), leaveWait);
    } else setOffset(0);
    action?.run();
  };

  const handlers = enabled
    ? {
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
          if (!event.isPrimary || (event.target as Element).closest("[data-slot=notification-controls]")) return;
          drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, width: event.currentTarget.offsetWidth, swiping: false };
        },
        onPointerMove: (event: PointerEvent<HTMLElement>) => {
          const start = drag.current;
          if (!start || start.pointer !== event.pointerId) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (!start.swiping) {
            if (Math.abs(dy) > slop && Math.abs(dy) >= Math.abs(dx)) drag.current = null;
            if (Math.abs(dx) <= slop || Math.abs(dx) < Math.abs(dy)) return;
            start.swiping = true;
            setDragging(true);
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          setOffset(held(dx));
        },
        onPointerUp: (event: PointerEvent<HTMLElement>) => finish(event, true),
        onPointerCancel: (event: PointerEvent<HTMLElement>) => finish(event, false),
        onClickCapture: (event: MouseEvent<HTMLElement>) => {
          if (event.timeStamp - swipedAt.current > clickAfter) return;
          event.preventDefault();
          event.stopPropagation();
        },
      }
    : {};

  const shown = offset < 0 ? left : offset > 0 ? right : undefined;
  const armed = !dragging || (drag.current !== null && Math.abs(offset) >= drag.current.width * reach);
  const reveal = shown && (
    <span
      aria-hidden
      data-slot="notification-swipe"
      data-armed={armed || undefined}
      className={cn(
        "absolute inset-y-0 flex items-center gap-chips overflow-hidden px-[calc(var(--bleed)+var(--spacing-picker-item-x))] text-caption whitespace-nowrap",
        offset < 0 ? "right-0 justify-end" : "left-0",
      )}
      style={{ width: Math.abs(offset) }}
    >
      <shown.icon className="size-icon shrink-0" />
      {shown.label}
    </span>
  );

  return { offset, dragging, handlers, reveal };
}
