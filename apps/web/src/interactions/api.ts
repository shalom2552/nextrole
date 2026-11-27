import { copy, type EntityRecord, type EntityType, type EntityValues, interactionLogged, interactionType, type WaitingList } from "@nextrole/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { putRow } from "../api/cache";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { type Created, cacheRecord, useKeepFollowUps } from "../entities/api";
import { useRefetchAt } from "../entities/use-refetch-when-due";
import { useUndoableMutation } from "../undo/undo";

const timelineKey = (of: EntityType, id: string) => [...entitiesKey, of.slug, id, "interactions"];

const at = (record: EntityRecord) => String(record.values.occurredAt ?? "");

export const newestFirst = (a: EntityRecord, b: EntityRecord) => at(b).localeCompare(at(a)) || (a.id < b.id ? -1 : 1);

export function useTimeline(of: EntityType, id: string) {
  return useQuery({
    queryKey: timelineKey(of, id),
    queryFn: () => apiRequest<EntityRecord[]>(`/api/entities/${of.slug}/${id}/interactions`),
  });
}

export const recentInteractionsPath = "/api/interactions/recent";

export function useRecentInteractions() {
  return useQuery({ queryKey: [...entitiesKey, interactionType.slug, "recent"], queryFn: () => apiRequest<EntityRecord[]>(recentInteractionsPath) });
}

export const waitingPath = "/api/waiting";

const waitingKey = [...entitiesKey, "waiting"];

export function useWaitingList() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: waitingKey, queryFn: () => apiRequest<WaitingList>(waitingPath) });
  const next = query.data?.next;
  useRefetchAt(typeof next === "string" ? Date.parse(next) : null, () => queryClient.invalidateQueries({ queryKey: waitingKey }, { cancelRefetch: false }));
  return query;
}

export function useLogInteraction(of: EntityType, id: string) {
  return useUndoableMutation({
    mutationFn: (values: EntityValues) => apiRequest<Created>(`/api/entities/${interactionType.slug}`, { method: "POST", body: values }),
    undoable: true,
    toastLabel: (_, record) => interactionLogged(record),
    errorToast: copy.records.interactions.logError,
    cache: (queryClient, record) => {
      cacheRecord(queryClient, interactionType, record);
      putRow(queryClient, timelineKey(of, id), record, newestFirst);
    },
    refetch: [entitiesKey],
    offer: useKeepFollowUps(),
  });
}
