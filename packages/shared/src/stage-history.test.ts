import { expect, test } from "vitest";
import { parseStageHistoryEntry } from "./stage-history.js";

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
  const future = parseStageHistoryEntry({ stageId, enteredAt: "2026-11-18T12:00:01.000Z" }, "create", now);
  expect(future.ok).toBe(false);
  if (!future.ok) expect(Object.keys(future.errors)).toEqual(["enteredAt"]);
  expect(parseStageHistoryEntry({ stageId, enteredAt: now.toISOString() }, "create", now).ok).toBe(true);

  const bad = parseStageHistoryEntry({ stageId: "Applied", enteredAt: "yesterday" }, "update", now);
  expect(bad.ok).toBe(false);
  if (!bad.ok) expect(Object.keys(bad.errors).sort()).toEqual(["enteredAt", "stageId"]);
  expect(parseStageHistoryEntry("nope", "update", now).ok).toBe(false);
});

test("an unknown key is refused at its own name", () => {
  const unknown = parseStageHistoryEntry({ stageId, note: "x" }, "update", now);
  expect(unknown.ok).toBe(false);
  if (!unknown.ok) expect(Object.keys(unknown.errors)).toEqual(["note"]);
});
