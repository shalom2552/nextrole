import { type EntityRecord, entityTitle, type NoteChoices, noteType, type RemindersDue, remindersDuePath, type SourceNames } from "@nextrole/shared";
import { keepPreviousData, type UseQueryResult, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { leavingWrite, settleRow, useLeftOut } from "../api/leaving-rows";
import { recordQuery } from "../entities/api";
import { useQueryRefetchedAtNext } from "../entities/use-refetch-when-due";
import { useSettledSearch } from "../hooks/use-debounced";

export const noteChoicesPath = "/api/notes/choices";

export function useNoteChoices(search: string) {
  const { term, isCurrent } = useSettledSearch(search);
  const query = useQuery({
    queryKey: [...entitiesKey, noteType.slug, "choices", term],
    queryFn: () => apiRequest<NoteChoices>(`${noteChoicesPath}?${new URLSearchParams({ search: term })}`),
    placeholderData: keepPreviousData,
  });
  return { ...query, current: isCurrent(query) };
}

const titlesOf = (results: UseQueryResult<EntityRecord>[]): string => JSON.stringify(results.flatMap(({ data }) => (data ? [[data.id, entityTitle(noteType, data)]] : [])));

export function useNoteTitles(ids: readonly string[]): SourceNames {
  const titles = useQueries({ queries: ids.map((id) => recordQuery(noteType, id)), combine: titlesOf });
  return useMemo(() => new Map(JSON.parse(titles) as [string, string][]), [titles]);
}

const remindersDueKey = [...entitiesKey, noteType.slug, "due"];

const leavingKey = (id: string) => `${remindersDuePath}/${id}`;

function withoutLeaving(data: RemindersDue, keys: ReadonlySet<string>): RemindersDue {
  const reminders = data.reminders.filter((one) => !keys.has(leavingKey(one.id)));
  return { ...data, reminders, total: data.total - (data.reminders.length - reminders.length) };
}

export function useRemindersDue() {
  return useQueryRefetchedAtNext<RemindersDue>(remindersDueKey, remindersDuePath, { select: useLeftOut(withoutLeaving) });
}

export function useLeavingReminder(): (id: string, leaves: boolean, write: () => Promise<unknown>) => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(
    async (id, leaves, write) => {
      const key = leavingKey(id);
      await leavingWrite(queryClient, { key, read: remindersDueKey, leaves }, write);
      if (!leaves) return;
      queryClient.setQueryData<RemindersDue>(remindersDueKey, (data) => data && withoutLeaving(data, new Set([key])));
      settleRow(queryClient, key);
    },
    [queryClient],
  );
}
