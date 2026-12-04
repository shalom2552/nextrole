import { copy } from "@nextrole/shared";
import { SkeletonLines } from "../components/SkeletonLines";
import { useLanded } from "./landed";
import { WidgetMoreSpace } from "./WidgetList";

export function WidgetLoading({ show, more = true }: { show: number; more?: boolean }) {
  const landed = useLanded();
  if (landed && "height" in landed) return <HeightLoading height={landed.height} />;
  const rows = landed ? landed.rows : show;
  return (
    <div role="status" aria-label={copy.common.loadingLabel}>
      <div className="flex flex-col">
        {Array.from({ length: rows }, (_, at) => at).map((row) => (
          <div key={row} className="flex min-h-linked-row-min flex-col justify-center border-b px-card py-linked-row-y last:border-b-0">
            <SkeletonLines />
          </div>
        ))}
      </div>
      {(landed ? landed.more : more) && <WidgetMoreSpace />}
    </div>
  );
}

export function HeightLoading({ height }: { height: number | undefined }) {
  return (
    <div role="status" aria-label={copy.common.loadingLabel} style={{ height }} className="overflow-hidden p-card">
      <SkeletonLines />
    </div>
  );
}
