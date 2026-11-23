import { contactType, copy, emptyEntityValues, type EntityRecord, followUpField, interactionType, lastContactField, optionLists } from "@nextrole/shared";
import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { openAddress, resetPage, serve } from "../entities/entity-pages-fixtures";
import { testCustomField } from "../custom-fields/fake-api";
import { testRecord } from "../entities/fake-api";
import { formatShortDay } from "../entities/fields/day";
import { fakeOptionListsApi, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";

const metOn = testCustomField(5, { entityType: "contacts", label: "Met On", kind: "date", time: false });
const contact = (n: number, name: string, values: EntityRecord["values"] = {}) => testRecord(n, { ...emptyEntityValues(contactType), name, ...values });
const followUp = (at: Date) => ({ followUp: { at: at.toISOString(), timed: false, note: null } });
const aaron = contact(1, "Aaron Abel", followUp(new Date(2026, 10, 26)));
const lena = contact(2, "Lena Hartmann", followUp(new Date(2025, 11, 30)));
const amit = contact(3, "Amit Levi", { [metOn.id]: "2026-03-04" });
const called = {
  ...testRecord(10, { ...emptyEntityValues(interactionType), kind: "call", direction: "outgoing", occurredAt: new Date(2026, 10, 20, 10).toISOString(), contacts: [amit.id] }),
  updatedAt: new Date(2026, 10, 21, 9).toISOString(),
};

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
  }, [metOn]);
});

afterEach(() => {
  vi.useRealTimers();
  window.innerWidth = desktopWidth;
  resetPage();
});

const sorted = (field: string) => `sort=${encodeURIComponent(JSON.stringify({ field, direction: "asc" }))}`;
const grouped = (field: string) => `group=${encodeURIComponent(JSON.stringify(field))}`;

async function rowOf(name: string) {
  await screen.findByRole("link", { name });
  return screen.getAllByRole("listitem").find((item) => within(item).queryByRole("link", { name })) as HTMLElement;
}

const today = "2026-11-23";
const dayOf = (row: HTMLElement, label: string, day: string) => {
  within(row).getByText(label);
  return within(row).queryByText(formatShortDay(day, today));
};

test("a phone row shows the day of the date field the list is sorted by, named by that field, this year's without the year", async () => {
  await openAddress(`/contacts?${sorted("followUp")}`);

  expect(dayOf(await rowOf("Aaron Abel"), followUpField.label, "2026-11-26")?.textContent).toContain("Nov 26");
  expect(dayOf(await rowOf("Lena Hartmann"), followUpField.label, "2025-12-30")?.textContent).toContain("2025");
});

test("a phone row shows the day of the date field the list is grouped by", async () => {
  await openAddress(`/contacts?${sorted("name")}&${grouped("followUp")}`);

  expect(dayOf(await rowOf("Aaron Abel"), followUpField.label, "2026-11-26")).not.toBeNull();
});

test("a custom date field's day shows with its own name", async () => {
  await openAddress(`/contacts?${sorted(metOn.id)}`);

  expect(dayOf(await rowOf("Amit Levi"), metOn.label, "2026-03-04")).not.toBeNull();
});

test("when the sort and the group both name a date, the sort's day shows, and a row with that date empty shows none", async () => {
  await openAddress(`/contacts?${sorted("lastContact")}&${grouped("followUp")}`);

  expect(dayOf(await rowOf("Amit Levi"), lastContactField.label, "2026-11-20")).not.toBeNull();
  const aaronRow = await rowOf("Aaron Abel");
  expect(within(aaronRow).queryByText(formatShortDay("2026-11-26", today))).toBeNull();
  expect(within(aaronRow).queryByText(lastContactField.label)).toBeNull();
});

test("a phone row shows no day when the list is not sorted or grouped by a date", async () => {
  await openAddress(`/contacts?${sorted("name")}`);

  expect(within(await rowOf("Aaron Abel")).queryByText(formatShortDay("2026-11-26", today))).toBeNull();
  expect(within(await rowOf("Amit Levi")).queryByText(formatShortDay("2026-11-20", today))).toBeNull();
});

test("when the row already shows the date it is sorted by, the group's date shows instead", async () => {
  await openAddress(`/interactions?${sorted("occurredAt")}&${grouped("updatedAt")}`);

  const row = await rowOf("Call with Amit Levi");
  expect(within(row).queryByText(formatShortDay("2026-11-20", today))).toBeNull();
  expect(dayOf(row, copy.lists.state.updated, "2026-11-21")).not.toBeNull();
});
