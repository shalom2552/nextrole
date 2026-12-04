import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { type Chord, chordParts, onMac } from "@/lib/chord";

type KbdProps = Omit<ComponentProps<"kbd">, "children"> & ({ chord: Chord; typed?: never } | { typed: string; chord?: never });

export function Kbd({ chord, typed, className, ...props }: KbdProps) {
  const mac = onMac();
  return (
    <kbd className={cn("inline-block min-w-key whitespace-nowrap rounded-key border bg-muted px-key-x text-center font-sans text-key text-muted-foreground", className)} {...props}>
      {chord ? chordParts(chord, mac).join(mac ? "" : " ") : typed}
    </kbd>
  );
}
