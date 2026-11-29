import { CalendarIcon, ClockIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface DateBoxProps {
  time?: boolean;
  clearable?: boolean;
  worded?: boolean;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

export function DateBox({ time, clearable, worded, disabled, className, children }: DateBoxProps) {
  const Icon = time ? ClockIcon : CalendarIcon;
  return (
    <div data-slot="date-input" data-clearable={clearable || undefined} data-worded={worded || undefined} data-disabled={disabled || undefined} className={cn("relative flex min-w-0 items-center", className)}>
      {children}
      <Icon data-slot="date-icon" aria-hidden className="pointer-events-none absolute" />
    </div>
  );
}
