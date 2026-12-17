import {
  blockType,
  copy,
  type EntityRecord,
  emptyEntityValues,
  type RoutineBlock,
  type RoutineValues,
  routineBlockPath,
  routineDeletePath,
  routinePath,
  routineQuery,
  routineStart,
} from "@nextrole/shared";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { testRecord } from "../entities/fake-api";
import { fakeRoutineApi } from "./fake-api";

const zone = "UTC";
const words = copy.server.routine;

const routineRecord = (n: number, values: RoutineValues, more: EntityRecord["values"] = {}): EntityRecord =>
  testRecord(n, { ...emptyEntityValues(blockType), name: values.name, color: values.color, ...routineStart(values, "2026-12-14", zone), routine: true, ...more });

const outreach = routineRecord(90, { name: "Outreach", color: null, start: "09:00", end: "10:00", days: [1], remind: null, notes: null });
const oldOutreach: RoutineValues = { name: "Old Outreach", color: null, start: "09:00", end: "10:00", days: [1], remind: null, notes: null };
const ended = routineRecord(91, oldOutreach, { start: { ...routineStart(oldOutreach, "2026-12-14", zone).start, until: "2026-12-01" } });

function serve(records: EntityRecord[]) {
  return fakeRoutineApi({ records: { [blockType.slug]: records }, writes: [] }, async () => Response.json({}, { status: 500 })).fetch;
}

const send = (fetch: ReturnType<typeof serve>, url: string, method: string, body?: unknown) => fetch(url, { method, ...(body !== undefined && { body: JSON.stringify(body) }) });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 14, 12));
});

afterEach(() => {
  vi.useRealTimers();
});

test("a change or delete of an ended Routine Block is refused as ended, not as gone", async () => {
  const fetch = serve([outreach, ended]);
  const patched = await send(fetch, routineBlockPath(ended.id), "PATCH", { values: { name: "New" }, timeZone: zone });
  const deleted = await send(fetch, routineDeletePath(ended.id, zone), "DELETE");

  expect([patched.status, ((await patched.json()) as { message: string }).message]).toEqual([409, words.endedError]);
  expect([deleted.status, ((await deleted.json()) as { message: string }).message]).toEqual([409, words.endedError]);
});

test("a request with no time zone is refused, and bad values are refused before the Block is looked up", async () => {
  const fetch = serve([outreach]);
  const listed = await send(fetch, routinePath, "GET");
  const patched = await send(fetch, routineBlockPath(outreach.id), "PATCH", { values: { name: "New" } });
  const bad = await send(fetch, routineBlockPath("0190a1b2-0000-7000-8000-000000000999"), "PATCH", { values: { start: "9am" }, timeZone: zone });

  expect([listed.status, ((await listed.json()) as { message: string }).message]).toEqual([400, copy.server.noTimeZoneError]);
  expect([patched.status, ((await patched.json()) as { message: string }).message]).toEqual([400, copy.server.noTimeZoneError]);
  expect(bad.status).toBe(400);
});

test("Routine Blocks at the same time with the same name come back in id order", async () => {
  const twin = routineRecord(80, { name: "Outreach", color: null, start: "09:00", end: "10:00", days: [2], remind: null, notes: null });
  const fetch = serve([outreach, twin]);
  const listed = (await (await send(fetch, routineQuery(zone), "GET")).json()) as RoutineBlock[];

  expect(listed.map((block) => block.id)).toEqual([twin.id, outreach.id]);
});
