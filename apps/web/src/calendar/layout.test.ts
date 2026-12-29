import { type DatedItem, daysAfter, wallInstant, zonedWall } from "@nextrole/shared";
import { expect, test } from "vitest";
import {
  chipCap,
  chipLanes,
  clickSpan,
  dayAt,
  dayTasks,
  grabOf,
  minutesAt,
  monthCells,
  monthOrder,
  cellPick,
  pieceKey,
  cellFit,
  dayOrder,
  moveTimes,
  shiftDays,
  headDays,
  nextHourSpan,
  type Placed,
  placeTimed,
  rangeSpan,
  resizeTimes,
  snapTo,
  spanOf,
  spanTimes,
} from "./layout";

const shortest = 30;

const daysFrom = (from: string, count = 7) => Array.from({ length: count }, (_, index) => daysAfter(from, index));

const block = (title: string, at: string, end: string | null): DatedItem => ({ type: "blocks", id: `b-${title}`, title, field: "start", day: at.slice(0, 10), at, end, color: null });

const chip = (title: string, at: string): DatedItem => ({ type: "interactions", id: `i-${title}`, title, field: "occurredAt", day: at.slice(0, 10), at, end: null, color: null });

const allDay = (title: string, day: string): DatedItem => ({ type: "applications", id: `a-${title}`, title, field: "deadline", day, at: null, end: null, color: null });

const shape = (placed: readonly Placed[] | undefined) => (placed ?? []).map(({ item, span, lane, lanes, continues }) => [item.title, span.top, span.bottom, lane, lanes, continues]);

const everySpan = (placed: ReadonlyMap<string, Placed[]>) => [...placed.values()].flat().map(({ span }) => span);

test("a timed item sits at its wall-clock minutes in the zone given, and every shown day has a list", () => {
  const days = daysFrom("2026-12-07");
  const items = [block("Outreach", "2026-12-07T09:00:00.000Z", "2026-12-07T10:00:00.000Z")];
  const utc = placeTimed(items, days, "UTC", shortest);
  expect([...utc.keys()]).toEqual(days);
  expect(shape(utc.get("2026-12-07"))).toEqual([["Outreach", 540, 600, 0, 1, false]]);
  expect(utc.get("2026-12-07")?.[0]?.span.day).toBe("2026-12-07");
  expect(days.slice(1).map((day) => utc.get(day))).toEqual(days.slice(1).map(() => []));
  expect(shape(placeTimed(items, days, "Asia/Jerusalem", shortest).get("2026-12-07"))).toEqual([["Outreach", 660, 720, 0, 1, false]]);
});

test("an item with no end is laid out at the shortest length, cut at the day's end", () => {
  const placed = placeTimed([chip("Call", "2026-12-07T10:00:00.000Z"), chip("Late", "2026-12-07T23:50:00.000Z")], daysFrom("2026-12-07"), "UTC", shortest);
  expect(shape(placed.get("2026-12-07"))).toEqual([
    ["Call", 600, 630, 0, 1, false],
    ["Late", 1430, 1440, 0, 1, false],
  ]);
  expect(shape(placed.get("2026-12-08"))).toEqual([]);
});

test("a Block from 23:00 to 01:00 is a piece on each day, the second marked as continuing", () => {
  const item = block("Night", "2026-12-07T23:00:00.000Z", "2026-12-08T01:00:00.000Z");
  const placed = placeTimed([item], daysFrom("2026-12-07"), "UTC", shortest);
  expect(shape(placed.get("2026-12-07"))).toEqual([["Night", 1380, 1440, 0, 1, false]]);
  expect(shape(placed.get("2026-12-08"))).toEqual([["Night", 0, 60, 0, 1, true]]);
  expect(placed.get("2026-12-08")?.[0]?.item).toBe(item);
});

test("an item at midnight starts at the top, and one ending at midnight leaves no empty piece on the next day", () => {
  const placed = placeTimed(
    [block("Early", "2026-12-08T00:00:00.000Z", "2026-12-08T01:00:00.000Z"), block("Evening", "2026-12-07T22:00:00.000Z", "2026-12-08T00:00:00.000Z")],
    daysFrom("2026-12-07"),
    "UTC",
    shortest,
  );
  expect(shape(placed.get("2026-12-07"))).toEqual([["Evening", 1320, 1440, 0, 1, false]]);
  expect(shape(placed.get("2026-12-08"))).toEqual([["Early", 0, 60, 0, 1, false]]);
});

test("an item from before the first shown day to after the last gives each shown day its part, continuing", () => {
  const days = daysFrom("2026-12-07", 3);
  const placed = placeTimed(
    [
      block("Trip", "2026-12-06T12:00:00.000Z", "2026-12-10T12:00:00.000Z"),
      block("Overnight", "2026-12-06T22:00:00.000Z", "2026-12-07T02:00:00.000Z"),
      block("Gone", "2026-12-05T10:00:00.000Z", "2026-12-06T10:00:00.000Z"),
      block("Later", "2026-12-10T10:00:00.000Z", "2026-12-11T10:00:00.000Z"),
    ],
    days,
    "UTC",
    shortest,
  );
  expect(shape(placed.get("2026-12-07"))).toEqual([
    ["Overnight", 0, 120, 0, 2, true],
    ["Trip", 0, 1440, 1, 2, true],
  ]);
  expect(shape(placed.get("2026-12-08"))).toEqual([["Trip", 0, 1440, 0, 1, true]]);
  expect(shape(placed.get("2026-12-09"))).toEqual([["Trip", 0, 1440, 0, 1, true]]);
  expect([...placed.keys()]).toEqual(days);
});

