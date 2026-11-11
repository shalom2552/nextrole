import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

// User colours come from the Palette (decisions D13); a missing one shows neutral.
function colourStyle(hex: string | undefined): CSSProperties {
  return { "--option-colour": hex ?? "var(--muted-foreground)" } as CSSProperties;
}

export function ColourDot({ hex, className }: { hex: string | undefined; className?: string }) {
  return (
    <span
      aria-hidden
      style={colourStyle(hex)}
      className={cn("inline-block size-3 shrink-0 rounded-full bg-(--option-colour)", className)}
    />
  );
}

export function OptionBadge({ name, hex, className }: { name: string; hex: string | undefined; className?: string }) {
  return (
    <span
      style={colourStyle(hex)}
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-md border border-(--option-colour)/50 bg-(--option-colour)/15 px-1.5 py-0.5 text-xs font-medium",
        className,
      )}
    >
      <ColourDot hex={hex} className="size-2" />
      <span className="truncate">{name}</span>
    </span>
  );
}
