import { organizationType } from "@jobtracker/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { testRecord } from "../entities/fake-api";
import { type RecordHit, useRecordSearch } from "./api";

const acme: RecordHit = { type: "organizations", record: testRecord(1, { name: "Acme" }) };
const globex: RecordHit = { type: "organizations", record: testRecord(2, { name: "Globex" }) };

// Each search answers once the test releases it, so the hook can be read while one is in flight.
let pending: Map<string, (response: Response) => void>;

beforeEach(() => {
  pending = new Map();
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => new Promise<Response>((resolve) => pending.set(new URL(url, "http://app").searchParams.get("q") ?? "", resolve))),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function answer(q: string, response: Response) {
  await waitFor(() => expect(pending.has(q)).toBe(true));
  pending.get(q)?.(response);
}

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createQueryClient()}>{children}</QueryClientProvider>;
}

const search = (q: string) => useRecordSearch({ q, types: [organizationType] });

test("hits count as current only once they arrived for the very term typed", async () => {
  const { result, rerender } = renderHook(({ q }) => search(q), { wrapper, initialProps: { q: "" } });
  expect(result.current.current).toBe(false);
  await answer("", Response.json([acme, globex]));
  await waitFor(() => expect(result.current.current).toBe(true));

  rerender({ q: "gl" });
  expect(result.current).toMatchObject({ current: false, data: [acme, globex] });

  await answer("gl", Response.json([globex]));
  await waitFor(() => expect(result.current).toMatchObject({ current: true, data: [globex] }));
});

test("a search that fails is never current, so no empty result is judged on it", async () => {
  const { result } = renderHook(() => search("ac"), { wrapper });

  await answer("ac", Response.json({ message: "Something went wrong. Try again." }, { status: 500 }));

  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.current).toBe(false);
});

test("hits a refetch failed to refresh stay current", async () => {
  const { result } = renderHook(() => search("ac"), { wrapper });
  await answer("ac", Response.json([acme]));
  await waitFor(() => expect(result.current.current).toBe(true));

  pending.delete("ac");
  void result.current.refetch();
  await answer("ac", Response.json({ message: "Something went wrong. Try again." }, { status: 500 }));

  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current).toMatchObject({ current: true, data: [acme] });
});
