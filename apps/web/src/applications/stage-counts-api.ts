import { applicationType, type StageCounts } from "@nextrole/shared";
import { entitiesKey } from "../api/keys";
import { useQueryRefetchedAtNext } from "../entities/use-refetch-when-due";

export const stageCountsPath = `/api/entities/${applicationType.slug}/stage-counts`;

const stageCountsKey = [...entitiesKey, applicationType.slug, "stage-counts"];

export function useStageCounts() {
  return useQueryRefetchedAtNext<StageCounts>(stageCountsKey, stageCountsPath);
}
