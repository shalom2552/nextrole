import { copy } from "@nextrole/shared";
import { SkeletonLines } from "../components/SkeletonLines";

export function WidgetLoading({ rows }: { rows: number }) {
  return (
    <div role="status" aria-label={copy.common.loadingLabel} className="flex flex-col">
      {Array.from({ length: rows }, (_, at) => at).map((row) => (
        <div key={row} className="flex min-h-linked-row-min flex-col justify-center border-b px-card py-linked-row-y last:border-b-0">
          <SkeletonLines />
        </div>
      ))}
    </div>
  );
}
