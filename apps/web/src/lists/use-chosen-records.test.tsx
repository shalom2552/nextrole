import { applicationType, type EntityRecord, linkedRecordsOf, listFieldsOf, type ListFilter, resolveEntityType } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { testRecord } from "../entities/fake-api";
import { type Identify, useChosenRecords } from "./use-chosen-records";
import type { ListData } from "./use-list-data";

afterEach(() => {
  vi.unstubAllGlobals();
});

const type = resolveEntityType(applicationType, []);
const data: ListData = { type, fields: listFieldsOf(type), records: [], context: { options: () => [], linked: linkedRecordsOf([]) } };
const initech = testRecord(5, { name: "Initech" });
const filters: ListFilter[] = [{ field: "organization", type: "options", ids: [initech.id] }];

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createQueryClient()}>{children}</QueryClientProvider>;
}

const namedAs =
  (suffix: string): Identify =>
  (_target, record: EntityRecord) => {
    const title = String(record.values.name);
    return { title, subtitle: null, oneLine: `${title}${suffix}` };
  };

function serve(answer: () => Promise<Response>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => (url === `/api/entities/organizations/${initech.id}` ? answer() : Response.json({ message: "No such route." }, { status: 404 }))),
  );
}

const kept = (current: ListData | undefined) => current?.context.linked("organization");
const pending = (current: ListData | undefined) => [...(current?.context.pending?.("organization") ?? [])];

test("a kept record's name follows a change to what names it", async () => {
  serve(async () => Response.json(initech));
  const { result, rerender } = renderHook(({ identify }) => useChosenRecords(data, filters, identify), { wrapper, initialProps: { identify: namedAs("") } });
  await waitFor(() => expect(kept(result.current)).toEqual([{ id: initech.id, name: "Initech" }]));

  rerender({ identify: namedAs(" Labs") });
  expect(kept(result.current)).toEqual([{ id: initech.id, name: "Initech Labs" }]);
});

test("a chosen record stays while its read is pending, and after a read that fails without a 404", async () => {
  let fail = () => {};
  serve(() => new Promise<Response>((done) => (fail = () => done(Response.json({ message: "Down." }, { status: 500 })))));
  const { result } = renderHook(() => useChosenRecords(data, filters, namedAs("")), { wrapper });
  await waitFor(() => expect(pending(result.current)).toEqual([initech.id]));

  fail();
  await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalled());
  await new Promise((done) => setTimeout(done, 50));
  expect(pending(result.current)).toEqual([initech.id]);
  expect(kept(result.current)).toEqual([]);
});
