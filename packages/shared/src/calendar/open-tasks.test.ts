import { expect, test } from "vitest";
import { showMax } from "../dashboard/show.js";
import type { Reminder } from "../fields/reminder.js";
import { type MadeTask, openTasksCut, openTasksQuery } from "./open-tasks.js";

const untimed = (day: string, more: Partial<Reminder> = {}): Reminder => ({ at: `${day}T00:00:00.000Z`, timed: false, repeat: "never", days: [], anchor: null, ...more });
const timed = (at: string): Reminder => ({ at, timed: true, repeat: "never", days: [], anchor: null });
const task = (id: string, due: Reminder | null, made = "2026-12-01T00:00:00.000Z"): MadeTask => ({ id, title: id, due, made });

const ids = (tasks: readonly MadeTask[], timeZone = "UTC") => openTasksCut(tasks, timeZone).items.map((item) => item.id);

test("orders by local day, with no time before a time on the same day, then by time, and no date last", () => {
  const tasks = [
    task("someday", null),
    task("later", untimed("2026-12-20")),
    task("today at nine", timed("2026-12-11T09:00:00.000Z")),
    task("today", untimed("2026-12-11")),
    task("overdue", untimed("2026-12-01")),
    task("today at eight", timed("2026-12-11T08:00:00.000Z")),
  ];

  expect(ids(tasks)).toEqual(["overdue", "today", "today at eight", "today at nine", "later", "someday"]);
});

test("ties go to the Task made first, then by id, with no date too", () => {
  const tasks = [
    task("b", untimed("2026-12-11"), "2026-12-02T00:00:00.000Z"),
    task("c", untimed("2026-12-11"), "2026-12-01T00:00:00.000Z"),
    task("a", untimed("2026-12-11"), "2026-12-02T00:00:00.000Z"),
    task("z", null, "2026-12-01T00:00:00.000Z"),
    task("y", null, "2026-12-03T00:00:00.000Z"),
    task("x", null, "2026-12-01T00:00:00.000Z"),
  ];

  expect(ids(tasks)).toEqual(["c", "a", "b", "x", "z", "y"]);
});

test("a timed Task falls on the day of the asked zone", () => {
  const tasks = [task("plain", untimed("2026-12-11")), task("late", timed("2026-12-11T01:00:00.000Z"))];

  expect(ids(tasks, "America/Los_Angeles")).toEqual(["late", "plain"]);
  expect(ids(tasks, "Asia/Jerusalem")).toEqual(["plain", "late"]);
});

test("cuts to the largest Show and counts every open Task", () => {
  const tasks = Array.from({ length: showMax + 5 }, (_, n) => task(`t${String(n).padStart(2, "0")}`, untimed("2026-12-11")));

  const cut = openTasksCut(tasks, "UTC");
  expect([cut.items.length, cut.total]).toEqual([showMax, showMax + 5]);
});

test("each row carries its Task's date, and a repeating one also its rule, so a tick moves it to the next date", () => {
  const daily = untimed("2026-12-11", { repeat: "daily" });
  const { items } = openTasksCut([task("once", untimed("2026-12-10")), task("daily", daily), task("none", null)], "UTC");

  expect(items).toEqual([
    { type: "tasks", id: "once", title: "once", field: "day", due: untimed("2026-12-10") },
    { type: "tasks", id: "daily", title: "daily", field: "day", due: daily, rule: daily },
    { type: "tasks", id: "none", title: "none", field: "day", due: null },
  ]);
});

test("asks in the browser's zone", () => {
  expect(openTasksQuery("Asia/Jerusalem")).toBe("/api/tasks/open?timeZone=Asia%2FJerusalem");
});
