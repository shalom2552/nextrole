import { contactType, emptyEntityValues, type EntityRecord, interactionType, optionLists } from "@nextrole/shared";
import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { openAddress, resetPage, serve } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";

const contact = (n: number, name: string, values: EntityRecord["values"] = {}) => testRecord(n, { ...emptyEntityValues(contactType), name, ...values });
const followUp = (at: Date) => ({ followUp: { at: at.toISOString(), timed: false, note: null } });
const aaron = contact(1, "Aaron Abel", followUp(new Date(2026, 10, 26)));
const lena = contact(2, "Lena Hartmann", followUp(new Date(2025, 11, 30)));
const amit = contact(3, "Amit Levi");
const called = testRecord(10, { ...emptyEntityValues(interactionType), kind: "call", direction: "outgoing", occurredAt: new Date(2026, 10, 20, 10).toISOString(), contacts: [amit.id] });

const desktopWidth = window.innerWidth;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 23, 12));
  window.innerWidth = 400;
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  serve({
    records: { contacts: [aaron, lena, amit].map((one) => structuredClone(one)), organizations: [], applications: [], interactions: [structuredClone(called)] },
    fallback: fakeViewsApi([], lists.fetch).fetch,
    lists: lists.lists,
  });
});

afterEach(() => {
  vi.useRealTimers();
  window.innerWidth = desktopWidth;
  resetPage();
});

const sorted = (field: string) => `sort=${encodeURIComponent(JSON.stringify({ field, direction: "asc" }))}`;
const grouped = (field: string) => `group=${encodeURIComponent(JSON.stringify(field))}`;

async function rowOf(name: string) {
  return (await screen.findByRole("link", { name })).closest("li") as HTMLElement;
}

test("a phone row shows the day of the date field the list is sorted by, this year's without the year", async () => {
  await openAddress(`/contacts?${sorted("followUp")}`);

  expect(within(await rowOf("Aaron Abel")).getByText("Nov 26")).toBeDefined();
  expect(within(await rowOf("Lena Hartmann")).getByText("Dec 30, 2025")).toBeDefined();
});

test("a phone row shows the day of the date field the list is grouped by", async () => {
  await openAddress(`/contacts?${sorted("name")}&${grouped("followUp")}`);

  expect(within(await rowOf("Aaron Abel")).getByText("Nov 26")).toBeDefined();
});

test("when the sort and the group both name a date, the sort's day shows, and a row with that date empty shows none", async () => {
  await openAddress(`/contacts?${sorted("lastContact")}&${grouped("followUp")}`);

  expect(within(await rowOf("Amit Levi")).getByText("Nov 20")).toBeDefined();
  const aaronRow = await rowOf("Aaron Abel");
  expect(within(aaronRow).queryByText("Nov 26")).toBeNull();
  expect(within(aaronRow).queryByText(/^[A-Z][a-z]{2} \d/)).toBeNull();
});

test("a phone row shows no day when the list is not sorted or grouped by a date", async () => {
  await openAddress(`/contacts?${sorted("name")}`);

  expect(within(await rowOf("Aaron Abel")).queryByText("Nov 26")).toBeNull();
  expect(within(await rowOf("Amit Levi")).queryByText("Nov 20")).toBeNull();
});

test("a phone row that already shows the date it is sorted by does not show its day again", async () => {
  await openAddress("/interactions");

  const row = await rowOf("Call with Amit Levi");
  expect(within(row).getByText(/2026/)).toBeDefined();
  expect(within(row).queryByText("Nov 20")).toBeNull();
});
