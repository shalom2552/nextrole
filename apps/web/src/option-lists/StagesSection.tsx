import { applicationType, count as countOf, stageCategories, stagesList } from "@nextrole/shared";
import { useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { loadFailure } from "../api/query-client";
import { LoadError } from "../components/LoadError";
import { PageSection } from "../components/Page";
import { useEntityList } from "../entities/api";
import { entityIcon } from "../entities/look";
import { OptionListEditor } from "./OptionListEditor";
import type { OptionReadout } from "./OptionListRows";

const categories = new Intl.ListFormat("en-US", { type: "disjunction" }).format(stageCategories.values.map((category) => category.label.toLowerCase()));

const { labels } = applicationType;

export function StagesSection() {
  const applications = useEntityList(applicationType);
  const failure = loadFailure(applications);
  const counts = useMemo(() => {
    if (!applications.data) return undefined;
    const byStage = new Map<string, number>();
    for (const record of applications.data) {
      const stage = record.values.stage;
      if (typeof stage === "string") byStage.set(stage, (byStage.get(stage) ?? 0) + 1);
    }
    return byStage;
  }, [applications.data]);

  // A failed count shows its failure in the card under the rows, never a 0 in each.
  const readout: OptionReadout = {
    header: labels.title.many,
    icon: entityIcon(applicationType),
    cell: (id) => {
      if (failure) return null;
      if (!counts) return <Skeleton aria-busy="true" className="h-loading-line w-loading-line" />;
      const count = counts.get(id) ?? 0;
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
    <PageSection id="stages" title="Stages" description={`An Application's steps, in order. The category is what the pipeline counts a Stage as: ${categories}.`}>
      <OptionListEditor definition={stagesList} readout={readout} addLabel="Add Stage">
        {failure && (
          <LoadError inline title={`Couldn't load ${labels.sentence.many}`} error={failure} onRetry={() => void applications.refetch()} className="px-card pb-option-add-y" />
        )}
      </OptionListEditor>
    </PageSection>
  );
}
