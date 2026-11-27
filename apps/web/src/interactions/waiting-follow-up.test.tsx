import { followUpsPath, type WaitingRow, type WaitingRows } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { testId } from "../option-lists/fake-api";
import { useWaitingFollowUp, useWaitingRows, waitingPath } from "./api";

afterEach(() => vi.unstubAllGlobals());

const merged: WaitingRow = {
  record: { type: "applications", id: testId(2) },
  records: [
    { type: "applications", id: testId(2) },
    { type: "contacts", id: testId(1) },
  ],
  name: "Acme · Platform",
  at: "2026-11-01T10:00:00.000Z",
  detail: null,
};
const alone: WaitingRow = { record: { type: "contacts", id: testId(3) }, records: [{ type: "contacts", id: testId(3) }], name: "Noa Cohen", at: "2026-11-02T10:00:00.000Z", detail: null };
const empty = { rows: [], total: 0 };
const answer: WaitingRows = { states: { followUpDue: empty, waitingOnMe: empty, quiet: { rows: [merged, alone], total: 12 } }, next: null };

test("a merged row's Follow-Up is set on every member in one write, and the row leaves the cache whole with the total one less", async () => {
  const sent: unknown[] = [];
  let reads = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === waitingPath) {
      reads += 1;
      return reads === 1 ? Response.json(answer) : new Promise<Response>(() => {});
    }
    if (url === followUpsPath) {
      sent.push(JSON.parse(String(init?.body)));
      return Response.json({ data: [], change: { id: "change-1", label: "x" } });
    }
    return Response.json({ message: url }, { status: 404 });
  });
  const client = createQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => ({ rows: useWaitingRows(), set: useWaitingFollowUp("quiet") }), { wrapper });
  await waitFor(() => expect(result.current.rows.data).toBeDefined());

  const followUp = { at: "2026-11-30T00:00:00.000Z", timed: false, note: null };
  await act(() => result.current.set.mutateAsync({ row: merged, followUp }));

  expect(sent).toEqual([{ records: merged.records, followUp }]);
  await waitFor(() => expect(result.current.rows.data?.states.quiet).toEqual({ rows: [alone], total: 11 }));
});
