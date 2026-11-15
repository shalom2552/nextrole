import type { MentionedBy } from "@jobtracker/shared";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../api/client";

// Under the entities key, so any entity write (a save that adds or drops a mention, a delete) refreshes it.
export function useMentionedIn(id: string) {
  return useQuery({
    queryKey: ["entities", "mentions", id],
    queryFn: () => apiRequest<MentionedBy[]>(`/api/mentions?${new URLSearchParams({ to: id })}`),
  });
}
