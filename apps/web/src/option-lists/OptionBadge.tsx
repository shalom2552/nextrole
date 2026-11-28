import type { ComponentProps, CSSProperties, ReactNode } from "react";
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
      className={cn("inline-block size-dot shrink-0 rounded-chip bg-(--option-color) inset-ring inset-ring-dot-ring", className)}
    />
  );
}

interface DotNameProps {
  slot: string;
  dot: ReactNode;
  title: string;
  className?: string;
  children: ReactNode;
}

export function DotName({ slot, dot, title, className, children }: DotNameProps) {
  return (
    <span data-slot={slot} className={cn("inline-flex min-w-0 max-w-full items-center gap-option-dot-gap align-top", className)}>
      {dot}
      <span className="truncate" title={title}>
        {children}
      </span>
    </span>
  );
}

export function ColorOption({ name, hex, className }: { name: string; hex: string | undefined; className?: string }) {
  return (
    <DotName slot="color-option" dot={hex && <ColorDot hex={hex} className="size-option-dot" />} title={name} className={className}>
      {name}
    </DotName>
  );
}

type OptionBadgeProps = Omit<ComponentProps<"span">, "children"> & { name: string; hex: string | undefined };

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
