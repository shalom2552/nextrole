import { type QueryKey, useMutationState, useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { apiRequest } from "./client";

export function usePatchedQuery<T extends object>(key: QueryKey, path: string) {
  const saving = useMutationState({ filters: { mutationKey: key, status: "pending" }, select: (mutation) => mutation.state.variables as Partial<T> });
  const select = useCallback((data: T): T => (saving.length === 0 ? data : Object.assign({}, data, ...saving)), [saving]);
  return useQuery({ queryKey: key, queryFn: () => apiRequest<T>(path), select });
}
