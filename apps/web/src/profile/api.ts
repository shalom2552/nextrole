import type { Profile, ProfilePatch, Written } from "@nextrole/shared";
import { useMutationState, useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { apiRequest } from "../api/client";
import { useUndoableMutation } from "../undo/undo";

export const profilePath = "/api/profile";

const profileKey = ["profile"];

export function useProfile() {
  const saving = useMutationState({ filters: { mutationKey: profileKey, status: "pending" }, select: (mutation) => mutation.state.variables as ProfilePatch });
  const select = useCallback((profile: Profile): Profile => (saving.length === 0 ? profile : Object.assign({}, profile, ...saving)), [saving]);
  return useQuery({ queryKey: profileKey, queryFn: () => apiRequest<Profile>(profilePath), select });
}

export function useUpdateProfile() {
  return useUndoableMutation({
    mutationKey: profileKey,
    mutationFn: (patch: ProfilePatch) => apiRequest<Written<Profile>>(profilePath, { method: "PATCH", body: patch }),
    toastLabel: () => null,
    cache: (queryClient, profile) => queryClient.setQueryData(profileKey, profile),
    refetch: [profileKey],
  });
}
