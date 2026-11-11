import type { Settings, SettingsPatchOf, settingDefinitions } from "@jobtracker/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../api/client";

const settingsKey = ["settings"];

export function useSettings() {
  return useQuery({ queryKey: settingsKey, queryFn: () => apiRequest<Settings>("/api/settings") });
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: SettingsPatchOf<typeof settingDefinitions>) =>
      apiRequest<Settings>("/api/settings", { method: "PATCH", body: patch }),
    onSuccess: (settings) => queryClient.setQueryData(settingsKey, settings),
  });
}
