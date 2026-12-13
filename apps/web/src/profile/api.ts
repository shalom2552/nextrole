import type { Profile, ProfilePatch, Written } from "@nextrole/shared";
import { apiRequest } from "../api/client";
import { usePatchedQuery } from "../api/patched-query";
import { useUndoableMutation } from "../undo/undo";

export const profilePath = "/api/profile";

const profileKey = ["profile"];

export function useProfile() {
  return usePatchedQuery<Profile>(profileKey, profilePath);
}

export function useUpdateProfile() {
  return useUndoableMutation({
    mutationKey: profileKey,
    mutationFn: (patch: ProfilePatch) => apiRequest<Written<Profile>>(profilePath, { method: "PATCH", body: patch }),
    said: { kind: "edited" },
    cache: (queryClient, profile) => queryClient.setQueryData(profileKey, profile),
    refetch: [profileKey],
  });
}
