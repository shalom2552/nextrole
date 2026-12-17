import { CalendarIcon, ClockIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface DateBoxProps {
  time?: boolean;
  clearable?: boolean;
  words?: string | null;
  faint?: boolean;
  className?: string;
  children: ReactNode;
}

export function DateBox({ time, clearable, words = null, faint, className, children }: DateBoxProps) {
  const Icon = time ? ClockIcon : CalendarIcon;
  return (
    <div data-slot="date-input" data-clearable={clearable || undefined} data-worded={words !== null || undefined} className={cn("relative flex min-w-0 items-center", className)}>
      {words !== null && (
        <span data-slot="date-words" aria-hidden className={cn("pointer-events-none absolute inset-y-0 left-0 flex min-w-0 items-center truncate", faint && "text-faint")}>
          {words}
        </span>
      )}
      {children}
      <Icon data-slot="date-icon" aria-hidden className="pointer-events-none absolute" />
    </div>
  );
}
