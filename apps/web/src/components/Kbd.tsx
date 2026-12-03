import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { type Chord, chordParts, onMac } from "../commands/keys";

export function Kbd({ chord, className, ...props }: ComponentProps<"kbd"> & { chord: Chord }) {
  const mac = onMac();
  return (
    <kbd className={cn("whitespace-nowrap rounded-key border bg-muted px-key-x font-sans text-key text-muted-foreground", className)} {...props}>
      {chordParts(chord, mac).join(mac ? "" : " ")}
    </kbd>
  );
}
