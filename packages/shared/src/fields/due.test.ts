import { describe, expect, test } from "vitest";
import { taskType } from "../entities/tasks.js";
import { resolveEntityType } from "./custom-fields.js";
import { emptyEntityValues, type EntityRecord } from "./entity-values.js";
import { starterViews } from "../lists/built-in-views.js";
import { applyListState } from "../lists/apply.js";
import { listFieldsOf } from "../lists/fields.js";
import { dueGroup, dueKey } from "./due.js";

describe("which group a due day falls in", () => {
  const today = "2026-12-11";

  test("a day before today is overdue, today is today, later is upcoming", () => {
    expect(dueGroup("2026-12-10", false, today)).toBe("overdue");
    expect(dueGroup("2026-12-11", false, today)).toBe("today");
    expect(dueGroup("2026-12-12", false, today)).toBe("upcoming");
  });

  test("a time already past today is still today, and yesterday's time is overdue", () => {
    expect(dueGroup("2026-12-11T05:00:00.000Z", false, today, "Asia/Jerusalem")).toBe("today");
    expect(dueGroup("2026-12-10T21:30:00.000Z", false, today, "Asia/Jerusalem")).toBe("overdue");
    expect(dueGroup("2026-12-11T05:00:00.000Z", false, today, "America/Los_Angeles")).toBe("overdue");
  });

  test("no day is none, and done wins over any day", () => {
    expect(dueGroup(null, false, today)).toBe("none");
    expect(dueGroup("2026-12-01", true, today)).toBe("done");
    expect(dueGroup(null, true, today)).toBe("done");
  });
});

describe("the To do order", () => {
  const sorted = (whens: Record<string, { at: string; timed: boolean }>, timeZone: string) =>
    Object.entries(whens)
      .toSorted(([, a], [, b]) => (dueKey(a, timeZone) ?? 0) - (dueKey(b, timeZone) ?? 0))
      .map(([name]) => name);

  test("keys by the local day, so a time near midnight stays on its own day", () => {
    const whens = {
      dayOn11: { at: "2026-12-11T00:00:00.000Z", timed: false },
      utcLateOn10: { at: "2026-12-10T22:30:00.000Z", timed: true },
      utcMorningOn11: { at: "2026-12-11T07:30:00.000Z", timed: true },
      dayOn10: { at: "2026-12-10T00:00:00.000Z", timed: false },
    };
    expect(sorted(whens, "Asia/Jerusalem")).toEqual(["dayOn10", "dayOn11", "utcLateOn10", "utcMorningOn11"]);
    expect(sorted(whens, "America/Los_Angeles")).toEqual(["dayOn10", "utcLateOn10", "utcMorningOn11", "dayOn11"]);
  });

  test("on one day, no time comes before a time, and times go in order", () => {
    const whens = {
      evening: { at: "2026-12-11T18:00:00.000Z", timed: true },
      morning: { at: "2026-12-11T07:00:00.000Z", timed: true },
      allDay: { at: "2026-12-11T00:00:00.000Z", timed: false },
    };
    expect(sorted(whens, "UTC")).toEqual(["allDay", "morning", "evening"]);
  });

  test("the To Do view lists overdue, today with no time, today by time, later, then no day", () => {
    const type = resolveEntityType(taskType, []);
    const view = starterViews.find((one) => one.entityType === "tasks");
    if (!view) throw new Error("No To Do view.");
    const task = (title: string, day: { at: string; timed: boolean } | null, state = "open"): EntityRecord => ({
      id: title,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
      archivedAt: null,
      values: { ...emptyEntityValues(taskType), title, state, day: day && { ...day, repeat: "never", days: [], anchor: null } },
    });
    const records = [
      task("No day", null),
      task("Next week", { at: "2026-12-18T00:00:00.000Z", timed: false }),
      task("Today 9 PM", { at: "2026-12-11T19:00:00.000Z", timed: true }),
      task("Today", { at: "2026-12-11T00:00:00.000Z", timed: false }),
      task("Today 8 AM", { at: "2026-12-11T06:00:00.000Z", timed: true }),
      task("Last night", { at: "2026-12-10T20:30:00.000Z", timed: true }),
      task("Done", { at: "2026-12-09T00:00:00.000Z", timed: false }, "done"),
      task("Three days ago", { at: "2026-12-08T00:00:00.000Z", timed: false }),
    ];
    const context = { options: () => [], linked: () => [], timeZone: "Asia/Jerusalem" };
    const shown = applyListState(records, view.state, listFieldsOf(type), context, "2026-12-11").records.map((record) => record.id);
    expect(shown).toEqual(["Three days ago", "Last night", "Today", "Today 8 AM", "Today 9 PM", "Next week", "No day"]);
  });

  test("on the same day, and among no day, the one made first comes first", () => {
    const type = resolveEntityType(taskType, []);
    const view = starterViews.find((one) => one.entityType === "tasks");
    if (!view) throw new Error("No To Do view.");
    const task = (title: string, createdAt: string, day: string | null): EntityRecord => ({
      id: `id-${title}`,
      createdAt,
      updatedAt: createdAt,
      archivedAt: null,
      values: { ...emptyEntityValues(taskType), title, state: "open", day: day && { at: day, timed: false, repeat: "never", days: [], anchor: null } },
    });
    const records = [
      task("Apples", "2026-12-03T00:00:00.000Z", null),
      task("Zebra", "2026-12-01T00:00:00.000Z", null),
      task("Mango", "2026-12-02T00:00:00.000Z", null),
      task("Bread", "2026-12-05T00:00:00.000Z", "2026-12-11T00:00:00.000Z"),
      task("Yarn", "2026-12-04T00:00:00.000Z", "2026-12-11T00:00:00.000Z"),
    ];
    const context = { options: () => [], linked: () => [], timeZone: "UTC" };
    const shown = applyListState(records, view.state, listFieldsOf(type), context, "2026-12-11").records.map((record) => record.values.title);
    expect(shown).toEqual(["Yarn", "Bread", "Zebra", "Mango", "Apples"]);
  });
});
