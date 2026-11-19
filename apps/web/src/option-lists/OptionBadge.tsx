import type { ComponentProps, CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { HiddenNames, OverflowList } from "../components/OverflowList";

export function colorStyle(hex: string | undefined): CSSProperties {
  return { "--option-color": hex ?? "var(--muted-foreground)" } as CSSProperties;
}

export function ColorDot({ hex, className }: { hex: string | undefined; className?: string }) {
  return (
    <span
      aria-hidden
      data-slot="color-dot"
      style={colorStyle(hex)}
      className={cn("inline-block size-dot shrink-0 rounded-chip bg-(--option-color)", className)}
    />
  );
}

// A colored option's value (a Stage) as the design draws it in every place: its color's dot, then its name as plain
// text. With no color it is the name alone. Top-aligned: an inline-flex box with a clipped child sits on its bottom edge,
// a pixel below the text beside it.
export function ColorOption({ name, hex, className }: { name: string; hex: string | undefined; className?: string }) {
  return (
    <span data-slot="color-option" className={cn("inline-flex min-w-0 max-w-full items-center gap-option-dot-gap align-top", className)}>
      {hex && <ColorDot hex={hex} className="size-option-dot" />}
      <span className="truncate" title={name}>
        {name}
      </span>
    </span>
  );
}

type OptionBadgeProps = Omit<ComponentProps<"span">, "children"> & { name: string; hex: string | undefined };

// A pill tinted with the option's color; its text mixes that color with the foreground, so any color in Colors reads.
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

interface Badge {
  id: string;
  name: string;
  hex: string | undefined;
}

// Values on one line: as many as fit, then "+N" naming the rest (`HiddenNames`). `dots` draws
// each as a colored option (`ColorOption`) instead of a pill.
export function BadgeLine({ items, dots = false }: { items: readonly Badge[]; dots?: boolean }) {
  return (
    <OverflowList
      items={items}
      getKey={(item) => item.id}
      renderItem={(item) => (dots ? <ColorOption name={item.name} hex={item.hex} className="shrink-0" /> : <OptionBadge name={item.name} hex={item.hex} />)}
      renderMore={(hidden) => (
        <HiddenNames names={hidden.map((item) => item.name)}>
          {dots ? (
            <span aria-hidden className="text-muted-foreground">{`+${hidden.length}`}</span>
          ) : (
            <OptionBadge name={`+${hidden.length}`} hex={undefined} aria-hidden />
          )}
        </HiddenNames>
      )}
    />
  );
}
