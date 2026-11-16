import type { Settings, SettingsPatch, Written } from "@jobtracker/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { useUndoableMutation } from "../undo/undo";

const settingsKey = ["settings"];

export function useSettings() {
  return useQuery({ queryKey: settingsKey, queryFn: () => apiRequest<Settings>("/api/settings") });
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useUndoableMutation({
    mutationFn: (patch: SettingsPatch) =>
      apiRequest<Written<Settings>>("/api/settings", { method: "PATCH", body: patch }),
    toastLabel: () => null,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: settingsKey }),
  });
}
