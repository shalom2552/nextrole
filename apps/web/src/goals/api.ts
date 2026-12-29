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
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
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

const heldPrefix = "held:";

export const isHeldGoal = (goal: HandGoal) => goal.id.startsWith(heldPrefix);

export interface GoalAdd extends HandGoalDraft {
  held: string;
}

export function useCreateGoal() {
  const queryClient = useQueryClient();
  const mutation = useUndoableMutation({
    mutationFn: ({ name }: GoalAdd) => apiRequest<Written<HandGoal>>(handGoalsPath, { method: "POST", body: { name } }),
    said: { kind: "added", thing: copy.terms.goal },
    cache: (client, goal, { held }) =>
      client.setQueriesData<HandGoal[]>({ queryKey: handGoalsKey }, (rows) =>
        rows?.some((row) => row.id === goal.id) ? rows.filter((row) => row.id !== held) : rows?.map((row) => (row.id === held ? goal : row)),
      ),
    refetch: goalWrites,
  });
  const { mutateAsync } = mutation;
  const add = useCallback(
    (name: string, key: number) => {
      const held = `${heldPrefix}${key}`;
      putRow<HandGoal>(queryClient, handGoalsKey, { id: held, name, number: 1, on: true });
      return mutateAsync({ name, held }).catch((failure: unknown) => {
        dropRow(queryClient, handGoalsKey, held);
        throw failure;
      });
    },
    [queryClient, mutateAsync],
  );
  return { ...mutation, add };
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
