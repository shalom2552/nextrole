import type { Settings, SettingsPatch, Written } from "@jobtracker/shared";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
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
    refetch: [settingsKey],
  });
}