test("zero-length, backwards and unreadable times never throw and never give an empty or out-of-day span", () => {
  const placed = placeTimed(
    [
      block("Zero", "2026-12-07T10:00:00.000Z", "2026-12-07T10:00:00.000Z"),
      block("Backwards", "2026-12-07T12:00:00.000Z", "2026-12-07T11:00:00.000Z"),
      block("Unreadable end", "2026-12-07T14:00:00.000Z", "soon"),
      block("Unreadable start", "later", "2026-12-07T15:00:00.000Z"),
      block("Seconds", "2026-12-07T16:00:00.000Z", "2026-12-07T16:00:30.000Z"),
      chip("Last minute", "2026-12-07T23:59:00.000Z"),
    ],
    daysFrom("2026-12-07"),
    "UTC",
    shortest,
  );
  expect(shape(placed.get("2026-12-07"))).toEqual([
    ["Zero", 600, 630, 0, 1, false],
    ["Backwards", 720, 750, 0, 1, false],
    ["Unreadable end", 840, 870, 0, 1, false],
    ["Seconds", 960, 961, 0, 1, false],
    ["Last minute", 1439, 1440, 0, 1, false],
  ]);
  for (const span of everySpan(placed)) {
    expect(span.top).toBeGreaterThanOrEqual(0);
    expect(span.bottom).toBeGreaterThan(span.top);
    expect(span.bottom).toBeLessThanOrEqual(1440);
  }
});

test("overlapping items share the column in lanes per cluster, and touching items do not overlap", () => {
  const at = (time: string) => `2026-12-07T${time}:00.000Z`;
  const placed = placeTimed(
    [
      block("A", at("09:00"), at("10:00")),
      block("B", at("09:30"), at("10:30")),
      block("C", at("10:00"), at("11:00")),
      block("D", at("11:00"), at("12:00")),
      block("E", at("11:00"), at("11:30")),
      block("F", at("13:00"), at("16:00")),
      block("G", at("13:30"), at("14:00")),
      block("H", at("14:30"), at("15:00")),
      block("I", at("13:45"), at("14:45")),
      block("J", at("16:00"), at("17:00")),
    ],
    daysFrom("2026-12-07"),
    "UTC",
    shortest,
  );
  expect(shape(placed.get("2026-12-07"))).toEqual([
    ["A", 540, 600, 0, 2, false],
    ["B", 570, 630, 1, 2, false],
    ["C", 600, 660, 0, 2, false],
    ["D", 660, 720, 0, 2, false],
    ["E", 660, 690, 1, 2, false],
    ["F", 780, 960, 0, 3, false],
    ["G", 810, 840, 1, 3, false],
    ["I", 825, 885, 2, 3, false],
    ["H", 870, 900, 1, 3, false],
    ["J", 960, 1020, 0, 1, false],
  ]);
});

test("items are ordered by start, then title A to Z, whatever order they come in", () => {
  const items = [
    block("beta", "2026-12-07T10:00:00.000Z", "2026-12-07T11:00:00.000Z"),
    chip("Alpha", "2026-12-07T10:00:00.000Z"),
    block("Zed", "2026-12-07T09:00:00.000Z", "2026-12-07T09:30:00.000Z"),
    chip("Alpha", "2026-12-07T10:00:00.000Z"),
  ];
  const days = daysFrom("2026-12-07");
  const placed = placeTimed(items, days, "UTC", shortest);
  expect(shape(placed.get("2026-12-07"))).toEqual([
    ["Zed", 540, 570, 0, 1, false],
    ["Alpha", 600, 630, 0, 1, false],
    ["Alpha", 600, 630, 0, 1, false],
    ["beta", 600, 660, 0, 1, false],
  ]);
  expect(placeTimed(items.toReversed(), days, "UTC", shortest)).toEqual(placed);
  expect(items.map((item) => item.title)).toEqual(["beta", "Alpha", "Zed", "Alpha"]);
});

test("lanes go by drawn height: an item shorter than the shortest drawn length shares a lane only with what starts after its drawn end", () => {
  const days = daysFrom("2026-12-07");
  const lanesAfter = (first: DatedItem, minutes: number) => {
    const at = new Date(Date.parse("2026-12-07T10:15:00.000Z") + minutes * 60_000).toISOString();
    const next = block("Next", at, new Date(Date.parse(at) + 3_600_000).toISOString());
    return shape(placeTimed([first, next], days, "UTC", shortest).get("2026-12-07")).map(([title, , , lane, lanes]) => [title, lane, lanes]);
  };
  const sweep = block("Sweep", "2026-12-07T10:00:00.000Z", "2026-12-07T10:15:00.000Z");
  expect(lanesAfter(sweep, 0)).toEqual([
    ["Sweep", 0, 2],
    ["Next", 1, 2],
  ]);
  expect(lanesAfter(sweep, 5)).toEqual([
    ["Sweep", 0, 2],
    ["Next", 1, 2],
  ]);
  expect(lanesAfter(sweep, 15)).toEqual([
    ["Sweep", 0, 1],
    ["Next", 0, 1],
  ]);
  expect(shape(placeTimed([sweep], days, "UTC", shortest).get("2026-12-07"))).toEqual([["Sweep", 600, 615, 0, 1, false]]);
});

