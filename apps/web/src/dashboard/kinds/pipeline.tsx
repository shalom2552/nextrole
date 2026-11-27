import { applicationStageField, applicationType, copy, type EntityRecord, type ListFilter, type Option, stagesList, type WaitingState, waitingField } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { KanbanSquareIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { bothLoaded } from "../../api/query-client";
import { Loaded } from "../../components/LoadError";
import { useEntityList } from "../../entities/api";
import { listPath } from "../../entities/paths";
import { useRefetchWhenDue } from "../../entities/use-refetch-when-due";
import { useOptionList } from "../../option-lists/api";
import { useOptionHex } from "../../option-lists/colors";
import { ColorDot } from "../../option-lists/OptionBadge";
import { defineWidgetKind } from "../kind";
import { WidgetEmpty } from "../WidgetEmpty";

const words = copy.dashboard.kinds.pipeline;

const needsYou: ReadonlySet<unknown> = new Set<WaitingState>(["waitingOnMe", "followUpDue"]);

const loadingTiles = ["first", "second", "third", "fourth"];

const stageFilter = (stage: Option): ListFilter[] => [{ field: applicationStageField.key, type: "options", ids: [stage.id] }];

function Tiles({ children }: { children: ReactNode }) {
  return <ul className="grid grid-cols-[repeat(auto-fit,minmax(var(--spacing-stage-tile),1fr))] gap-hairline">{children}</ul>;
}

function countsByStage(applications: readonly EntityRecord[]) {
  const counts = new Map<unknown, { held: number; needing: number }>();
  for (const { values } of applications) {
    const stage = values[applicationStageField.key];
    const { held, needing } = counts.get(stage) ?? { held: 0, needing: 0 };
    counts.set(stage, { held: held + 1, needing: needing + (needsYou.has(values[waitingField.key]) ? 1 : 0) });
  }
  return counts;
}

function StageTiles({ stages, applications }: { stages: readonly Option[]; applications: readonly EntityRecord[] }) {
  const hexOf = useOptionHex(stagesList);
  if (applications.length === 0) return <WidgetEmpty title={words.empty.title} description={words.empty.description} />;
  const counts = countsByStage(applications);
  return (
    <Tiles>
      {stages.map((stage) => {
        const { held, needing } = counts.get(stage.id) ?? { held: 0, needing: 0 };
        return (
          <li key={stage.id} data-slot="card-row" className="flex min-w-0 shadow-tile-rule transition-colors hover:bg-row-hover">
            <Link
              to={listPath(applicationType)}
              search={{ filters: stageFilter(stage) }}
              aria-label={words.tile(stage.name, held, needing)}
              className="flex min-w-0 flex-1 flex-col items-start gap-label p-card"
            >
              <span className="flex min-w-0 max-w-full items-center gap-option-dot-gap text-field-label text-muted-foreground">
                <ColorDot hex={hexOf(stage.color)} className="size-option-dot" />
                <span className="truncate" title={stage.name}>
                  {stage.name}
                </span>
              </span>
              <span className="text-tile-count">{held}</span>
              {needing > 0 && <span className="text-caption text-muted-foreground">{words.needYou(needing)}</span>}
            </Link>
          </li>
        );
      })}
    </Tiles>
  );
}

function TilesLoading() {
  return (
    <div role="status" aria-label={copy.common.loadingLabel}>
      <Tiles>
        {loadingTiles.map((tile) => (
          <li key={tile} className="flex flex-col gap-label p-card shadow-tile-rule">
            <div className="flex h-lh items-center text-field-label">
              <Skeleton className="h-inbox-skeleton-detail w-loading-short max-w-full" />
            </div>
            <div className="flex h-lh items-center text-tile-count">
              <Skeleton className="h-inbox-skeleton-title w-dot" />
            </div>
          </li>
        ))}
      </Tiles>
    </div>
  );
}

function PipelineBody() {
  const applications = useEntityList(applicationType);
  const stages = useOptionList(stagesList);
  useRefetchWhenDue(applications.data, applications.refetch);
  return (
    <Loaded query={bothLoaded(applications, stages)} title={words.loadError} inline className="p-card" loading={<TilesLoading />}>
      {(records) => <StageTiles stages={stages.data ?? []} applications={records} />}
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
