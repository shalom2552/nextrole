import { CheckIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { whenTones } from "../components/when-tone";
import { reminderIcon } from "../notifications/look";
import type { WhenLine } from "./note-cards";

export function WhenText({ line, id, className }: { line: WhenLine; id?: string; className?: string }) {
  const Icon = line.tone === "done" ? CheckIcon : reminderIcon;
  return (
    <span id={id} data-slot="note-when" data-tone={line.tone} className={cn("flex min-w-0 items-center gap-inline text-caption", whenTones[line.tone], className)}>
      <Icon aria-hidden className="size-icon shrink-0" />
      <span className="truncate">{line.text}</span>
    </span>
  );
}