test("a drawn least longer than the shortest puts back-to-back items side by side and keeps their spans", () => {
  const days = daysFrom("2026-12-07");
  const items = [block("Log", "2026-12-07T19:00:00.000Z", "2026-12-07T19:30:00.000Z"), block("Walkthrough", "2026-12-07T19:30:00.000Z", "2026-12-07T20:00:00.000Z")];
  expect(shape(placeTimed(items, days, "UTC", shortest).get("2026-12-07"))).toEqual([
    ["Log", 1140, 1170, 0, 1, false],
    ["Walkthrough", 1170, 1200, 0, 1, false],
  ]);
  expect(shape(placeTimed(items, days, "UTC", shortest, shortest, 40).get("2026-12-07"))).toEqual([
    ["Log", 1140, 1170, 0, 2, false],
    ["Walkthrough", 1170, 1200, 1, 2, false],
  ]);
});

test("a one-line item takes no lane from a Block: it is a chip at its own time, items close in time stack down from the first, and the Block notes where its first chip starts", () => {
  const at = (time: string) => `2026-12-07T${time}:00.000Z`;
  const placed = placeTimed(
    [
      block("Applications", at("10:00"), at("12:00")),
      chip("Call", at("10:10")),
      chip("Ping", at("10:15")),
      chip("Mail", at("10:50")),
      chip("Fresh", at("11:40")),
      chip("Later", at("12:00")),
      chip("Before", at("09:40")),
    ],
    daysFrom("2026-12-07"),
    "UTC",
    shortest,
  ).get("2026-12-07");
  expect((placed ?? []).map(({ item, lane, lanes, pin, chipFrom }) => [item.title, lane, lanes, pin, chipFrom])).toEqual([
    ["Before", 0, 1, { top: 580, slot: 0 }, null],
    ["Applications", 0, 1, null, -20],
    ["Call", 0, 1, { top: 610, slot: 0 }, null],
    ["Ping", 0, 1, { top: 610, slot: 1 }, null],
    ["Mail", 0, 1, { top: 610, slot: 2 }, null],
    ["Fresh", 0, 1, { top: 700, slot: 0 }, null],
    ["Later", 0, 1, null, null],
  ]);
});

test("where hours are short a stacked chip takes more minutes, so a later item joins the stack below it instead of drawing over it", () => {
  const at = (time: string) => `2026-12-07T${time}:00.000Z`;
  const items = [block("Applications", at("10:00"), at("13:00")), chip("Call", at("10:00")), chip("Ping", at("10:05")), chip("Mail", at("11:00")), chip("Late", at("12:50"))];
  const pins = (chipMinutes?: number) =>
    (placeTimed(items, daysFrom("2026-12-07"), "UTC", shortest, chipMinutes).get("2026-12-07") ?? []).filter(({ pin }) => pin).map(({ item, pin }) => [item.title, pin]);
  expect(pins()).toEqual([
    ["Call", { top: 600, slot: 0 }],
    ["Ping", { top: 600, slot: 1 }],
    ["Mail", { top: 660, slot: 0 }],
    ["Late", { top: 770, slot: 0 }],
  ]);
  expect(pins(55)).toEqual([
    ["Call", { top: 600, slot: 0 }],
    ["Ping", { top: 600, slot: 1 }],
    ["Mail", { top: 600, slot: 2 }],
    ["Late", { top: 770, slot: 0 }],
  ]);
});

test("a one-line item meeting Blocks side by side is a chip on the one furthest along", () => {
  const at = (time: string) => `2026-12-07T${time}:00.000Z`;
  const placed = placeTimed([block("Left", at("10:00"), at("12:00")), block("Right", at("10:30"), at("11:30")), chip("Call", at("11:00"))], daysFrom("2026-12-07"), "UTC", shortest).get("2026-12-07");
  expect((placed ?? []).map(({ item, lane, lanes, pin, chipFrom }) => [item.title, lane, lanes, pin, chipFrom])).toEqual([
    ["Left", 0, 2, null, null],
    ["Right", 1, 2, null, 30],
    ["Call", 1, 2, { top: 660, slot: 0 }, null],
  ]);
});

test("where chips do not fit, an item over a Block goes to its day's head instead", () => {
  const at = (time: string) => `2026-12-07T${time}:00.000Z`;
  const items = [block("Applications", at("10:00"), at("12:00")), chip("Call", at("10:10")), chip("Alone", at("15:00"))];
  expect(headDays(items, daysFrom("2026-12-07"), "UTC").get("2026-12-07")?.chips).toEqual([]);
  expect(
    headDays(items, daysFrom("2026-12-07"), "UTC", true)
      .get("2026-12-07")
      ?.chips.map(({ title }) => title),
  ).toEqual(["Call"]);
});

test("a timed Task over a Block goes to its day's Tasks in the head, where chips do not fit", () => {
  const at = (time: string) => `2026-12-07T${time}:00.000Z`;
  const task: DatedItem = { type: "tasks", id: "t-Prep", title: "Prep", field: "day", day: "2026-12-07", at: at("10:20"), end: null, color: null };
  const head = headDays([block("Applications", at("10:00"), at("12:00")), task], daysFrom("2026-12-07"), "UTC", true).get("2026-12-07");
  expect(head?.tasks.map(({ title }) => title)).toEqual(["Prep"]);
  expect(head?.chips).toEqual([]);
});

