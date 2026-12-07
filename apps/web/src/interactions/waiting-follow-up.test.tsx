import { followUpsPath, type WaitingRow, type WaitingRows } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { entitiesKey } from "../api/keys";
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
  followUp: null,
};
const single = (n: number, name: string): WaitingRow => ({
  record: { type: "contacts", id: testId(n) },
  records: [{ type: "contacts", id: testId(n) }],
  name,
  at: `2026-11-0${n}T10:00:00.000Z`,
  detail: null,
  followUp: null,
});
const alone = single(3, "Noa Cohen");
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

const later = { at: "2026-11-30T00:00:00.000Z", timed: false, note: null };

function serveHeld(rows: WaitingRow[], total: number) {
  const writes: ((answer: Response) => void)[] = [];
  let reads = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    if (url === waitingPath) {
      reads += 1;
      return Response.json({ ...answer, states: { ...answer.states, quiet: { rows, total } } });
    }
    if (url === followUpsPath) return new Promise<Response>((resolve) => writes.push(resolve));
    return Response.json({ message: url }, { status: 404 });
  });
  const client = createQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => ({ rows: useWaitingRows(), set: useWaitingFollowUp("quiet") }), { wrapper });
  return { client, result, writes, reads: () => reads };
}

const quietOf = (result: { current: { rows: { data?: WaitingRows | undefined } } }) => result.current.rows.data?.states.quiet;

test("a row leaves on press, before the write answers, and a read that still holds it cannot bring it back", async () => {
  const { client, result, writes, reads } = serveHeld([merged, alone], 12);
  await waitFor(() => expect(quietOf(result)).toBeDefined());

  act(() => void result.current.set.mutateAsync({ row: merged, followUp: later }).catch(() => {}));

  await waitFor(() => expect(quietOf(result)).toEqual({ rows: [alone], total: 11 }));
  expect(writes).toHaveLength(1);
  await act(() => client.invalidateQueries({ queryKey: [...entitiesKey, "waiting"] }));
  expect(reads()).toBe(2);
  expect(quietOf(result)).toEqual({ rows: [alone], total: 11 });
});

test("a failed row write puts the row back where it was and reads the waiting list again", async () => {
  const { result, writes, reads } = serveHeld([merged, alone], 12);
  await waitFor(() => expect(quietOf(result)).toBeDefined());

  act(() => void result.current.set.mutateAsync({ row: merged, followUp: later }).catch(() => {}));
  await waitFor(() => expect(quietOf(result)?.rows).toEqual([alone]));
  act(() => writes[0]?.(Response.json({ message: "busy" }, { status: 503 })));

  await waitFor(() => expect(quietOf(result)).toEqual({ rows: [merged, alone], total: 12 }));
  await waitFor(() => expect(reads()).toBe(2));
});

test("three quick presses on three rows take all three out at once, each while its write is out", async () => {
  const rows = [single(1, "Abe"), single(2, "Bea"), single(3, "Cy"), single(4, "Di")];
  const { result, writes } = serveHeld(rows, 4);
  await waitFor(() => expect(quietOf(result)).toBeDefined());

  act(() => {
    for (const row of rows.slice(0, 3)) void result.current.set.mutateAsync({ row, followUp: later }).catch(() => {});
  });

  await waitFor(() => expect(quietOf(result)).toEqual({ rows: [rows[3]], total: 1 }));
  expect(writes).toHaveLength(3);
});

test("a row write the server answers with nothing written reads the waiting list again", async () => {
  const { result, writes, reads } = serveHeld([merged, alone], 12);
  await waitFor(() => expect(quietOf(result)).toBeDefined());

  act(() => void result.current.set.mutateAsync({ row: merged, followUp: later }).catch(() => {}));
  await waitFor(() => expect(writes).toHaveLength(1));
  act(() => writes[0]?.(Response.json({ data: [], change: null })));

  await waitFor(() => expect(reads()).toBe(2));
});
