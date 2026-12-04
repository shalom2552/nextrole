import { copy } from "@nextrole/shared";
import { ArchiveIcon } from "lucide-react";
import type { ReactNode } from "react";
import { HoverTip } from "./HoverTip";

const mark = copy.records.archived.mark;

export function ArchivedMark({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <HoverTip tip={mark}>
        <span role="img" aria-label={mark} className="flex shrink-0 self-center text-muted-foreground">
          <ArchiveIcon aria-hidden className="size-icon" />
        </span>
      </HoverTip>
    );
  }
  return <span className="shrink-0 text-caption text-muted-foreground">{mark}</span>;
}

export function MarkedName({ name, archived, compact = false }: { name: ReactNode; archived: boolean; compact?: boolean }) {
  if (!archived) return name;
  return (
    <span className="flex min-w-0 items-baseline gap-chips">
      <span className="min-w-0 truncate">{name}</span>
      <ArchivedMark compact={compact} />
    </span>
  );
}
