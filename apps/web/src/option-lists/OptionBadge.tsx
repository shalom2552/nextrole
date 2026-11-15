import type { ComponentProps, CSSProperties } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { OverflowList } from "../components/OverflowList";

export function colorStyle(hex: string | undefined): CSSProperties {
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

interface Badge {
  id: string;
  name: string;
  hex: string | undefined;
}

// Badges on one line: as many as fit, then "+N" naming the rest on hover, and to a screen reader in words. It is not a
// control: it often sits in a row that opens on a tap, where a button would be a control inside a control.
export function BadgeLine({ items }: { items: readonly Badge[] }) {
  return (
    <OverflowList
      items={items}
      getKey={(item) => item.id}
      renderItem={(item) => <OptionBadge name={item.name} hex={item.hex} />}
      renderMore={(hidden) => {
        const names = hidden.map((item) => item.name).join(", ");
        return (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <OptionBadge name={`+${hidden.length}`} hex={undefined} aria-hidden />
              </TooltipTrigger>
              <TooltipContent>{names}</TooltipContent>
            </Tooltip>
            <span className="sr-only">{`and ${names}`}</span>
          </>
        );
      }}
    />
  );
}
