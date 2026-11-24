import { reminderSettingKeys, type Settings, type SettingsPatch, type Written } from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { entitiesKey, notificationsKey } from "../api/keys";
import { useUndoableMutation } from "../undo/undo";

const settingsKey = ["settings"];

function refetchAfter(patch: SettingsPatch) {
  if (patch.quietDays !== undefined) return [settingsKey, entitiesKey];
  if (reminderSettingKeys.some((key) => patch[key] !== undefined)) return [settingsKey, notificationsKey];
  return [settingsKey];
}

export function useSettings() {
  return useQuery({ queryKey: settingsKey, queryFn: () => apiRequest<Settings>("/api/settings") });
}

export function useUpdateSettings() {
  return useUndoableMutation({
    mutationFn: (patch: SettingsPatch) =>
      apiRequest<Written<Settings>>("/api/settings", { method: "PATCH", body: patch }),
    toastLabel: () => null,
    cache: (queryClient, settings) => queryClient.setQueryData(settingsKey, settings),
    refetch: refetchAfter,
  });
}
