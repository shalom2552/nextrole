import type { Settings, SettingsPatch, Written } from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { useUndoableMutation } from "../undo/undo";

const settingsKey = ["settings"];

export function useSettings() {
  return useQuery({ queryKey: settingsKey, queryFn: () => apiRequest<Settings>("/api/settings") });
}

export function useUpdateSettings() {
  return useUndoableMutation({
    mutationFn: (patch: SettingsPatch) =>
      apiRequest<Written<Settings>>("/api/settings", { method: "PATCH", body: patch }),
    toastLabel: () => null,
    cache: (queryClient, settings) => queryClient.setQueryData(settingsKey, settings),
    refetch: (patch) => (patch.quietDays === undefined ? [settingsKey] : [settingsKey, entitiesKey]),
  });
}
