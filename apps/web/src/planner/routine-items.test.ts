import { type RoutineBlock, wallInstant } from "@nextrole/shared";
import { expect, test } from "vitest";
import { addStart, placedEdits, routineItems, weeklyHours } from "./routine-items";

const zone = "Asia/Jerusalem";
const week = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"];
const outreach: RoutineBlock = { id: "r1", name: "Outreach", color: null, start: "09:00", end: "10:00", days: [1, 3], remind: null, notes: null };
const late: RoutineBlock = { id: "r2", name: "Reading", color: null, start: "23:00", end: "00:30", days: [5], remind: null, notes: null };
const at = (day: string, clock: string) => wallInstant(day, Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3)), zone);

test("a Routine Block is drawn on each of its weekdays in the week, at its clock, and one over midnight ends the next day", () => {
  const items = routineItems([outreach, late], week, zone);
  expect(items.map(({ id, day, at: start, end }) => ({ id, day, start, end }))).toEqual([
    { id: "r1", day: "2026-12-14", start: at("2026-12-14", "09:00"), end: at("2026-12-14", "10:00") },
    { id: "r1", day: "2026-12-16", start: at("2026-12-16", "09:00"), end: at("2026-12-16", "10:00") },
    { id: "r2", day: "2026-12-18", start: at("2026-12-18", "23:00"), end: at("2026-12-19", "00:30") },
  ]);
});

test("a drop on another weekday swaps that one day and takes the new clock; a drop on a day it already has is refused", () => {
  const [monday] = routineItems([outreach], week, zone);
  if (!monday) throw new Error("no Monday piece");
  expect(placedEdits(outreach, monday, { start: at("2026-12-15", "11:00"), end: at("2026-12-15", "12:00") }, zone)).toEqual({ start: "11:00", end: "12:00", days: [2, 3] });
  expect(placedEdits(outreach, monday, { start: at("2026-12-14", "09:00"), end: at("2026-12-14", "10:30") }, zone)).toEqual({ end: "10:30" });
  expect(placedEdits(outreach, monday, { start: at("2026-12-16", "09:00"), end: at("2026-12-16", "10:00") }, zone)).toBe("taken");
});

test("a new Block on a day starts after that day's last Block, no later than an hour before Day Ends, else at Day Starts", () => {
  const hours = { from: 8 * 60, to: 20 * 60 };
  expect(addStart([outreach], "2026-12-14", hours)).toBe(10 * 60);
  expect(addStart([outreach], "2026-12-15", hours)).toBe(8 * 60);
  expect(addStart([late], "2026-12-18", hours)).toBe(19 * 60);
});

test("the week's hours add each Block's length on each of its days", () => {
  expect(weeklyHours([outreach, late])).toBe(3.5);
  expect(weeklyHours([])).toBe(0);
});
