import {
  copy,
  type GoalWeek,
  goalTicksPath,
  goalUntickQuery,
  goalWeekQuery,
  type HandGoal,
  type HandGoalDraft,
  type HandGoalPatch,
  handGoalPath,
  handGoalsPath,
  type WeekAsked,
  type Written,
} from "@nextrole/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { dropRow, putRow } from "../api/cache";
import { entitiesKey } from "../api/keys";
import { useUndoableMutation } from "../undo/undo";

export const goalsKey = ["goals"];

const handGoalsKey = [...goalsKey, "hand"];

const goalWeekRoot = [...entitiesKey, "goal-week"];

const goalWrites = [goalsKey, goalWeekRoot];

export function useHandGoals() {
  return useQuery({ queryKey: handGoalsKey, queryFn: () => apiRequest<HandGoal[]>(handGoalsPath) });
}

export function useCreateGoal() {
  return useUndoableMutation({
    mutationFn: (draft: HandGoalDraft) => apiRequest<Written<HandGoal>>(handGoalsPath, { method: "POST", body: draft }),
    said: { kind: "added", thing: copy.terms.goal },
    cache: (queryClient, goal) => putRow(queryClient, handGoalsKey, goal),
    refetch: goalWrites,
  });
}

export function useUpdateGoal() {
  return useUndoableMutation({
    mutationFn: ({ id, patch }: { id: string; patch: HandGoalPatch }) => apiRequest<Written<HandGoal>>(handGoalPath(id), { method: "PATCH", body: patch }),
    said: { kind: "edited" },
    cache: (queryClient, goal) => putRow(queryClient, handGoalsKey, goal),
    refetch: goalWrites,
  });
}

export function useDeleteGoal() {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<HandGoal>>(handGoalPath(id), { method: "DELETE" }),
    said: { kind: "deleted", thing: copy.terms.goal },
    cache: (queryClient, goal) => dropRow(queryClient, handGoalsKey, goal.id),
    refetch: goalWrites,
  });
}

export function useGoalWeek(asked: WeekAsked) {
  return useQuery({ queryKey: [...goalWeekRoot, asked], queryFn: () => apiRequest<GoalWeek>(goalWeekQuery(asked)), placeholderData: keepPreviousData });
}

export interface GoalPress {
  id: string;
  more: boolean;
  asked: WeekAsked;
  press: number;
}

export function useGoalPress() {
  return useUndoableMutation({
    mutationFn: ({ id, more, asked }: GoalPress) => apiRequest<Written<HandGoal>>(more ? goalTicksPath(id) : goalUntickQuery(id, asked), { method: more ? "POST" : "DELETE" }),
    said: { kind: "saved" },
    cache: () => {},
    refetch: [goalWeekRoot],
    waitsForRefetch: true,
    errorToast: copy.goals.countError,
  });
}
