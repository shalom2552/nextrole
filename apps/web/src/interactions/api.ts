import {
  copy,
  type EntityRecord,
  type EntityType,
  type EntityValues,
  type FollowUp,
  type FollowUpWritten,
  followUpField,
  followUpsPath,
  interactionLogged,
  interactionType,
  type NoticeState,
  type RecentInteractions,
  type WaitingRow,
  type WaitingRows,
  type Written,
} from "@nextrole/shared";
import { type QueryClient, useQuery } from "@tanstack/react-query";
import { putRow } from "../api/cache";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { type Created, cacheRecord, typeOfSlug, useKeepFollowUps } from "../entities/api";
import { losesTimeOrNote } from "../entities/fields/kinds";
import { useQueryRefetchedAtNext } from "../entities/use-refetch-when-due";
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

const recentKey = [...entitiesKey, interactionType.slug, "recent"];

export function useRecentInteractions() {
  return useQueryRefetchedAtNext<RecentInteractions>(recentKey, recentInteractionsPath);
}

export const waitingPath = "/api/waiting";

const waitingKey = [...entitiesKey, "waiting"];

export function useWaitingRows() {
  return useQueryRefetchedAtNext<WaitingRows>(waitingKey, waitingPath);
}

const sameRecord = (a: WaitingRow["record"], b: WaitingRow["record"]) => a.type === b.type && a.id === b.id;

export function dropWaitingRow(queryClient: QueryClient, state: NoticeState, row: WaitingRow) {
  queryClient.setQueryData<WaitingRows>(waitingKey, (data) => {
    const cut = data?.states[state];
    if (!data || !cut) return data;
    const rows = cut.rows.filter((one) => !sameRecord(one.record, row.record));
    if (rows.length === cut.rows.length) return data;
    return { ...data, states: { ...data.states, [state]: { rows, total: cut.total - 1 } } };
  });
}

export interface WaitingFollowUp {
  row: WaitingRow;
  followUp: FollowUp | null;
}

const leavesState = (state: NoticeState, followUp: FollowUp | null) => state !== "followUpDue" || followUp === null || Date.parse(followUp.at) > Date.now();

const losesOnRow = ({ row, followUp }: WaitingFollowUp) => losesTimeOrNote("followUp" in row ? row.followUp : null, followUp);

export function useWaitingFollowUp(state: NoticeState) {
  return useUndoableMutation({
    mutationFn: ({ row, followUp }: WaitingFollowUp) =>
      apiRequest<Written<FollowUpWritten[]>>(followUpsPath, { method: "PATCH", body: { records: row.records, [followUpField.key]: followUp } }),
    undoable: losesOnRow,
    toastLabel: (set) => (losesOnRow(set) ? undefined : null),
    cache: (queryClient, written, { row, followUp }) => {
      for (const { type, record } of written) cacheRecord(queryClient, typeOfSlug(type), record, { [followUpField.key]: followUp });
      if (leavesState(state, followUp)) dropWaitingRow(queryClient, state, row);
    },
    refetch: [entitiesKey],
  });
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
