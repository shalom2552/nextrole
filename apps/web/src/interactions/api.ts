import { copy, type EntityRecord, type EntityType, type EntityValues, interactionType } from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { putRow } from "../api/cache";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { type Created, cacheRecord, useKeepFollowUps } from "../entities/api";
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

export function useLogInteraction(of: EntityType, id: string) {
  return useUndoableMutation({
    mutationFn: (values: EntityValues) => apiRequest<Created>(`/api/entities/${interactionType.slug}`, { method: "POST", body: values }),
    undoable: true,
    toastLabel: (_, record) => copy.records.interactions.logged(String(record.values.title ?? "")),
    errorToast: copy.records.interactions.logError,
    cache: (queryClient, record) => {
      cacheRecord(queryClient, interactionType, record);
      putRow(queryClient, timelineKey(of, id), record, newestFirst);
    },
    refetch: [entitiesKey],
    offer: useKeepFollowUps(),
  });
}
