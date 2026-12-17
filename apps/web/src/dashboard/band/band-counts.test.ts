import { copy, type OpenReminder, type Option, type RemindersCut } from "@nextrole/shared";
import { expect, test } from "vitest";
import { activeCount, dueCount, firstName, greetingPart } from "./band-counts";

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