test("a chip sits on the Block it starts in, and a Block below that it reaches makes room for it too", () => {
  const at = (time: string) => `2026-12-07T${time}:00.000Z`;
  const placed = placeTimed(
    [block("First", at("10:00"), at("10:30")), block("Second", at("10:30"), at("11:00")), chip("Late", at("10:25")), chip("Next", at("10:45"))],
    daysFrom("2026-12-07"),
    "UTC",
    shortest,
  ).get("2026-12-07");
  expect((placed ?? []).map(({ item, pin, chipFrom }) => [item.title, pin, chipFrom])).toEqual([
    ["First", null, 25],
    ["Late", { top: 625, slot: 0 }, null],
    ["Second", null, -5],
    ["Next", { top: 645, slot: 0 }, null],
  ]);
});

test("chips on Blocks side by side need room in their lane, not the whole column", () => {
  const at = (time: string) => `2026-12-07T${time}:00.000Z`;
  const days = daysFrom("2026-12-07");
  const alone = placeTimed([block("Left", at("10:00"), at("12:00")), chip("Call", at("11:00"))], days, "UTC", shortest);
  const sideBySide = placeTimed([block("Left", at("10:00"), at("12:00")), block("Right", at("10:30"), at("11:30")), chip("Call", at("11:00"))], days, "UTC", shortest);
  expect(chipLanes(alone)).toBeLessThanOrEqual(chipCap(200, 16));
  expect(chipLanes(sideBySide)).toBeGreaterThan(chipCap(200, 16));
});

test("day-only items are left to the all-day row", () => {
  const placed = placeTimed([allDay("Deadline", "2026-12-07")], daysFrom("2026-12-07"), "UTC", shortest);
  expect(everySpan(placed)).toEqual([]);
});

test("on New York's 23-hour day the missing hour stays empty and items keep their wall-clock places", () => {
  const placed = placeTimed(
    [
      block("Across the gap", "2026-03-08T06:30:00.000Z", "2026-03-08T07:30:00.000Z"),
      chip("After the gap", "2026-03-08T07:00:00.000Z"),
      block("Whole day", "2026-03-08T05:00:00.000Z", "2026-03-09T04:00:00.000Z"),
    ],
    daysFrom("2026-03-08"),
    "America/New_York",
    shortest,
  );
  expect(shape(placed.get("2026-03-08"))).toEqual([
    ["Whole day", 0, 1440, 0, 2, false],
    ["Across the gap", 90, 210, 1, 2, false],
    ["After the gap", 180, 210, 1, 2, false],
  ]);
  expect(shape(placed.get("2026-03-09"))).toEqual([]);
});

test("on New York's 25-hour day both copies of the repeated hour share one band in lanes", () => {
  const placed = placeTimed(
    [
      block("First", "2026-11-01T05:30:00.000Z", "2026-11-01T06:00:00.000Z"),
      block("Second", "2026-11-01T06:30:00.000Z", "2026-11-01T07:00:00.000Z"),
      block("Whole day", "2026-11-01T04:00:00.000Z", "2026-11-02T05:00:00.000Z"),
    ],
    daysFrom("2026-10-26"),
    "America/New_York",
    shortest,
  );
  expect(shape(placed.get("2026-11-01"))).toEqual([
    ["Whole day", 0, 1440, 0, 3, false],
    ["First", 90, 120, 1, 3, false],
    ["Second", 90, 120, 2, 3, false],
  ]);
  expect(shape(placed.get("2026-10-31"))).toEqual([]);
});

test("a Europe/Berlin week places items by Berlin's wall clock, across its spring-forward night", () => {
  const items = [chip("Monday early", "2026-03-22T23:30:00.000Z"), block("Short night", "2026-03-28T23:30:00.000Z", "2026-03-29T01:30:00.000Z")];
  const days = daysFrom("2026-03-23");
  const berlin = placeTimed(items, days, "Europe/Berlin", shortest);
  expect(shape(berlin.get("2026-03-23"))).toEqual([["Monday early", 30, 60, 0, 1, false]]);
  expect(shape(berlin.get("2026-03-29"))).toEqual([["Short night", 30, 210, 0, 1, false]]);
  const utc = placeTimed(items, days, "UTC", shortest);
  expect(shape(utc.get("2026-03-23"))).toEqual([]);
  expect(shape(utc.get("2026-03-28"))).toEqual([["Short night", 1410, 1440, 0, 1, false]]);
  expect(shape(utc.get("2026-03-29"))).toEqual([["Short night", 0, 90, 0, 1, true]]);
});

test("an Asia/Jerusalem week places items by Jerusalem's wall clock, over midnight and both clock changes", () => {
  const winter = placeTimed([block("Late", "2026-12-07T21:30:00.000Z", "2026-12-07T23:00:00.000Z")], daysFrom("2026-12-06"), "Asia/Jerusalem", shortest);
  expect(shape(winter.get("2026-12-07"))).toEqual([["Late", 1410, 1440, 0, 1, false]]);
  expect(shape(winter.get("2026-12-08"))).toEqual([["Late", 0, 60, 0, 1, true]]);

  const spring = placeTimed([block("Gap", "2026-03-26T23:30:00.000Z", "2026-03-27T00:30:00.000Z")], daysFrom("2026-03-22"), "Asia/Jerusalem", shortest);
  expect(shape(spring.get("2026-03-27"))).toEqual([["Gap", 90, 210, 0, 1, false]]);

  const autumn = placeTimed([block("Repeat", "2026-10-24T22:30:00.000Z", "2026-10-24T23:30:00.000Z")], daysFrom("2026-10-25"), "Asia/Jerusalem", shortest);
  expect(shape(autumn.get("2026-10-25"))).toEqual([["Repeat", 90, 150, 0, 1, false]]);
});

