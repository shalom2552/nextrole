import { type DatedAnswer, type DatedRange, datedQuery } from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";

const weekFresh = 60_000;

export const datedKey = (range: DatedRange) => [...entitiesKey, "dated", range.from, range.to, range.timeZone];

export function useDated(range: DatedRange) {
  return useQuery({ queryKey: datedKey(range), queryFn: () => apiRequest<DatedAnswer>(datedQuery(range)), staleTime: weekFresh });
}
