import { type DatedItem, daysAfter } from "@nextrole/shared";
import { render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { WithQueries } from "../test-queries";
import { Calendar, type CalendarProps } from "./Calendar";

const days = Array.from({ length: 7 }, (_, index) => daysAfter("2026-12-07", index));
const block = (id: string, start: string, end: string): DatedItem => ({ type: "blocks", id, title: id, field: "start", day: start.slice(0, 10), at: start, end, color: null });
const monday = block("Monday", "2026-12-07T09:00:00.000Z", "2026-12-07T10:00:00.000Z");
const wednesday = block("Wednesday", "2026-12-09T09:00:00.000Z", "2026-12-09T10:00:00.000Z");

const labelOf = vi.fn((item: DatedItem) => item.title);
const nothing = () => {};
const lift = () => nothing;
const keep = () => false;

const props = (more: Partial<CalendarProps> = {}): CalendarProps => ({
  days,
  items: [monday, wednesday],
  timeZone: "UTC",
  today: "2026-12-01",
  hours: { from: 480, to: 1320 },
  snap: 15,
  selected: null,
  draft: null,
  busy: false,
  labelOf,
  onOpen: nothing,
  onDraft: nothing,
  onPlace: nothing,
  onLift: lift,
  onDelete: keep,
  ...more,
});

const drawn = () => labelOf.mock.calls.map(([item]) => item.title);

beforeEach(() => {
  vi.stubGlobal("fetch", async () => Response.json([]));
});

afterEach(() => {
  vi.unstubAllGlobals();
  labelOf.mockClear();
});

test("choosing a Block or moving one draws again only the day columns that change", () => {
  const shown = render(<Calendar {...props()} />, { wrapper: WithQueries });
  expect(drawn().toSorted()).toEqual(["Monday", "Wednesday"]);

  labelOf.mockClear();
  shown.rerender(<Calendar {...props({ selected: monday.id })} />);
  expect(drawn()).toEqual(["Monday"]);

  labelOf.mockClear();
  const moved = { ...monday, at: "2026-12-07T11:00:00.000Z", end: "2026-12-07T12:00:00.000Z" };
  shown.rerender(<Calendar {...props({ selected: monday.id, items: [moved, wednesday] })} />);
  expect(drawn()).toEqual(["Monday"]);

  labelOf.mockClear();
  shown.rerender(<Calendar {...props({ selected: wednesday.id, items: [moved, wednesday] })} />);
  expect(drawn().toSorted()).toEqual(["Monday", "Wednesday"]);
});

test("the now line sits in today's column only", () => {
  const shown = render(<Calendar {...props({ today: "2026-12-09" })} />, { wrapper: WithQueries });
  const line = shown.container.querySelector<HTMLElement>("[data-slot=calendar-now]");
  expect(line?.style.gridColumn).toBe("4 / span 1");
});
