import { Tabs } from "radix-ui";
import { cn } from "@/lib/utils";

interface DayTabProps {
  value: string;
  label: string;
  weekday?: string;
  face: string;
  today?: boolean;
  count: string;
  alert?: boolean;
}

export function DayTab({ value, label, weekday, face, today = false, count, alert = false }: DayTabProps) {
  return (
    <Tabs.Trigger
      value={value}
      aria-label={label}
      onMouseDown={(event) => event.currentTarget.focus({ focusVisible: false })}
      className="flex min-w-0 flex-col items-center rounded-item py-segment outline-none hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-muted"
    >
      {weekday !== undefined && (
        <span aria-hidden className="text-calendar-weekday text-faint uppercase">
          {weekday}
        </span>
      )}
      <span aria-hidden className={cn("grid h-calendar-today min-w-calendar-today place-items-center rounded-full text-calendar-date", today && "bg-primary text-primary-foreground")}>
        {face}
      </span>
      <span aria-hidden className={cn("min-h-lh text-count tabular-nums", alert ? "text-overdue" : "text-faint")}>
        {count}
      </span>
    </Tabs.Trigger>
  );
}