const task = (title: string, day: string, at: string | null, more: Partial<DatedItem> = {}): DatedItem => ({
  type: "tasks",
  id: `t-${title}`,
  title,
  field: "day",
  day,
  at,
  end: null,
  color: null,
  allDay: true,
  ...more,
});

test("the head lists each shown day's all-day items A to Z, Tasks apart from the rest, and leaves out timed items and days not shown", () => {
  const days = daysFrom("2026-12-07");
  const head = headDays(
    [
      allDay("Echo", "2026-12-07"),
      allDay("delta", "2026-12-07"),
      allDay("Charlie", "2026-12-07"),
      allDay("bravo", "2026-12-07"),
      allDay("Alpha", "2026-12-07"),
      allDay("Solo", "2026-12-08"),
      task("Pack", "2026-12-08", null),
      allDay("Outside", "2026-12-14"),
      chip("Timed", "2026-12-08T10:00:00.000Z"),
    ],
    days,
    "UTC",
  );
  expect([...head.keys()]).toEqual(days);
  expect(head.get("2026-12-07")?.chips.map((item) => item.title)).toEqual(["Alpha", "bravo", "Charlie", "delta", "Echo"]);
  expect(head.get("2026-12-08")?.chips.map((item) => item.title)).toEqual(["Solo"]);
  expect(head.get("2026-12-08")?.tasks.map((item) => item.title)).toEqual(["Pack"]);
  expect(head.get("2026-12-13")).toEqual({ chips: [], tasks: [] });
});

test("a Task with a time sits in the hour grid at its time as a one-line item; the head keeps the Tasks with no time, in the To Do order with done ones last", () => {
  const days = daysFrom("2026-12-07");
  const items = [
    task("Done", "2026-12-09", null, { done: true }),
    task("Evening", "2026-12-09", "2026-12-09T18:00:00.000Z"),
    allDay("Deadline", "2026-12-09"),
    task("Untimed", "2026-12-09", null),
    task("Morning", "2026-12-09", "2026-12-09T08:00:00.000Z"),
    chip("Call", "2026-12-09T10:00:00.000Z"),
  ];
  const head = headDays(items, days, "UTC").get("2026-12-09");

  expect(head?.tasks.map((item) => item.title)).toEqual(["Untimed", "Done"]);
  expect(head?.chips.map((item) => item.title)).toEqual(["Deadline"]);
  expect(shape(placeTimed(items, days, "UTC", shortest).get("2026-12-09"))).toEqual([
    ["Morning", 480, 510, 0, 1, false],
    ["Call", 600, 630, 0, 1, false],
    ["Evening", 1080, 1110, 0, 1, false],
  ]);
  expect(
    dayTasks(items, days, "UTC")
      .get("2026-12-09")
      ?.map((item) => item.title),
  ).toEqual(["Untimed", "Morning", "Evening", "Done"]);
});

test("minutes snap to the nearest step of 5, 10, 15 or 30", () => {
  expect([snapTo(607, 5), snapTo(608, 5)]).toEqual([605, 610]);
  expect([snapTo(604, 10), snapTo(605, 10)]).toEqual([600, 610]);
  expect([snapTo(607, 15), snapTo(608, 15)]).toEqual([600, 615]);
  expect([snapTo(614, 30), snapTo(615, 30)]).toEqual([600, 630]);
});

test("a pointer's height is minutes into the day, inside 0 to 24:00", () => {
  expect(minutesAt(450, 50)).toBe(540);
  expect(minutesAt(475, 50)).toBe(570);
  expect(minutesAt(-20, 50)).toBe(0);
  expect(minutesAt(50 * 25, 50)).toBe(1440);
  expect(minutesAt(100, 0)).toBe(0);
});

test("a pointer's x is the index of the day under it, inside the shown days", () => {
  expect([0, 99.9, 100, 699, -5, 900].map((x) => dayAt(x, 700, 7))).toEqual([0, 0, 1, 6, 0, 6]);
  expect(dayAt(50, 0, 7)).toBe(0);
});

test("a click drafts an hour from its time floored to the step, cut at the day's end", () => {
  expect(clickSpan("2026-12-07", 607, 15)).toEqual({ day: "2026-12-07", top: 600, bottom: 660 });
  expect(clickSpan("2026-12-07", 607, 5)).toEqual({ day: "2026-12-07", top: 605, bottom: 665 });
  expect(clickSpan("2026-12-07", 1410, 15)).toEqual({ day: "2026-12-07", top: 1410, bottom: 1440 });
  expect(clickSpan("2026-12-07", 1439, 30)).toEqual({ day: "2026-12-07", top: 1410, bottom: 1440 });
  expect(clickSpan("2026-12-07", 1440, 15)).toEqual({ day: "2026-12-07", top: 1425, bottom: 1440 });
});

const utc = (day: string, from: number, to: number) => spanTimes({ day, top: from, bottom: to }, "UTC");

