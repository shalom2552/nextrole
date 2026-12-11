import { changeLabel, copy, doneValues, type EntityType, type Reminder } from "@nextrole/shared";
import { useCallback } from "react";
import { browserTimeZone } from "../api/client";
import { useToday } from "../hooks/use-today";
import { useUpdateEntity } from "./api";
import { dayTimeText } from "./fields/cells";

export interface Markable {
  id: string;
  title: string;
  reminder: Reminder | null;
}

export function useMarkDone(type: EntityType): (due: Markable) => Promise<unknown> {
  const { mutateAsync } = useUpdateEntity(type);
  const today = useToday();
  return useCallback(
    ({ id, title, reminder }: Markable) => {
      const { values, next } = doneValues(type, reminder, today, browserTimeZone());
      const label = type.editLabel?.(values, title, {}) ?? changeLabel.edited(type.labels, title);
      return mutateAsync({ id, values, said: { label, ...(next && { note: copy.fields.reminder.next(dayTimeText(next, today) ?? "") }) } });
    },
    [mutateAsync, today, type],
  );
}
