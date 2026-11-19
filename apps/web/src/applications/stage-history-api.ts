import {
  applicationStageField,
  applicationType,
  copy,
  type StageHistoryDraft,
  type StageHistoryEntry,
  type StageHistoryPatch,
  type StageHistoryWritten,
  type Written,
} from "@nextrole/shared";
import { type QueryClient, useQuery } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { cacheRecord, entityWrites } from "../entities/api";
import { useUndoableMutation } from "../undo/undo";

const historyUrl = (applicationId: string) => `/api/entities/${applicationType.slug}/${applicationId}/stage-history`;

// Under the Application's own key, so a Stage change on the record, an undo or a delete refetches it with no wiring.
const historyKey = (applicationId: string) => [...entitiesKey, applicationType.slug, applicationId, "stage-history"];

export function useStageHistory(applicationId: string) {
  return useQuery({
    queryKey: historyKey(applicationId),
    queryFn: () => apiRequest<StageHistoryEntry[]>(historyUrl(applicationId)),
  });
}

// Any history write may move the Application's Stage, so its answer carries both. Only the Stage is taken from the
// record: an edit of its other fields may have answered first, and the whole record would put their older values back.
function cacheWritten(queryClient: QueryClient, applicationId: string, written: StageHistoryWritten) {
  queryClient.setQueryData(historyKey(applicationId), written.entries);
  cacheRecord(queryClient, applicationType, written.record, { [applicationStageField.key]: written.record.values[applicationStageField.key] });
}

export function useAddStageHistoryEntry(applicationId: string) {
  return useUndoableMutation({
    mutationFn: (draft: StageHistoryDraft) =>
      apiRequest<Written<StageHistoryWritten>>(historyUrl(applicationId), { method: "POST", body: draft }),
    cache: (queryClient, written) => cacheWritten(queryClient, applicationId, written),
    refetch: entityWrites,
  });
}

// An edit saved in place shows itself, unless it moved the Application's Stage, which the sheet hides.
export function useEditStageHistoryEntry(applicationId: string) {
  return useUndoableMutation({
    mutationFn: ({ id, patch }: { id: string; patch: StageHistoryPatch; stageBefore: string | undefined }) =>
      apiRequest<Written<StageHistoryWritten>>(`${historyUrl(applicationId)}/${id}`, { method: "PATCH", body: patch }),
    toastLabel: ({ stageBefore }, written) => (written.record.values[applicationStageField.key] === stageBefore ? null : undefined),
    cache: (queryClient, written) => cacheWritten(queryClient, applicationId, written),
    refetch: entityWrites,
  });
}

export function useDeleteStageHistoryEntry(applicationId: string) {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<StageHistoryWritten>>(`${historyUrl(applicationId)}/${id}`, { method: "DELETE" }),
    undoable: true,
    errorToast: copy.records.stageHistory.deleteError,
    cache: (queryClient, written) => cacheWritten(queryClient, applicationId, written),
    refetch: entityWrites,
  });
}
