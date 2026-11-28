import { reminderSettingKeys, type Settings, type SettingsPatch, type Written } from "@nextrole/shared";
import { useMutationState, useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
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
  const saving = useMutationState({ filters: { mutationKey: settingsKey, status: "pending" }, select: (mutation) => mutation.state.variables as SettingsPatch });
  const select = useCallback((settings: Settings): Settings => (saving.length === 0 ? settings : Object.assign({}, settings, ...saving)), [saving]);
  return useQuery({ queryKey: settingsKey, queryFn: () => apiRequest<Settings>("/api/settings"), select });
}

export function useUpdateSettings() {
  return useUndoableMutation({
    mutationKey: settingsKey,
    mutationFn: (patch: SettingsPatch) =>
      apiRequest<Written<Settings>>("/api/settings", { method: "PATCH", body: patch }),
    toastLabel: () => null,
    cache: (queryClient, settings) => queryClient.setQueryData(settingsKey, settings),
    refetch: refetchAfter,
  });
}
