import { applicationType, copy, count as countOf, stagesList } from "@nextrole/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { loadFailure } from "../api/query-client";
import { useStageCounts } from "../applications/stage-counts-api";
import { LoadError } from "../components/LoadError";
import { PageSection } from "../components/Page";
import { listDescription } from "./api";
import { entityIcon } from "../entities/look";
import { OptionListEditor } from "./OptionListEditor";
import type { OptionReadout } from "./OptionListRows";

const { labels } = applicationType;

export function StagesSection() {
  const stageCounts = useStageCounts();
  const failure = loadFailure(stageCounts);
  const counts = stageCounts.data?.counts;

  const readout: OptionReadout = {
    header: labels.title.many,
    icon: entityIcon(applicationType),
    cell: (id) => {
      if (failure) return null;
      if (!counts) return <Skeleton aria-busy="true" className="h-loading-line w-loading-line" />;
      const count = counts[id]?.applications ?? 0;
      return (
        <>
          <span aria-hidden>{count}</span>
          <span data-slot="option-count" className="sr-only">
            {countOf(count, labels.sentence)}
          </span>
        </>
      );
    },
  };

  return (
    <PageSection id="stages" title={copy.optionLists.stages.title} description={listDescription(stagesList)}>
      <OptionListEditor definition={stagesList} readout={readout}>
        {failure && (
          <LoadError inline title={copy.common.loadError(labels.title.many)} error={failure} onRetry={() => void stageCounts.refetch()} className="px-card pb-option-add-y" />
        )}
      </OptionListEditor>
    </PageSection>
  );
}
