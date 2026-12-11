import { notificationSettingKeys, type Settings, type SettingsPatch, settingDefaults, type WeekStart, type Written } from "@nextrole/shared";
import { apiRequest } from "../api/client";
import { entitiesKey, notificationsKey } from "../api/keys";
import { usePatchedQuery } from "../api/patched-query";
import { useUndoableMutation } from "../undo/undo";

const settingsKey = ["settings"];

function refetchAfter(patch: SettingsPatch) {
  if (patch.quietDays !== undefined) return [settingsKey, entitiesKey];
  if (notificationSettingKeys.some((key) => patch[key] !== undefined)) return [settingsKey, notificationsKey];
  return [settingsKey];
}

export function useSettings() {
  return usePatchedQuery<Settings>(settingsKey, "/api/settings");
}

export const useWeekStart = (): WeekStart => useSettings().data?.weekStart ?? settingDefaults.weekStart;

export function useUpdateSettings() {
  return useUndoableMutation({
    mutationKey: settingsKey,
    mutationFn: (patch: SettingsPatch) => apiRequest<Written<Settings>>("/api/settings", { method: "PATCH", body: patch }),
    said: { kind: "edited" },
    cache: (queryClient, settings) => queryClient.setQueryData(settingsKey, settings),
    refetch: refetchAfter,
  });
}