test("a move keeps the length, snaps the start and stays inside the day it lands on", () => {
  const hour = utc("2026-12-07", 600, 660);
  expect(moveTimes(hour, "2026-12-09", 727, 15, "UTC").span).toEqual({ day: "2026-12-09", top: 720, bottom: 780 });
  expect(moveTimes(hour, "2026-12-07", 1430, 15, "UTC").span).toEqual({ day: "2026-12-07", top: 1380, bottom: 1440 });
  expect(moveTimes(hour, "2026-12-07", -40, 15, "UTC").span).toEqual({ day: "2026-12-07", top: 0, bottom: 60 });
  expect(moveTimes(utc("2026-12-07", 600, 607), "2026-12-07", 700, 15, "UTC").span).toEqual({ day: "2026-12-07", top: 705, bottom: 712 });
  expect(moveTimes(utc("2026-12-07", 0, 1440), "2026-12-08", 300, 15, "UTC").span).toEqual({ day: "2026-12-08", top: 0, bottom: 1440 });
  const empty = { start: "2026-12-07T10:00:00.000Z", end: "2026-12-07T10:00:00.000Z" };
  expect(moveTimes(empty, "2026-12-07", 600, 15, "UTC").span).toEqual({ day: "2026-12-07", top: 600, bottom: 615 });
});

test("a move to another day keeps the wall time across a clock change, and the length", () => {
  const zone = "America/New_York";
  const times = { start: "2027-03-12T14:00:00.000Z", end: "2027-03-12T15:30:00.000Z" };
  const moved = moveTimes(times, "2027-03-15", zonedWall(times.start, zone).minutes, 1, zone).times;
  expect(moved).toEqual({ start: "2027-03-15T13:00:00.000Z", end: "2027-03-15T14:30:00.000Z" });
  const odd = { start: "2027-03-12T14:07:00.000Z", end: "2027-03-12T14:52:00.000Z" };
  expect(moveTimes(odd, "2027-03-15", zonedWall(odd.start, zone).minutes, 1, zone).times).toEqual({ start: "2027-03-15T13:07:00.000Z", end: "2027-03-15T13:52:00.000Z" });
});

test("a Month move shifts the start and end by whole days, so overnight and multi-day Blocks keep their wall times and length", () => {
  expect(shiftDays({ start: "2026-12-07T22:00:00.000Z", end: "2026-12-08T01:30:00.000Z" }, 3, "UTC")).toEqual({ start: "2026-12-10T22:00:00.000Z", end: "2026-12-11T01:30:00.000Z" });
  expect(shiftDays({ start: "2026-12-07T09:00:00.000Z", end: "2026-12-09T09:00:00.000Z" }, -2, "UTC")).toEqual({ start: "2026-12-05T09:00:00.000Z", end: "2026-12-07T09:00:00.000Z" });
  const zone = "America/New_York";
  expect(shiftDays({ start: "2027-03-12T14:00:00.000Z", end: "2027-03-12T15:30:00.000Z" }, 3, zone)).toEqual({ start: "2027-03-15T13:00:00.000Z", end: "2027-03-15T14:30:00.000Z" });
  expect(shiftDays({ start: "2027-03-13T07:30:00.000Z", end: "2027-03-13T08:30:00.000Z" }, 1, zone)).toEqual({ start: wallInstant("2027-03-14", 150, zone), end: "2027-03-14T08:30:00.000Z" });
});

test("a resize keeps the start, snaps the end and never ends at or before the start or after the day", () => {
  const hour = utc("2026-12-07", 600, 660);
  const piece = { day: "2026-12-07", top: 600, bottom: 660 };
  expect(resizeTimes(hour, piece, 727, 15, "UTC").span).toEqual({ day: "2026-12-07", top: 600, bottom: 720 });
  expect(resizeTimes(hour, piece, 590, 15, "UTC").span).toEqual({ day: "2026-12-07", top: 600, bottom: 615 });
  expect(resizeTimes(hour, piece, 600, 30, "UTC").span).toEqual({ day: "2026-12-07", top: 600, bottom: 630 });
  expect(resizeTimes(hour, piece, 1500, 15, "UTC").span).toEqual({ day: "2026-12-07", top: 600, bottom: 1440 });
  expect(resizeTimes(utc("2026-12-07", 1430, 1440), { day: "2026-12-07", top: 1430, bottom: 1440 }, 1300, 15, "UTC").span).toEqual({ day: "2026-12-07", top: 1430, bottom: 1440 });
});

test("New Block drafts an hour from the next whole hour, and after 23:00 the last hour of the day", () => {
  expect(nextHourSpan("2026-12-07", 800)).toEqual({ day: "2026-12-07", top: 840, bottom: 900 });
  expect(nextHourSpan("2026-12-07", 780)).toEqual({ day: "2026-12-07", top: 840, bottom: 900 });
  expect(nextHourSpan("2026-12-07", 1379)).toEqual({ day: "2026-12-07", top: 1380, bottom: 1440 });
  expect(nextHourSpan("2026-12-07", 1380)).toEqual({ day: "2026-12-07", top: 1380, bottom: 1440 });
  expect(nextHourSpan("2026-12-07", 1439)).toEqual({ day: "2026-12-07", top: 1380, bottom: 1440 });
});

