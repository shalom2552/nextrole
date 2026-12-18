import { doneNoun, type EntityType, type Reminder, reopenValues } from "@nextrole/shared";
import { useCallback } from "react";
import { useToday } from "../hooks/use-today";
import { useWeekStart } from "../settings/api";
import { useUpdateEntity } from "./api";
import { doneWrite } from "./done-roll";

export interface Markable {
  id: string;
  title: string;
  reminder: Reminder | null;
}

export function useMarkDone(type: EntityType): (due: Pick<Markable, "id" | "reminder">) => Promise<unknown> {
  const { mutateAsync } = useUpdateEntity(type);
  const today = useToday();
  const weekStart = useWeekStart();
  return useCallback(
    ({ id, reminder }) => {
      const { values, said } = doneWrite(type, reminder, today, weekStart);
      return mutateAsync({ id, values, said });
    },
    [mutateAsync, today, type, weekStart],
  );
}

export function useMarkOpen(type: EntityType): (due: Pick<Markable, "id" | "reminder">) => Promise<unknown> {
  const { mutateAsync } = useUpdateEntity(type);
  return useCallback(({ id, reminder }) => mutateAsync({ id, values: reopenValues(type, reminder), said: { kind: "reopened", thing: doneNoun(type) } }), [mutateAsync, type]);
}
