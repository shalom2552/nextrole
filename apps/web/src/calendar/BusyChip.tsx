import { copy, type ExternalCalendarEvent } from "@nextrole/shared";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface BusyChipProps {
  event: ExternalCalendarEvent;
  selected?: boolean;
  onOpen?: ((event: ExternalCalendarEvent, opener: HTMLElement) => void) | undefined;
  className?: string;
  children?: ReactNode;
}

export function BusyChip({ event, selected = false, onOpen, className, children }: BusyChipProps) {
  const parts = {
    "data-slot": "calendar-busy-chip",
    title: event.title,
    className: cn("flex min-w-0 items-center rounded-item px-calendar-chip-x text-start text-calendar-chip", className),
  };
  const body = (
    <>
      <span className="min-w-0 truncate">{event.title}</span>
      {children}
    </>
  );
  if (!onOpen) return <span {...parts}>{body}</span>;
  return (
    <button
      type="button"
      {...parts}
      data-selected={selected ? "true" : undefined}
      aria-label={copy.calendar.busyName(event.title, event.calendarName, copy.calendar.allDay)}
      onClick={(click) => onOpen(event, click.currentTarget)}
      className={cn(parts.className, "cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring")}
    >
      {body}
    </button>
  );
}