test("a Block's span counts its end from the start day's midnight, past 24:00 when it ends on a later day", () => {
  expect(spanOf(utc("2026-12-07", 540, 600), "UTC")).toEqual({ day: "2026-12-07", top: 540, bottom: 600 });
  expect(spanOf(utc("2026-12-07", 1320, 1440), "UTC")).toEqual({ day: "2026-12-07", top: 1320, bottom: 1440 });
  expect(spanOf({ start: "2026-12-07T21:00:00.000Z", end: "2026-12-07T23:30:00.000Z" }, "Asia/Jerusalem")).toEqual({ day: "2026-12-07", top: 1380, bottom: 1530 });
  expect(spanOf(utc("2026-12-07", 600, 3000), "UTC")).toEqual({ day: "2026-12-07", top: 600, bottom: 3000 });
});

test("a span is a Block's start and end in the zone, and one falling into a skipped hour still ends after it starts", () => {
  expect(spanTimes({ day: "2026-12-07", top: 600, bottom: 660 }, "Asia/Jerusalem")).toEqual({ start: "2026-12-07T08:00:00.000Z", end: "2026-12-07T09:00:00.000Z" });
  expect(spanTimes({ day: "2026-12-07", top: 1380, bottom: 1440 }, "Asia/Jerusalem")).toEqual({ start: "2026-12-07T21:00:00.000Z", end: "2026-12-07T22:00:00.000Z" });
  expect(spanTimes({ day: "2026-03-08", top: 90, bottom: 150 }, "America/New_York")).toEqual({ start: "2026-03-08T06:30:00.000Z", end: "2026-03-08T07:30:00.000Z" });
  expect(spanTimes({ day: "2026-03-08", top: 120, bottom: 180 }, "America/New_York")).toEqual({ start: "2026-03-08T07:00:00.000Z", end: "2026-03-08T08:00:00.000Z" });
  expect(spanTimes({ day: "2026-03-08", top: 150, bottom: 180 }, "America/New_York")).toEqual({ start: "2026-03-08T07:30:00.000Z", end: "2026-03-08T08:00:00.000Z" });
  expect(spanTimes({ day: "2026-11-01", top: 90, bottom: 120 }, "America/New_York")).toEqual({ start: "2026-11-01T05:30:00.000Z", end: "2026-11-01T07:00:00.000Z" });
});

test("only the piece holding a Block's end is marked as ending, also for one ending at midnight or after the shown days", () => {
  const days = daysFrom("2026-12-07");
  const ends = (item: DatedItem) => [...placeTimed([item], days, "UTC", shortest).values()].flat().map(({ span, ends }) => [span.day, ends]);
  expect(ends(block("Same", "2026-12-07T09:00:00.000Z", "2026-12-07T10:00:00.000Z"))).toEqual([["2026-12-07", true]]);
  expect(ends(block("Night", "2026-12-07T23:00:00.000Z", "2026-12-08T01:00:00.000Z"))).toEqual([
    ["2026-12-07", false],
    ["2026-12-08", true],
  ]);
  expect(ends(block("Midnight", "2026-12-07T22:00:00.000Z", "2026-12-08T00:00:00.000Z"))).toEqual([["2026-12-07", true]]);
  expect(ends(block("Long", "2026-12-13T22:00:00.000Z", "2026-12-14T02:00:00.000Z"))).toEqual([["2026-12-13", false]]);
});

test("a drag on an empty slot drafts from the pressed slot to the pointer, either way, at least one step, inside the day", () => {
  expect(rangeSpan("2026-12-07", 607, 700, 15)).toEqual({ day: "2026-12-07", top: 600, bottom: 705 });
  expect(rangeSpan("2026-12-07", 607, 610, 15)).toEqual({ day: "2026-12-07", top: 600, bottom: 615 });
  expect(rangeSpan("2026-12-07", 607, 520, 15)).toEqual({ day: "2026-12-07", top: 525, bottom: 615 });
  expect(rangeSpan("2026-12-07", 607, 0, 30)).toEqual({ day: "2026-12-07", top: 0, bottom: 630 });
  expect(rangeSpan("2026-12-07", 1440, 1440, 15)).toEqual({ day: "2026-12-07", top: 1425, bottom: 1440 });
});

test("a grab is the pointer's minutes from the Block's start, counted across midnight", () => {
  expect(grabOf({ day: "2026-12-07", minutes: 540 }, "2026-12-07", 570)).toBe(30);
  expect(grabOf({ day: "2026-12-07", minutes: 1380 }, "2026-12-08", 30)).toBe(90);
});

test("a moved Block keeps its length in real minutes, across a clock change, where its span is the wall clock it will land on, and from over midnight into one day", () => {
  const zone = "America/New_York";
  const night = { start: "2026-11-01T04:00:00.000Z", end: "2026-11-01T09:00:00.000Z" };
  expect(moveTimes(night, "2026-11-02", 547, 15, zone)).toEqual({ span: { day: "2026-11-02", top: 540, bottom: 840 }, times: { start: "2026-11-02T14:00:00.000Z", end: "2026-11-02T19:00:00.000Z" } });
  const spring = { start: "2026-03-07T06:00:00.000Z", end: "2026-03-07T10:00:00.000Z" };
  expect(moveTimes(spring, "2026-03-08", 0, 15, zone)).toEqual({ span: { day: "2026-03-08", top: 0, bottom: 300 }, times: { start: "2026-03-08T05:00:00.000Z", end: "2026-03-08T09:00:00.000Z" } });
  expect(moveTimes(spring, "2026-11-01", 0, 15, zone)).toEqual({ span: { day: "2026-11-01", top: 0, bottom: 180 }, times: { start: "2026-11-01T04:00:00.000Z", end: "2026-11-01T08:00:00.000Z" } });
  const late = { start: "2026-12-07T23:00:00.000Z", end: "2026-12-08T01:00:00.000Z" };
  expect(moveTimes(late, "2026-12-09", 600, 15, "UTC")).toEqual({ span: { day: "2026-12-09", top: 600, bottom: 720 }, times: { start: "2026-12-09T10:00:00.000Z", end: "2026-12-09T12:00:00.000Z" } });
  expect(moveTimes(late, "2026-12-08", -30, 15, "UTC").times).toEqual({ start: "2026-12-08T00:00:00.000Z", end: "2026-12-08T02:00:00.000Z" });
  expect(moveTimes(late, "2026-12-08", 1400, 15, "UTC").times).toEqual({ start: "2026-12-08T22:00:00.000Z", end: "2026-12-09T00:00:00.000Z" });
});

