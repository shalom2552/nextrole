import type { LucideIcon } from "lucide-react";

// The top of a record's page: its type's icon in a tile and its name, large. The page bar's h1 already names the page
// for assistive tech, so the name here is not read twice.
export function RecordHeader({ icon: Icon, title }: { icon: LucideIcon; title: string }) {
  return (
    <div className="flex min-w-0 items-center gap-cards">
      <span aria-hidden className="flex size-tile shrink-0 items-center justify-center rounded-tile border bg-card text-muted-foreground">
        <Icon className="size-tile-icon" />
      </span>
      <p aria-hidden className="min-w-0 truncate text-record-title">
        {title}
      </p>
    </div>
  );
}
