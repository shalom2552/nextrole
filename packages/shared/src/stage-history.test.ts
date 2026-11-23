import { afterEach, expect, test, vi } from "vitest";
import { appliedAt, appliedEntry, movedToDay, parseStageHistoryEntry, placedAt, type StageHistoryEntry } from "./stage-history.js";

const now = new Date("2026-11-18T12:00:00.000Z");
const stageId = "0192f0a0-0000-7000-8000-000000000001";

test("a new entry needs a Stage and a date, read as an ISO instant", () => {
  expect(parseStageHistoryEntry({ stageId, enteredAt: "2026-11-01T09:30:00+02:00" }, "create", now)).toEqual({
    ok: true,
    value: { stageId, enteredAt: "2026-11-01T07:30:00.000Z" },
  });
  const missing = parseStageHistoryEntry({}, "create", now);
  expect(missing.ok).toBe(false);
  if (!missing.ok) expect(Object.keys(missing.errors).sort()).toEqual(["enteredAt", "stageId"]);
});

test("an edit names only what it changes", () => {
  expect(parseStageHistoryEntry({ stageId }, "update", now)).toEqual({ ok: true, value: { stageId } });
  expect(parseStageHistoryEntry({}, "update", now)).toEqual({ ok: true, value: {} });
});

test("a date in the future, a bad date or a Stage that is not an id is refused at its field", () => {
  const future = parseStageHistoryEntry({ stageId, enteredAt: "2026-11-18T12:01:01.000Z" }, "create", now);
  expect(future.ok).toBe(false);
  if (!future.ok) expect(Object.keys(future.errors)).toEqual(["enteredAt"]);
  expect(parseStageHistoryEntry({ stageId, enteredAt: now.toISOString() }, "create", now).ok).toBe(true);

  const bad = parseStageHistoryEntry({ stageId: "Applied", enteredAt: "yesterday" }, "update", now);
  expect(bad.ok).toBe(false);
  if (!bad.ok) expect(Object.keys(bad.errors).sort()).toEqual(["enteredAt", "stageId"]);
  expect(parseStageHistoryEntry("nope", "update", now).ok).toBe(false);
});

test("a date at most a minute ahead, from a clock running a little fast, reads as now", () => {
  expect(parseStageHistoryEntry({ enteredAt: "2026-11-18T12:00:05.000Z" }, "update", now)).toEqual({ ok: true, value: { enteredAt: now.toISOString() } });
  expect(parseStageHistoryEntry({ stageId, enteredAt: "2026-11-18T12:01:00.000Z" }, "create", now)).toEqual({ ok: true, value: { stageId, enteredAt: now.toISOString() } });
});

test("an unknown key is refused at its own name", () => {
  const unknown = parseStageHistoryEntry({ stageId, note: "x" }, "update", now);
  expect(unknown.ok).toBe(false);
  if (!unknown.ok) expect(Object.keys(unknown.errors)).toEqual(["note"]);
});

const wishlist = "0192f0a0-0000-7000-8000-00000000000a";
const applied = "0192f0a0-0000-7000-8000-00000000000b";
const interviewing = "0192f0a0-0000-7000-8000-00000000000c";
const rejected = "0192f0a0-0000-7000-8000-00000000000d";
const accepted = "0192f0a0-0000-7000-8000-00000000000e";
const stage = (id: string, category: string) => ({ id, extras: { category } });
const stages = [stage(wishlist, "open"), stage(applied, "active"), stage(interviewing, "active"), stage(rejected, "lost"), stage(accepted, "won")];
const entry = (n: number, stage: string, enteredAt: string): StageHistoryEntry => ({ id: `0192f0a0-0000-7000-8000-0000000001${String(n).padStart(2, "0")}`, stageId: stage, enteredAt });

test("Applied is empty with no entries or only open ones", () => {
  expect(appliedEntry([], stages)).toBeNull();
  expect(appliedAt([entry(1, wishlist, "2026-11-01T09:00:00.000Z")], stages)).toBeNull();
  expect(appliedAt([entry(1, wishlist, "2026-11-01T09:00:00.000Z"), entry(2, wishlist, "2026-11-03T09:00:00.000Z")], stages)).toBeNull();
});

test("Applied is when the Application first left an open Stage, whatever order the entries come in", () => {
  const entries = [entry(3, interviewing, "2026-11-10T09:00:00.000Z"), entry(1, wishlist, "2026-11-01T09:00:00.000Z"), entry(2, applied, "2026-11-04T09:00:00.000Z")];
  expect(appliedEntry(entries, stages)).toEqual(entry(2, applied, "2026-11-04T09:00:00.000Z"));
  expect(appliedAt(entries, stages)).toBe("2026-11-04T09:00:00.000Z");
});

test("Applied starts at the first entry when the Application never was in an open Stage", () => {
  expect(appliedAt([entry(2, interviewing, "2026-11-08T09:00:00.000Z"), entry(1, applied, "2026-11-02T09:00:00.000Z")], stages)).toBe("2026-11-02T09:00:00.000Z");
});

