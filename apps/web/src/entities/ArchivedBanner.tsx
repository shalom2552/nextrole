import { copy, readDate } from "@nextrole/shared";
import { ArchiveIcon, ArchiveRestoreIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToday } from "../hooks/use-today";

interface ArchivedBannerProps {
  at: string;
  busy: boolean;
  onRestore: () => void;
}

export function ArchivedBanner({ at, busy, onRestore }: ArchivedBannerProps) {
  const today = useToday();
  return (
    <div data-slot="archived-banner" className="flex shrink-0 items-center gap-buttons border-b bg-muted px-edge py-banner-y text-body">
      <ArchiveIcon aria-hidden className="size-icon shrink-0 text-muted-foreground" />
      <p className="min-w-0 flex-1">
        {copy.records.archived.banner(readDate(at, today, { near: copy.common.near }))}
        <span className="max-sm:hidden"> {copy.records.archived.hidden}</span>
      </p>
      <Button variant="outline" size="sm" className="shrink-0" disabled={busy} onClick={onRestore}>
        <ArchiveRestoreIcon aria-hidden />
        {copy.common.restore}
      </Button>
    </div>
  );
}
