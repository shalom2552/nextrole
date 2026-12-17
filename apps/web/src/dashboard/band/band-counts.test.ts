import { copy, type DatedItem, type OpenReminder, type Option, type RemindersCut } from "@nextrole/shared";
import { expect, test } from "vitest";
import { activeCount, dueCount, firstName, greetingPart, nextToday } from "./band-counts";

const words = copy.dashboard.band;

const cut = (days: readonly string[], total = days.length): RemindersCut => ({
  reminders: days.map((day, at) => ({ id: `r${at}`, title: `Reminder ${at}`, at: `${day}T09:00:00` }) as OpenReminder),
  total,
});

test("the time of day turns at five in the morning, at noon and at six in the evening", () => {
  expect([0, 4, 5, 11, 12, 17, 18, 23].map(greetingPart)).toEqual(["evening", "evening", "morning", "morning", "afternoon", "afternoon", "evening", "evening"]);
});

test("the greeting names the first word of the Full Name, and with no name it is a plain greeting", () => {
  expect(words.greeting(greetingPart(9), firstName("  Alex  Morgan "))).toBe("Good morning, Alex");
  expect(words.greeting(greetingPart(20), firstName(""))).toBe("Good evening");
  expect(words.greeting(greetingPart(14), firstName(null))).toBe("Good afternoon");
});

test("due counts follow-ups due and Reminders due by today, and 20+ when every Reminder in a full cut is due", () => {
  expect(dueCount(cut(["2026-12-03", "2026-12-04", "2026-12-05"]), "2026-12-04", 3)).toBe("5");
  expect(dueCount(cut([]), "2026-12-04", 0)).toBe("0");
  expect(
    dueCount(
      cut(
        Array.from({ length: 20 }, () => "2026-12-01"),
        25,
      ),
      "2026-12-04",
      0,
    ),
  ).toBe("20+");
  expect(
    dueCount(
      cut(
        Array.from({ length: 20 }, () => "2026-12-01"),
        20,
      ),
      "2026-12-04",
      2,
    ),
  ).toBe("22");
  expect(dueCount(cut([...Array.from({ length: 19 }, () => "2026-12-01"), "2026-12-09"], 25), "2026-12-04", 0)).toBe("19");
});

test("active applications leave out closed Stages", () => {
  const stage = (id: string, category: string): Option => ({ id, name: id, position: 0, color: "gray", extras: { category } });
  const stages = [stage("applied", "open"), stage("offer", "won"), stage("rejected", "lost")];
  expect(activeCount(stages, { applied: { applications: 4, needing: 0 }, offer: { applications: 1, needing: 0 }, rejected: { applications: 9, needing: 0 } })).toBe(4);
});

test("the next thing is the earliest timed item still ahead today; started, done, untimed and other days' items are skipped", () => {
  const today = "2026-12-18";
  const item = (id: string, at: string | null, more: Partial<DatedItem> = {}): DatedItem => ({ type: "blocks", id, title: id, field: "start", day: today, at, end: null, color: null, ...more });
  const now = Date.parse(`${today}T12:00:00.000Z`);
  const items = [
    item("started", `${today}T11:00:00.000Z`),
    item("untimed", null),
    item("done", `${today}T12:30:00.000Z`, { type: "tasks", done: true }),
    item("later", `${today}T16:00:00.000Z`),
    item("next", `${today}T13:00:00.000Z`),
    item("tomorrow", "2026-12-19T09:00:00.000Z", { day: "2026-12-19" }),
  ];
  expect(nextToday(items, today, now)?.item.id).toBe("next");
  expect(nextToday(items.slice(0, 3), today, now)).toBeUndefined();
});