test("after a move back to an open Stage only the latest run counts, and an open Stage last empties it", () => {
  const back = [entry(1, applied, "2026-11-01T09:00:00.000Z"), entry(2, wishlist, "2026-11-05T09:00:00.000Z")];
  expect(appliedAt(back, stages)).toBeNull();
  expect(appliedAt([...back, entry(3, applied, "2026-11-07T09:00:00.000Z"), entry(4, interviewing, "2026-11-09T09:00:00.000Z")], stages)).toBe("2026-11-07T09:00:00.000Z");
});

test("a won or lost Stage counts as applied, straight from an open one too", () => {
  expect(appliedAt([entry(1, wishlist, "2026-11-01T09:00:00.000Z"), entry(2, rejected, "2026-11-02T09:00:00.000Z")], stages)).toBe("2026-11-02T09:00:00.000Z");
  expect(appliedAt([entry(1, wishlist, "2026-11-01T09:00:00.000Z"), entry(2, accepted, "2026-11-03T09:00:00.000Z")], stages)).toBe("2026-11-03T09:00:00.000Z");
});

test("entries at the same time are ordered by id", () => {
  const same = "2026-11-04T09:00:00.000Z";
  expect(appliedEntry([entry(2, applied, same), entry(1, wishlist, same)], stages)?.id).toBe(entry(2, applied, same).id);
  expect(appliedEntry([entry(1, applied, same), entry(2, wishlist, same)], stages)).toBeNull();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("moving an entry to another day keeps its local time of day, across a daylight saving change", () => {
  vi.stubEnv("TZ", "America/New_York");
  expect(movedToDay("2026-11-05T15:30:00.000Z", "2026-11-02", now)).toBe("2026-11-02T15:30:00.000Z");
  expect(movedToDay("2026-11-05T15:30:00.000Z", "2026-10-20", now)).toBe("2026-10-20T14:30:00.000Z");
});

test("moving an entry to a day in the years 0 to 99 keeps that year", () => {
  expect(new Date(movedToDay("2026-11-05T15:30:00.000Z", "0099-03-04", now)).getFullYear()).toBe(99);
});

test("moving an entry to today, at a time of day not reached yet, puts it at now", () => {
  vi.stubEnv("TZ", "America/New_York");
  expect(movedToDay("2026-11-05T15:30:00.000Z", "2026-11-18", now)).toBe(now.toISOString());
});

test("moving an entry to a day after today keeps it in the future, where the entry rule refuses it", () => {
  vi.stubEnv("TZ", "America/New_York");
  const moved = movedToDay("2026-11-05T15:30:00.000Z", "2026-11-19", now);
  expect(moved).toBe("2026-11-19T15:30:00.000Z");
  expect(parseStageHistoryEntry({ enteredAt: moved }, "update", now).ok).toBe(false);
});

const before = { id: "a", stageId: wishlist, enteredAt: "2026-11-01T10:00:00.000Z" };
const moved = { id: "b", stageId: applied, enteredAt: "2026-11-05T10:00:00.000Z" };
const after = { id: "c", stageId: interviewing, enteredAt: "2026-11-10T10:00:00.000Z" };
const entries = [after, moved, before];

test("a move that would pass the entry before it or the one after it on another day is out of order, naming that neighbor", () => {
  vi.stubEnv("TZ", "UTC");
  expect(placedAt(entries, moved.id, "2026-11-03T10:00:00.000Z")).toBe("2026-11-03T10:00:00.000Z");
  expect(placedAt(entries, moved.id, "2026-10-30T10:00:00.000Z")).toEqual({ must: "after", neighbor: before });
  expect(placedAt(entries, moved.id, "2026-11-12T10:00:00.000Z")).toEqual({ must: "before", neighbor: after });
  expect(placedAt(entries, after.id, "2026-11-17T10:00:00.000Z")).toBe("2026-11-17T10:00:00.000Z");
});

test("a move to the day of the entry before or after it lands just beside that entry, on that day", () => {
  vi.stubEnv("TZ", "UTC");
  expect(placedAt(entries, moved.id, "2026-11-01T08:00:00.000Z")).toBe("2026-11-01T10:00:00.001Z");
  expect(placedAt(entries, moved.id, before.enteredAt)).toBe("2026-11-01T10:00:00.001Z");
  expect(placedAt(entries, moved.id, "2026-11-10T15:00:00.000Z")).toBe("2026-11-10T09:59:59.999Z");
});

test("the neighbor's day is the local one", () => {
  vi.stubEnv("TZ", "America/New_York");
  expect(placedAt(entries, moved.id, "2026-11-01T02:00:00.000Z")).toEqual({ must: "after", neighbor: before });
});

test("with no room beside the neighbor, the move stays out of order", () => {
  vi.stubEnv("TZ", "UTC");
  const next = { ...after, enteredAt: "2026-11-01T10:00:00.001Z" };
  const tight = [next, { ...moved, enteredAt: next.enteredAt }, before];
  expect(placedAt(tight, moved.id, "2026-11-01T08:00:00.000Z")).toEqual({ must: "before", neighbor: next });
});
