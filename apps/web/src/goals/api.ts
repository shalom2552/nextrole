import { copy, type HandGoal, type HandGoalDraft, type HandGoalPatch, handGoalPath, handGoalsPath, type Written } from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { dropRow, putRow } from "../api/cache";
import { useUndoableMutation } from "../undo/undo";

export const goalsKey = ["goals"];

const handGoalsKey = [...goalsKey, "hand"];

export function useHandGoals() {
  return useQuery({ queryKey: handGoalsKey, queryFn: () => apiRequest<HandGoal[]>(handGoalsPath) });
}

export function useCreateGoal() {
  return useUndoableMutation({
    mutationFn: (draft: HandGoalDraft) => apiRequest<Written<HandGoal>>(handGoalsPath, { method: "POST", body: draft }),
    said: { kind: "added", thing: copy.terms.goal },
    cache: (queryClient, goal) => putRow(queryClient, handGoalsKey, goal),
    refetch: [goalsKey],
  });
}

export function useUpdateGoal() {
  return useUndoableMutation({
    mutationFn: ({ id, patch }: { id: string; patch: HandGoalPatch }) => apiRequest<Written<HandGoal>>(handGoalPath(id), { method: "PATCH", body: patch }),
    said: { kind: "edited" },
    cache: (queryClient, goal) => putRow(queryClient, handGoalsKey, goal),
    refetch: [goalsKey],
  });
}

export function useDeleteGoal() {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<HandGoal>>(handGoalPath(id), { method: "DELETE" }),
    said: { kind: "deleted", thing: copy.terms.goal },
    cache: (queryClient, goal) => dropRow(queryClient, handGoalsKey, goal.id),
    refetch: [goalsKey],
  });
}
