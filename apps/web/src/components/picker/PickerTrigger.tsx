import { ChevronDownIcon, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { cutTitle } from "../cut-title";

type PickerTriggerProps = Omit<ComponentProps<"button">, "children" | "type"> & {
  text: string | undefined;
  placeholder: string;
  loading?: boolean;
  leading?: ReactNode;
  display?: ReactNode;
  chevron?: LucideIcon;
};

export const fieldButton =
  "flex h-control w-full min-w-0 items-center gap-icon-label rounded-item border border-input bg-background text-start text-body outline-none transition-colors hover:border-rule-strong focus-visible:border-ring";

export function PickerTrigger({ text, placeholder, loading = false, leading, display, chevron: Chevron = ChevronDownIcon, className, ...props }: PickerTriggerProps) {
  return (
    <button type="button" aria-busy={loading || undefined} className={cn(fieldButton, "justify-between px-picker-x", className)} {...props} data-slot="option-picker-trigger">
      {loading ? (
        <Skeleton className="h-line flex-1" />
      ) : (
        <span className="flex min-w-0 items-center gap-option-dot-gap">
          {leading}
          <span {...cutTitle(text)} data-placeholder={!text || undefined} className={cn("min-w-0 truncate", !text && "text-faint")}>
            {text ? (display ?? text) : placeholder}
            {text && <span data-slot="picker-text-end" aria-hidden />}
          </span>
        </span>
      )}
      <Chevron data-slot="picker-chevron" className="size-picker-chevron shrink-0" />
    </button>
  );
}
