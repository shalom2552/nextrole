import type { MentionedBy } from "@jobtracker/shared";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";

export function useMentionedIn(id: string) {
  return useQuery({
    queryKey: [...entitiesKey, "mentions", id],
    queryFn: () => apiRequest<MentionedBy[]>(`/api/mentions?${new URLSearchParams({ to: id })}`),
  });
}
