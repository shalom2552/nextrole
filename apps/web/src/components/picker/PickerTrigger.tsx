import { ChevronDownIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type PickerTriggerProps = Omit<ComponentProps<"button">, "children" | "type" | "title"> & {
  text: string | undefined;
  placeholder: string;
  loading?: boolean;
  leading?: ReactNode;
  display?: ReactNode;
};

export function PickerTrigger({ text, placeholder, loading = false, leading, display, className, ...props }: PickerTriggerProps) {
  return (
    <button
      type="button"
      data-slot="option-picker-trigger"
      title={text || undefined}
      aria-busy={loading || undefined}
      className={cn(
        "flex h-control w-full min-w-0 items-center justify-between gap-icon-label rounded-item border border-input bg-background px-picker-x text-left text-body outline-none transition-colors hover:border-rule-strong focus-visible:border-ring",
        className,
      )}
      {...props}
    >
      {loading ? (
        <Skeleton className="h-line flex-1" />
      ) : (
        <span className="flex min-w-0 items-center gap-option-dot-gap">
          {text && leading}
          <span data-placeholder={!text || undefined} className={cn("min-w-0 truncate", !text && "text-faint")}>
            {text ? (display ?? text) : placeholder}
            {text && <span data-slot="picker-text-end" aria-hidden />}
          </span>
        </span>
      )}
      <ChevronDownIcon className="size-picker-chevron shrink-0" />
    </button>
  );
}
