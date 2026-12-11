import { applicationStageField, applicationType, copy, type StageHistoryDraft, type StageHistoryEntry, type StageHistoryPatch, type StageHistoryWritten, type Written } from "@nextrole/shared";
import { type QueryClient, useQuery } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { sectionRead } from "../api/query-client";
import { entitiesKey } from "../api/keys";
import { cacheRecord, entityWrites } from "../entities/api";
import { useUndoableMutation } from "../undo/undo";

const historyUrl = (applicationId: string) => `/api/entities/${applicationType.slug}/${applicationId}/stage-history`;

const historyKey = (applicationId: string) => [...entitiesKey, applicationType.slug, applicationId, "stage-history"];

export const stageHistoryQuery = (applicationId: string) => ({
  queryKey: historyKey(applicationId),
  queryFn: () => apiRequest<StageHistoryEntry[]>(historyUrl(applicationId)),
  ...sectionRead,
});

export function useStageHistory(applicationId: string) {
  return useQuery(stageHistoryQuery(applicationId));
}

function cacheWritten(queryClient: QueryClient, applicationId: string, written: StageHistoryWritten) {
  queryClient.setQueryData(historyKey(applicationId), written.entries);
  cacheRecord(queryClient, applicationType, written.record, { [applicationStageField.key]: written.record.values[applicationStageField.key] });
}

export function useAddStageHistoryEntry(applicationId: string) {
  return useUndoableMutation({
    mutationFn: (draft: StageHistoryDraft) => apiRequest<Written<StageHistoryWritten>>(historyUrl(applicationId), { method: "POST", body: draft }),
    said: { kind: "added", thing: copy.terms.stageHistoryEntry },
    cache: (queryClient, written) => cacheWritten(queryClient, applicationId, written),
    refetch: entityWrites,
  });
}

export function useEditStageHistoryEntry(applicationId: string) {
  return useUndoableMutation({
    mutationFn: ({ id, patch }: { id: string; patch: StageHistoryPatch; stageBefore: string | undefined }) =>
      apiRequest<Written<StageHistoryWritten>>(`${historyUrl(applicationId)}/${id}`, { method: "PATCH", body: patch }),
    said: ({ stageBefore }, written) => ({ kind: written.record.values[applicationStageField.key] === stageBefore ? "edited" : "changed", thing: copy.terms.stageHistoryEntry }),
    cache: (queryClient, written) => cacheWritten(queryClient, applicationId, written),
    refetch: entityWrites,
  });
}

export function useDeleteStageHistoryEntry(applicationId: string) {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<StageHistoryWritten>>(`${historyUrl(applicationId)}/${id}`, { method: "DELETE" }),
    said: { kind: "deleted", thing: copy.terms.stageHistoryEntry },
    errorToast: copy.records.stageHistory.deleteError,
    cache: (queryClient, written) => cacheWritten(queryClient, applicationId, written),
    refetch: entityWrites,
  });
}
