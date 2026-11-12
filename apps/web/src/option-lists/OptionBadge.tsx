import type { ComponentProps, CSSProperties } from "react";
import { cn } from "@/lib/utils";

// User colors come from the Palette; a missing one shows neutral.
function colorStyle(hex: string | undefined): CSSProperties {
  return { "--option-color": hex ?? "var(--muted-foreground)" } as CSSProperties;
}

export function ColorDot({ hex, className }: { hex: string | undefined; className?: string }) {
  return (
    <span
      aria-hidden
      style={colorStyle(hex)}
      className={cn("inline-block size-dot shrink-0 rounded-chip bg-(--option-color)", className)}
    />
  );
}

type OptionBadgeProps = Omit<ComponentProps<"span">, "children"> & { name: string; hex: string | undefined };

// A pill tinted with the option's color; its text mixes that color with the foreground, so any Palette color reads.
export function OptionBadge({ name, hex, className, style, ...props }: OptionBadgeProps) {
  return (
    <span
      style={{ ...colorStyle(hex), ...style }}
      className={cn(
        "inline-flex h-chip max-w-full shrink-0 items-center rounded-chip bg-option-tint px-chip-x text-chip text-option-ink",
        className,
      )}
      {...props}
    >
      <span className="truncate">{name}</span>
    </span>
  );
}
