import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { type Chord, chordParts, onMac } from "../commands/keys";

type KbdProps = Omit<ComponentProps<"kbd">, "children"> & ({ chord: Chord; typed?: never } | { typed: string; chord?: never });

export function Kbd({ chord, typed, className, ...props }: KbdProps) {
  const mac = onMac();
  return (
    <kbd className={cn("whitespace-nowrap rounded-key border bg-muted px-key-x font-sans text-key text-muted-foreground", className)} {...props}>
      {chord ? chordParts(chord, mac).join(mac ? "" : " ") : typed}
    </kbd>
  );
}
