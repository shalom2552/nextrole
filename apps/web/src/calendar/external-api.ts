import {
  copy,
  type DatedRange,
  type ExternalBusyAnswer,
  type ExternalCalendar,
  type ExternalCalendarEvent,
  type ExternalCalendarInput,
  type ExternalCalendarUpdate,
  externalBusyQuery,
  externalCalendarPath,
  externalCalendarSyncPath,
  externalCalendarsPath,
} from "@nextrole/shared";
import { queryOptions, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { apiRequest } from "../api/client";
import { externalBusyRoot, externalCalendarsKey } from "../api/keys";
import { showErrorToast, showToast } from "../undo/undo";
import { hiddenCalendarsStorageKey, useHiddenGroups } from "./shown-groups";

const externalFresh = 60_000;
const noCalendars: readonly ExternalCalendar[] = [];
const noEvents: readonly ExternalCalendarEvent[] = [];

export const externalBusyKey = (range: DatedRange) => [...externalBusyRoot, range.from, range.to, range.timeZone, range.weekStart];

function busyOptions(range: DatedRange, enabled: boolean) {
  return queryOptions({
    queryKey: externalBusyKey(range),
    queryFn: () => apiRequest<ExternalBusyAnswer>(externalBusyQuery(range)),
    enabled,
    staleTime: externalFresh,
    retry: false,
  });
}

export function useExternalCalendars() {
  return useQuery({
    queryKey: externalCalendarsKey,
    queryFn: async () => (await apiRequest<{ items: ExternalCalendar[] }>(externalCalendarsPath)).items,
    staleTime: externalFresh,
  });
}

export function useExternalBusy(range: DatedRange, enabled: boolean): readonly ExternalCalendarEvent[] {
  const query = useQuery(busyOptions(range, enabled));
  return enabled ? (query.data?.items ?? noEvents) : noEvents;
}

export function useVisibleExternalBusy(range: DatedRange, active = true) {
  const calendars = useExternalCalendars().data ?? noCalendars;
  const { hidden, toggle, showAll } = useHiddenGroups(hiddenCalendarsStorageKey);
  const enabled = active && calendars.length > 0;
  const raw = useExternalBusy(range, enabled);
  const filter = useCallback((all: readonly ExternalCalendarEvent[]) => (all.length === 0 ? noEvents : all.filter((event) => !hidden.has(event.calendarId))), [hidden]);
  const events = useMemo(() => filter(raw), [filter, raw]);
  return { calendars, enabled, events, filter, hidden, toggle, showAll };
}

export function useBesideExternalBusy(ranges: readonly DatedRange[], drawn: boolean, enabled: boolean): readonly ExternalCalendarEvent[] {
  const answers = useQueries({
    queries: ranges.map((range) => ({
      ...busyOptions(range, drawn && enabled),
      enabled: (query: { state: { data: unknown } }) => drawn && enabled && query.state.data === undefined,
    })),
  });
  if (!drawn || !enabled) return noEvents;
  const seen = new Map<string, ExternalCalendarEvent>();
  for (const answer of answers) {
    for (const item of answer.data?.items ?? noEvents) {
      if (!seen.has(item.id)) seen.set(item.id, item);
    }
  }
  return seen.size > 0 ? [...seen.values()] : noEvents;
}

const words = copy.app.settings.calendar.connected;

export function useAddExternalCalendar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ExternalCalendarInput) => (await apiRequest<{ data: ExternalCalendar }>(externalCalendarsPath, { method: "POST", body: input })).data,
    onSuccess: (created) => {
      queryClient.setQueryData<ExternalCalendar[]>(externalCalendarsKey, (current) => [...(current ?? noCalendars), created]);
      void queryClient.invalidateQueries({ queryKey: externalBusyRoot });
      showToast(words.addedToast);
    },
  });
}

export function useUpdateExternalCalendar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: ExternalCalendarUpdate }) => (await apiRequest<{ data: ExternalCalendar }>(externalCalendarPath(id), { method: "PATCH", body: patch })).data,
    onSuccess: (updated) => {
      queryClient.setQueryData<ExternalCalendar[]>(externalCalendarsKey, (current) => (current ?? noCalendars).map((item) => (item.id === updated.id ? updated : item)));
      void queryClient.invalidateQueries({ queryKey: externalBusyRoot });
      showToast(words.updatedToast);
    },
  });
}

export function useRemoveExternalCalendar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiRequest<{ ok: true }>(externalCalendarPath(id), { method: "DELETE" });
      return id;
    },
    onSuccess: (removedId) => {
      queryClient.setQueryData<ExternalCalendar[]>(externalCalendarsKey, (current) => (current ?? noCalendars).filter((item) => item.id !== removedId));
      void queryClient.invalidateQueries({ queryKey: externalBusyRoot });
      showToast(words.removedToast);
    },
    onError: (error) => showErrorToast(error, words.removeError),
  });
}

export function useSyncExternalCalendar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await apiRequest<{ data: ExternalCalendar }>(externalCalendarSyncPath(id), { method: "POST", body: {} })).data,
    onSuccess: (synced) => {
      queryClient.setQueryData<ExternalCalendar[]>(externalCalendarsKey, (current) => (current ?? noCalendars).map((item) => (item.id === synced.id ? synced : item)));
      void queryClient.invalidateQueries({ queryKey: externalBusyRoot });
      if (synced.lastError === null) showToast(words.syncedToast);
    },
    onError: (error) => showErrorToast(error, words.syncError),
  });
}

export function useSyncAllExternalCalendars() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids: readonly string[]) => Promise.all(ids.map(async (id) => (await apiRequest<{ data: ExternalCalendar }>(externalCalendarSyncPath(id), { method: "POST", body: {} })).data)),
    onSuccess: (synced) => {
      const byId = new Map(synced.map((item) => [item.id, item]));
      queryClient.setQueryData<ExternalCalendar[]>(externalCalendarsKey, (current) => (current ?? noCalendars).map((item) => byId.get(item.id) ?? item));
      void queryClient.invalidateQueries({ queryKey: externalBusyRoot });
      if (synced.length > 0 && synced.every((item) => item.lastError === null)) showToast(words.syncedToast);
    },
    onError: (error) => showErrorToast(error, words.syncError),
  });
}
