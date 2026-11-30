import { copy } from "@nextrole/shared";
import { SkeletonLines } from "../components/SkeletonLines";

const loadingRows = ["first", "second", "third"];

export function WidgetLoading() {
  return (
    <div role="status" aria-label={copy.common.loadingLabel} className="flex flex-col">
      {loadingRows.map((row) => (
        <div key={row} className="flex min-h-linked-row-min flex-col justify-center border-b px-card py-linked-row-y last:border-b-0">
          <SkeletonLines />
        </div>
      ))}
    </div>
  );
}
