import { copy } from "@nextrole/shared";
import type { ReactNode } from "react";

export function ArchivedMark() {
  return <span className="shrink-0 text-caption text-muted-foreground">{copy.records.archived.mark}</span>;
}

export function MarkedName({ name, archived }: { name: ReactNode; archived: boolean }) {
  if (!archived) return name;
  return (
    <span className="flex min-w-0 items-baseline gap-chips">
      <span className="min-w-0 truncate">{name}</span>
      <ArchivedMark />
    </span>
  );
}
