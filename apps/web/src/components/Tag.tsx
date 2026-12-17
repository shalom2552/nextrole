import type { ReactNode } from "react";

export function Tag({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <span id={id} data-slot="tag" className="inline-flex h-chip min-w-0 items-center overflow-hidden whitespace-nowrap rounded-chip bg-surface-2 px-chip-x text-chip text-muted-foreground">
      {children}
    </span>
  );
}
