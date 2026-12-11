import { describe, expect, test } from "vitest";
import { blockType } from "../entities/blocks.js";
import { taskType } from "../entities/tasks.js";
import type { UnnamedDatedItem } from "./dated.js";
import { todayCut, todayQuery, todayTypes } from "./today.js";

type MadeItem = UnnamedDatedItem & { made: string };

const item = (id: string, at: string | null, more: Partial<MadeItem> = {}): MadeItem => ({
  type: "tasks",
  id,
  field: "day",
  day: "2026-12-11",
  at,
  end: null,
  color: null,
  made: "2026-12-01T00:00:00.000Z",
  ...more,
});

const block = (id: string, at: string, end: string, more: Partial<MadeItem> = {}) => item(id, at, { type: "blocks", field: "start", end, ...more });

describe("todayCut", () => {
  test("puts overdue Tasks first by their own day, then no time, then Blocks and timed Tasks by time, and leaves done Tasks out", () => {
    const items = [
      block("standup", "2026-12-11T09:00:00.000Z", "2026-12-11T09:30:00.000Z"),
      item("call", "2026-12-11T08:30:00.000Z"),
      item("done", null, { done: true }),
      item("plain", null),
      block("night", "2026-12-10T23:00:00.000Z", "2026-12-11T01:00:00.000Z"),
      item("late", "2026-12-10T20:00:00.000Z", { overdue: "2026-12-10" }),
      item("oldest", null, { overdue: "2026-12-01" }),
      item("lunch", "2026-12-11T12:00:00.000Z"),
    ];
    const cut = todayCut(items, 0, 20, "UTC");
    expect(cut.items.map((one) => one.id)).toEqual(["oldest", "late", "night", "plain", "call", "standup", "lunch"]);
    expect(cut.total).toBe(7);
  });

  test("ties on one time break by the one made first, then by id", () => {
    const items = [item("b", null, { made: "2026-12-03T00:00:00.000Z" }), item("c", null, { made: "2026-12-02T00:00:00.000Z" }), item("a", null, { made: "2026-12-03T00:00:00.000Z" })];
    expect(todayCut(items, 0, 20, "UTC").items.map((one) => one.id)).toEqual(["c", "a", "b"]);
  });

  test("answers the first rows asked for with their made time, and counts the rest the read left out in the total", () => {
    const items = ["a", "b", "c"].map((id, at) => item(id, null, { made: `2026-12-0${at + 1}T00:00:00.000Z` }));
    const cut = todayCut(items, 4, 2, "UTC");
    expect(cut).toEqual({ items: items.slice(0, 2), total: 7 });
  });

  test("orders by the asked zone's day", () => {
    const items = [item("plain", null), item("early", "2026-12-11T07:00:00.000Z")];
    expect(todayCut(items, 0, 20, "Asia/Jerusalem").items.map((one) => one.id)).toEqual(["plain", "early"]);
  });
});

test("today is Blocks and Tasks, asked for with the shown rows, the day, the zone and the week start", () => {
  expect(todayTypes).toEqual([blockType.slug, taskType.slug]);
  expect(todayQuery({ show: 5, today: "2026-12-11", timeZone: "Asia/Jerusalem", weekStart: "sunday" })).toBe("/api/today?show=5&today=2026-12-11&timeZone=Asia%2FJerusalem&weekStart=sunday");
});
