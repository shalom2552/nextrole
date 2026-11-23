import { applicationType, emptyEntityValues, type EntityRecord } from "@nextrole/shared";
import { QueryClient } from "@tanstack/react-query";
import { expect, test } from "vitest";
import { cacheRecord, recordKey } from "./api";
import { testRecord } from "./fake-api";

test("a write's answer puts its computed values in the cache beside the values it sent, and leaves the others as cached", () => {
  const queryClient = new QueryClient();
  const cached = testRecord(1, { ...emptyEntityValues(applicationType), stage: "wishlist", notes: "kept", applied: null });
  queryClient.setQueryData(recordKey(applicationType, cached.id), cached);
  const answer = { ...cached, values: { ...cached.values, stage: "applied", notes: "older", applied: "2026-11-21T09:00:00.000Z" } };

  cacheRecord(queryClient, applicationType, answer, { stage: "applied" });

  expect(queryClient.getQueryData<EntityRecord>(recordKey(applicationType, cached.id))?.values).toMatchObject({ stage: "applied", notes: "kept", applied: "2026-11-21T09:00:00.000Z" });
});
