import { ChevronDownIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type PickerTriggerProps = Omit<ComponentProps<"button">, "children" | "type"> & {
  text: string | undefined;
  placeholder: string;
  loading?: boolean;
  leading?: ReactNode;
  display?: ReactNode;
  detail?: { text: string; display?: ReactNode; className?: string };
  textHidden?: boolean;
};

export function PickerTrigger({ text, placeholder, loading = false, leading, display, detail, textHidden = false, className, ...props }: PickerTriggerProps) {
  const shown = (
    <span data-placeholder={!text || undefined} className={cn("min-w-0 truncate", !text && "text-faint", textHidden && "sr-only")}>
      {text ? (display ?? text) : placeholder}
      {text && <span data-slot="picker-text-end" aria-hidden />}
    </span>
  );
  return (
    <button
      type="button"
      data-detail={detail ? "" : undefined}
      title={textHidden ? undefined : [text, detail?.text].filter(Boolean).join("\n") || undefined}
      aria-busy={loading || undefined}
      className={cn(
        "flex h-control w-full min-w-0 items-center justify-between gap-icon-label rounded-item border border-input bg-background px-picker-x text-left text-body outline-none transition-colors hover:border-rule-strong focus-visible:border-ring",
        className,
      )}
      {...props}
      data-slot="option-picker-trigger"
    >
      {loading ? (
        <Skeleton className="h-line flex-1" />
      ) : (
        <span className="flex min-w-0 items-center gap-option-dot-gap">
          {leading}
          {detail ? (
            <span className="flex min-w-0 flex-col">
              {shown}
              <span data-slot="picker-detail" className={cn("min-w-0 truncate text-caption", detail.className)}>
                {detail.display ?? detail.text}
              </span>
            </span>
          ) : (
            shown
          )}
        </span>
      )}
      <ChevronDownIcon data-slot="picker-chevron" className="size-picker-chevron shrink-0" />
    </button>
  );
}