test("a resized Block keeps its start and gets an end on the piece's day, always after the start", () => {
  const times = { start: "2026-12-07T09:00:00.000Z", end: "2026-12-07T10:00:00.000Z" };
  const piece = { day: "2026-12-07", top: 540, bottom: 600 };
  expect(resizeTimes(times, piece, 652, 15, "UTC")).toEqual({ span: { day: "2026-12-07", top: 540, bottom: 645 }, times: { start: times.start, end: "2026-12-07T10:45:00.000Z" } });
  expect(resizeTimes(times, piece, 500, 15, "UTC").times.end).toBe("2026-12-07T09:15:00.000Z");
  const night = { start: "2026-12-07T23:00:00.000Z", end: "2026-12-08T01:00:00.000Z" };
  expect(resizeTimes(night, { day: "2026-12-08", top: 0, bottom: 60 }, 95, 15, "UTC").times).toEqual({ start: night.start, end: "2026-12-08T01:30:00.000Z" });
  const gap = { start: "2026-03-08T06:30:00.000Z", end: "2026-03-08T06:45:00.000Z" };
  expect(resizeTimes(gap, { day: "2026-03-08", top: 90, bottom: 105 }, 150, 15, "America/New_York").times.end).toBe("2026-03-08T07:30:00.000Z");
});

test("a day orders untimed items first, then by time, then by title, with done ones last", () => {
  const done = { ...allDay("Sent", "2026-12-08"), done: true as const };
  const items = [chip("Late", "2026-12-08T15:00:00.000Z"), done, chip("Early", "2026-12-08T09:00:00.000Z"), allDay("Rent", "2026-12-08"), allDay("Bills", "2026-12-08")];

  expect(items.toSorted(dayOrder).map((item) => item.title)).toEqual(["Bills", "Rent", "Early", "Late", "Sent"]);
});

test("a month cell orders timed items first by time, then untimed ones, with done ones last", () => {
  const done = { ...chip("Sent", "2026-12-08T08:00:00.000Z"), done: true as const };
  const items = [allDay("Rent", "2026-12-08"), done, chip("Late", "2026-12-08T15:00:00.000Z"), allDay("Bills", "2026-12-08"), chip("Early", "2026-12-08T09:00:00.000Z")];

  expect(items.toSorted(monthOrder).map((item) => item.title)).toEqual(["Early", "Late", "Bills", "Rent", "Sent"]);
});

test("a cell keeps the open or just-moved item among the shown rows, in order, and leaves the rest to more", () => {
  const items = ["A", "B", "C", "D", "E"].map((title, index) => chip(title, `2026-12-08T0${index + 1}:00:00.000Z`));
  const keys = (picked: readonly DatedItem[]) => picked.map((item) => item.title);
  expect(keys(cellPick(items, 3, new Set()).shown)).toEqual(["A", "B"]);
  expect(keys(cellPick(items, 3, new Set([pieceKey(items[3] as DatedItem)])).shown)).toEqual(["A", "D"]);
  expect(cellPick(items, 3, new Set([pieceKey(items[3] as DatedItem)])).more).toBe(3);
  expect(keys(cellPick(items, 0, new Set()).shown)).toHaveLength(5);
});

test("a month cell lists the items starting that day; a Block carried in from before the grid stays out", () => {
  const days = daysFrom("2026-11-30", 35);
  const night = block("Night", "2026-11-29T22:00:00.000Z", "2026-11-30T02:00:00.000Z");
  const cells = monthCells([{ ...night, day: "2026-11-30" }, chip("Call", "2026-12-08T10:00:00.000Z"), allDay("Rent", "2026-12-08"), allDay("Far", "2027-02-01")], days, "UTC");

  expect(cells.get("2026-11-30")).toEqual([]);
  expect(cells.get("2026-12-08")?.map((item) => item.title)).toEqual(["Call", "Rent"]);
  expect(cells.has("2027-02-01")).toBe(false);
  expect(cells.size).toBe(35);
});

test("a cell shows every item that fits, else one row fewer and the rest as more; unmeasured it shows all", () => {
  expect(cellFit(3, 3)).toEqual({ shown: 3, more: 0 });
  expect(cellFit(4, 3)).toEqual({ shown: 2, more: 2 });
  expect(cellFit(2, 1)).toEqual({ shown: 0, more: 2 });
  expect(cellFit(0, 2)).toEqual({ shown: 0, more: 0 });
  expect(cellFit(9, 0)).toEqual({ shown: 9, more: 0 });
});
