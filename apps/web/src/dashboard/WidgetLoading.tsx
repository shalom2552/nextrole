import { copy } from "@nextrole/shared";
import { Skeleton } from "@/components/ui/skeleton";

const loadingRows = ["first", "second", "third"];

export function WidgetLoading() {
  return (
    <div role="status" aria-label={copy.common.loadingLabel} className="flex flex-col">
      {loadingRows.map((row) => (
        <div key={row} className="flex min-h-linked-row-min flex-col justify-center border-b px-card py-linked-row-y last:border-b-0">
          <div className="flex h-(--text-row-title--line-height) items-center">
            <Skeleton className="h-inbox-skeleton-title w-loading-name max-w-full" />
          </div>
          <div className="flex h-(--text-caption--line-height) items-center">
            <Skeleton className="h-inbox-skeleton-detail w-loading-short" />
          </div>
        </div>
      ))}
    </div>
  );
}
