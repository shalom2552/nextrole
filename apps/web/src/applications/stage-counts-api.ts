import { applicationType, type StageCounts } from "@nextrole/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { useRefetchAt } from "../entities/use-refetch-when-due";

export const stageCountsPath = `/api/entities/${applicationType.slug}/stage-counts`;

const stageCountsKey = [...entitiesKey, applicationType.slug, "stage-counts"];

export function useStageCounts() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: stageCountsKey, queryFn: () => apiRequest<StageCounts>(stageCountsPath) });
  const next = query.data?.next;
  useRefetchAt(typeof next === "string" ? Date.parse(next) : null, () => queryClient.invalidateQueries({ queryKey: stageCountsKey }, { cancelRefetch: false }));
  return query;
}
