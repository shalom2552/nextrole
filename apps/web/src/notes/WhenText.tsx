import type { EntityValues } from "@nextrole/shared";
import { CheckIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { whenTones } from "../components/when-tone";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { useToday } from "../hooks/use-today";
import { reminderIcon } from "../notifications/look";
import { besideDate, type WhenLine } from "./note-cards";

export function WhenText({ line, id, bell = true, className }: { line: WhenLine; id?: string; bell?: boolean; className?: string }) {
  const Icon = line.tone === "done" ? CheckIcon : bell ? reminderIcon : null;
  return (
    <p id={id} data-slot="note-when" data-tone={line.tone} className={cn("flex min-w-0 items-center gap-inline text-caption", whenTones[line.tone], className)}>
      {Icon && <Icon aria-hidden className="size-icon shrink-0" />}
      <span className="truncate">{line.text}</span>
    </p>
  );
}

export function DateWords({ values }: { values: EntityValues }) {
  const line = besideDate(values, useToday(), useMinuteClock());
  return line && <WhenText line={line} bell={false} className="h-choice" />;
}
