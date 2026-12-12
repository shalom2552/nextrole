import { expect, test } from "vitest";
import type { UnnamedDatedItem } from "./dated.js";
import { todayCut, todayQuery } from "./today.js";

type MadeItem = UnnamedDatedItem & { made: string };

const block = (id: string, at: string, end: string, more: Partial<MadeItem> = {}): MadeItem => ({
  type: "blocks",
  id,
  field: "start",
  day: "2026-12-11",
  at,
  end,
  color: null,
  made: "2026-12-01T00:00:00.000Z",
  ...more,
});

test("orders the day's Blocks by start, one from last night first", () => {
  const items = [
    block("lunch", "2026-12-11T12:00:00.000Z", "2026-12-11T13:00:00.000Z"),
    block("standup", "2026-12-11T09:00:00.000Z", "2026-12-11T09:30:00.000Z"),
    block("night", "2026-12-10T23:00:00.000Z", "2026-12-11T01:00:00.000Z"),
  ];
  const cut = todayCut(items, 20, "UTC");
  expect(cut.items.map((one) => one.id)).toEqual(["night", "standup", "lunch"]);
  expect(cut.total).toBe(3);
});

test("ties on one start break by the one made first, then by id", () => {
  const at = "2026-12-11T09:00:00.000Z";
  const end = "2026-12-11T10:00:00.000Z";
  const items = [block("b", at, end, { made: "2026-12-03T00:00:00.000Z" }), block("c", at, end, { made: "2026-12-02T00:00:00.000Z" }), block("a", at, end, { made: "2026-12-03T00:00:00.000Z" })];
  expect(todayCut(items, 20, "UTC").items.map((one) => one.id)).toEqual(["c", "a", "b"]);
});

test("answers the first rows asked for and counts every Block in the total", () => {
  const items = ["a", "b", "c"].map((id, at) => block(id, `2026-12-11T0${at + 1}:00:00.000Z`, `2026-12-11T0${at + 2}:00:00.000Z`));
  expect(todayCut(items, 2, "UTC")).toEqual({ items: items.slice(0, 2), total: 3 });
});

test("is asked for with the shown rows, the day, the zone and the week start", () => {
  expect(todayQuery({ show: 5, today: "2026-12-11", timeZone: "Asia/Jerusalem", weekStart: "sunday" })).toBe("/api/today?show=5&today=2026-12-11&timeZone=Asia%2FJerusalem&weekStart=sunday");
});
