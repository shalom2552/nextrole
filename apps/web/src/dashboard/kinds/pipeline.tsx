import { applicationStageField, applicationType, copy, type ListFilter, type Option, type StageCounts, stagesList } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { KanbanSquareIcon } from "lucide-react";
import { type CSSProperties, type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { bothLoaded } from "../../api/query-client";
import { useStageCounts } from "../../applications/stage-counts-api";
import { Loaded } from "../../components/LoadError";
import { listPath } from "../../entities/paths";
import { tokenWidth } from "../../hooks/use-main-reaches";
import { useOptionList } from "../../option-lists/api";
import { useOptionHex } from "../../option-lists/colors";
import { ColorDot } from "../../option-lists/OptionBadge";
import { defineWidgetKind } from "../kind";
import { tileGrid, tilesAcross } from "../tile-rows";
import { WidgetEmpty } from "../WidgetEmpty";

const words = copy.dashboard.kinds.pipeline;

const loadingTiles = ["first", "second", "third", "fourth"];

const stageFilter = (stage: Option): ListFilter[] => [{ field: applicationStageField.key, type: "options", ids: [stage.id] }];

function useTilesAcross(): [RefObject<HTMLUListElement | null>, number] {
  const list = useRef<HTMLUListElement>(null);
  const [across, setAcross] = useState(1);
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const update = () => setAcross(tilesAcross(element.clientWidth, tokenWidth("--spacing-stage-tile"), Number.parseFloat(getComputedStyle(element).columnGap) || 0));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [list, across];
}

function Tiles<Item>({ items, children }: { items: readonly Item[]; children: (item: Item, span: CSSProperties) => ReactNode }) {
  const [list, across] = useTilesAcross();
  const { columns, spans } = tileGrid(items.length, across);
  return (
    <ul ref={list} style={{ "--tile-columns": `repeat(${columns},minmax(0,1fr))` } as CSSProperties} className="grid auto-rows-fr grid-cols-(--tile-columns) gap-hairline">
      {items.map((item, index) => children(item, { "--tile-span": spans[index] } as CSSProperties))}
    </ul>
  );
}

function StageTiles({ stages, counts }: { stages: readonly Option[]; counts: StageCounts["counts"] }) {
  const hexOf = useOptionHex(stagesList);
  if (Object.keys(counts).length === 0) return <WidgetEmpty title={words.empty.title} description={words.empty.description} adds={applicationType} />;
  return (
    <Tiles items={stages}>
      {(stage, span) => {
        const { applications, needing } = counts[stage.id] ?? { applications: 0, needing: 0 };
        return (
          <li key={stage.id} data-slot="card-row" style={span} className="col-span-(--tile-span) flex min-w-0 shadow-tile-rule transition-colors hover:bg-row-hover">
            <Link
              to={listPath(applicationType)}
              search={{ filters: stageFilter(stage) }}
              aria-label={words.tile(stage.name, applications, needing)}
              className="flex min-w-0 flex-1 flex-col items-start gap-label p-card"
            >
              <span className="flex min-w-0 max-w-full items-start gap-option-dot-gap text-field-label text-muted-foreground">
                <span className="flex h-lh shrink-0 items-center">
                  <ColorDot hex={hexOf(stage.color)} className="size-option-dot" />
                </span>
                <span data-slot="stage-tile-title" className="line-clamp-2 wrap-break-word" title={stage.name}>
                  {stage.name}
                </span>
              </span>
              <span className="text-tile-count">{applications}</span>
              <span className="min-h-lh text-caption text-muted-foreground">{needing > 0 && words.needYou(needing)}</span>
            </Link>
          </li>
        );
      }}
    </Tiles>
  );
}

function TilesLoading() {
  return (
    <div role="status" aria-label={copy.common.loadingLabel}>
      <Tiles items={loadingTiles}>
        {(tile, span) => (
          <li key={tile} style={span} className="col-span-(--tile-span) flex flex-col gap-label p-card shadow-tile-rule">
            <div className="flex h-lh items-center text-field-label">
              <Skeleton className="h-inbox-skeleton-detail w-loading-short max-w-full" />
            </div>
            <div className="flex h-lh items-center text-tile-count">
              <Skeleton className="h-inbox-skeleton-title w-dot" />
            </div>
            <div className="h-lh text-caption" />
          </li>
        )}
      </Tiles>
    </div>
  );
}

function PipelineBody() {
  const counts = useStageCounts();
  const stages = useOptionList(stagesList);
  return (
    <Loaded query={bothLoaded(counts, stages)} title={words.loadError} inline className="p-card" loading={<TilesLoading />}>
      {(data) => <StageTiles stages={stages.data ?? []} counts={data.counts} />}
    </Loaded>
  );
}

export default defineWidgetKind({
  slug: "pipeline",
  icon: KanbanSquareIcon,
  words,
  span: 3,
  several: false,
  options: {},
  Body: PipelineBody,
});
