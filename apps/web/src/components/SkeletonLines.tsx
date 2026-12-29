import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface SkeletonLinesProps {
  captions?: number;
  stacked?: boolean;
  className?: string;
}

export function SkeletonLines({ captions = 1, stacked = false, className }: SkeletonLinesProps) {
  return (
    <div className={cn("flex min-w-0 flex-col", className)}>
      <div className={cn("flex items-center", stacked ? "h-stacked-line" : "h-(--text-row-title--line-height)")}>
        <Skeleton className="h-inbox-skeleton-title w-loading-name max-w-full" />
      </div>
      {Array.from({ length: captions }, (_, at) => at).map((line) => (
        <div key={line} className={cn("flex items-center", stacked ? "h-stacked-second" : "h-(--text-caption--line-height)")}>
          <Skeleton className={cn("h-inbox-skeleton-detail", line === captions - 1 ? "w-loading-short" : "w-full")} />
        </div>
      ))}
    </div>
  );
}
