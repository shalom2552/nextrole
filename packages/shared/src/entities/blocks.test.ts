import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { reminderOf } from "../fields/reminder.js";
import { blockTimes, blockType, blockValues } from "./blocks.js";

const times = { start: "2026-12-08T09:00:00.000Z", end: "2026-12-08T10:30:00.000Z" };

test("a Block's times are a timed one-time start and an end, and read back as they were", () => {
  expect(blockValues(times)).toEqual({ start: { at: times.start, timed: true, repeat: "never", days: [], anchor: null }, end: times.end });
  expect(blockTimes(blockValues(times))).toEqual(times);
});

test("values with no start or no end have no times", () => {
  expect(blockTimes({ start: null, end: times.end })).toBeNull();
  expect(blockTimes({ start: blockValues(times).start, end: null })).toBeNull();
});

test("the undo history names a Block moved when its length stays, and its time changed when it does not", () => {
  const label = (written: Record<string, unknown>) => blockType.editLabel?.(written, "Outreach", blockValues(times));
  const later = { start: "2026-12-09T13:00:00.000Z", end: "2026-12-09T14:30:00.000Z" };

  expect(label(blockValues(later))).toBe(copy.changes.moved(copy.terms.block, "Outreach"));
  expect(label({ end: "2026-12-08T11:00:00.000Z" })).toBe(copy.changes.changed(copy.records.blocks.time, "Outreach"));
  expect(label({ name: "Calls" })).toBeUndefined();
  expect(label({ ...blockValues(later), name: "Calls" })).toBeUndefined();
});

test("the undo history names a Block's repeat changed when only its repeat or end day changed", () => {
  const label = (written: Record<string, unknown>) => blockType.editLabel?.(written, "Outreach", blockValues(times));
  const weekly = reminderOf({ at: times.start, timed: true }, "weekly", { days: [2] });

  expect(label(blockValues(times, weekly))).toBe(copy.changes.changed(copy.records.blocks.repeat, "Outreach"));
  expect(label({ start: { ...weekly, until: "2026-12-31" } })).toBe(copy.changes.changed(copy.records.blocks.repeat, "Outreach"));
});
