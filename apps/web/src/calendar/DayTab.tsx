import { Tabs } from "radix-ui";
import { type ComponentProps, createContext, type ReactNode, use } from "react";
import { cn } from "@/lib/utils";
import { thumbChoice, useSlidingThumb } from "../components/sliding-thumb";

const ThumbOf = createContext<(value: string) => ReactNode>(() => null);

interface DayTabListProps extends Omit<ComponentProps<typeof Tabs.List>, "ref"> {
  days: readonly string[];
  value: string;
}

export function DayTabList({ days, value, className, children, ...props }: DayTabListProps) {
  const { root, thumbAt } = useSlidingThumb<HTMLDivElement>(days.indexOf(value));
  return (
    <ThumbOf value={(day) => thumbAt(days.indexOf(day), "bg-muted")}>
      <Tabs.List ref={root} {...props} className={cn("isolate grid grid-cols-7 p-segment", className)}>
        {children}
      </Tabs.List>
    </ThumbOf>
  );
}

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
  const thumbOf = use(ThumbOf);
  return (
    <Tabs.Trigger
      {...thumbChoice}
      value={value}
      aria-label={label}
      onMouseDown={(event) => event.currentTarget.focus({ focusVisible: false })}
      className="relative flex min-w-0 flex-col items-center rounded-item py-segment outline-none transition-colors hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:hover:bg-transparent"
    >
      {thumbOf(value)}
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
