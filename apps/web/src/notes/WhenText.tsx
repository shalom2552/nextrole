import { BellIcon, CheckIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NoteTone, WhenLine } from "./note-cards";

const tones: Record<NoteTone, string> = { due: "text-foreground", ahead: "text-muted-foreground", done: "text-faint" };

export function WhenText({ line, id, className }: { line: WhenLine; id?: string; className?: string }) {
  const Icon = line.tone === "done" ? CheckIcon : BellIcon;
  return (
    <p id={id} data-slot="note-when" data-tone={line.tone} className={cn("flex min-w-0 items-center gap-inline text-caption", tones[line.tone], className)}>
      <Icon aria-hidden className="size-icon shrink-0" />
      <span className="truncate">{line.text}</span>
    </p>
  );
}
