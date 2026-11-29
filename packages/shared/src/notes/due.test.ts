import { expect, test } from "vitest";
import { showMax } from "../dashboard/show.js";
import type { OpenReminder } from "../notifications/facts.js";
import { remindersDue } from "./due.js";

const now = new Date("2026-11-29T12:00:00.000Z");
const hours = (n: number) => new Date(now.getTime() + n * 3_600_000).toISOString();
const reminder = (id: string, title: string, at: string, timed = true): OpenReminder => ({ id, title, at, timed, repeat: "never" });

test("due Reminders come oldest first, then by title, cut to the largest Show, counted in full, with the soonest one ahead as next", () => {
  const due = Array.from({ length: showMax + 2 }, (_, i) => reminder(`d${i}`, `Due ${String(i).padStart(2, "0")}`, hours(-(i + 1))));
  const tied = [reminder("b", "Bravo", hours(-100)), reminder("a", "Alpha", hours(-100))];
  const ahead = [reminder("later", "Later", hours(30), false), reminder("soon", "Soon", hours(2), false)];

  const answer = remindersDue([...ahead, ...due, ...tied], now);

  expect(answer.reminders.map((one) => one.title).slice(0, 3)).toEqual(["Alpha", "Bravo", `Due ${showMax + 1}`]);
  expect(answer.reminders).toHaveLength(showMax);
  expect(answer.total).toBe(showMax + 4);
  expect(answer.next).toBe(hours(2));
  expect(answer.upcoming).toEqual({ at: hours(2), timed: false });
});

test("one due right now is due, and with nothing ahead next is null", () => {
  expect(remindersDue([reminder("now", "Now", now.toISOString())], now)).toEqual({ reminders: [reminder("now", "Now", now.toISOString())], total: 1, next: null, upcoming: null });
});
