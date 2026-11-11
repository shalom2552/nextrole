import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

// User colors come from the Palette (decisions D13); a missing one shows neutral.
function colorStyle(hex: string | undefined): CSSProperties {
  return { "--option-color": hex ?? "var(--muted-foreground)" } as CSSProperties;
}

export function ColorDot({ hex, className }: { hex: string | undefined; className?: string }) {
  return (
    <span
      aria-hidden
      style={colorStyle(hex)}
      className={cn("inline-block size-3 shrink-0 rounded-full bg-(--option-color)", className)}
    />
  );
}

export function OptionBadge({ name, hex, className }: { name: string; hex: string | undefined; className?: string }) {
  return (
    <span
      style={colorStyle(hex)}
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-md border border-(--option-color)/50 bg-(--option-color)/15 px-1.5 py-0.5 text-xs font-medium",
        className,
      )}
    >
      <ColorDot hex={hex} className="size-2" />
      <span className="truncate">{name}</span>
    </span>
  );
}
