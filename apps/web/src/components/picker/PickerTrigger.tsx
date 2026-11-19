import { ChevronDownIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type PickerTriggerProps = Omit<ComponentProps<"button">, "children" | "type" | "title"> & {
  // What is picked now, as text; empty shows the placeholder.
  text: string | undefined;
  placeholder: string;
  // A value is set but its name has not loaded: an empty look would read as no value.
  loading?: boolean;
  // Drawn before the text while a value is shown (a colored option's dot).
  leading?: ReactNode;
};

// The box every picker opens from. Its slot is what `index.css` restyles for a value edited in place.
export function PickerTrigger({ text, placeholder, loading = false, leading, className, ...props }: PickerTriggerProps) {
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
            {text || placeholder}
            {/* Where the text ends, for a button placed right after it (`index.css`, the record name's open arrow). */}
            {text && <span data-slot="picker-text-end" aria-hidden />}
          </span>
        </span>
      )}
      <ChevronDownIcon className="size-picker-chevron shrink-0" />
    </button>
  );
}
