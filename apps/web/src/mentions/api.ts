import type { MentionedBy } from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { sectionRead } from "../api/query-client";
import { entitiesKey } from "../api/keys";

export const mentionedInQuery = (id: string) => ({
  queryKey: [...entitiesKey, "mentions", id],
  queryFn: () => apiRequest<MentionedBy[]>(`/api/mentions?${new URLSearchParams({ to: id })}`),
  ...sectionRead,
});

export function useMentionedIn(id: string) {
  return useQuery(mentionedInQuery(id));
}
