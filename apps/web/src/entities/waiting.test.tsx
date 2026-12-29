import { contactType, copy, dayMs, emptyEntityValues, type EntityRecord, interactionType, optionLists, waitingField, waitingStates } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { fakeOptionListsApi, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import { elsewhere, loadedRows, openAddress, resetPage, serve, setupApplications, titles } from "./entity-pages-fixtures";
import { testRecord } from "./fake-api";

const states = copy.optionLists.fixed.waitingStates;
const contact = (n: number, name: string) => testRecord(n, { ...emptyEntityValues(contactType), name });
const aaron = contact(1, "Aaron Abel");
const lena = contact(2, "Lena Hartmann");
const amit = contact(3, "Amit Levi");
const interaction = (n: number, values: EntityRecord["values"]) => testRecord(n, { ...emptyEntityValues(interactionType), kind: "message", direction: "outgoing", ...values });
const daysAgo = (days: number) => new Date(Date.now() - days * dayMs).toISOString();
const sent = interaction(10, { occurredAt: daysAgo(14), contacts: [lena.id] });
const replied = interaction(11, { occurredAt: daysAgo(2), direction: "incoming", contacts: [amit.id] });

function setupContacts() {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  serve({
    records: { contacts: [structuredClone(aaron), structuredClone(lena), structuredClone(amit)], organizations: [], applications: [], interactions: [structuredClone(sent), structuredClone(replied)] },
    fallback: fakeViewsApi([], lists.fetch).fetch,
    lists: lists.lists,
  });
}

afterEach(resetPage);

const headers = () => screen.getAllByRole("columnheader").map((header) => header.textContent);

test("the Contacts list opens on Relevance, newest activity first, with no Waiting column", async () => {
  setupContacts();
  await openAddress("/contacts");
  await loadedRows();

  await waitFor(() => expect(titles()).toEqual(["Amit Levi", "Lena Hartmann", "Aaron Abel"]));
  expect(headers()).not.toContain(waitingField.label);
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.lists.display.title}`) }));
  const panel = within(await screen.findByRole("menu", { name: new RegExp(`^${copy.lists.display.title}`) }));
  expect(panel.getByRole("menuitem", { name: copy.lists.display.sortedBy(copy.lists.state.relevance) })).toBeDefined();
  const directions = copy.common.components.sortDirection;
  expect(panel.queryByRole("menuitem", { name: directions.ascending })).toBeNull();
  expect(panel.queryByRole("menuitem", { name: directions.descending })).toBeNull();
});

test("an empty Follow-Up cell is left blank, not drawn as a dash", async () => {
  setupContacts();
  await openAddress("/contacts");
  await loadedRows();

  const row = screen.getAllByRole("row").find((one) => within(one).queryAllByRole("cell")[0]?.textContent === "Aaron Abel") as HTMLElement;
  const cell = within(row).getAllByRole("cell")[headers().indexOf(copy.terms.followUp.title.one)];
  expect(cell?.querySelector("[data-blank]")).not.toBeNull();
});

test("a sort the user picked wins over Relevance", async () => {
  setupContacts();
  await openAddress(`/contacts?sort=${JSON.stringify({ field: "name", direction: "asc" })}`);
  await loadedRows();

  await waitFor(() => expect(titles()).toEqual(["Aaron Abel", "Amit Levi", "Lena Hartmann"]));
});

const facts = () => document.querySelector("[data-slot=record-facts]") as HTMLElement;

test("a Contact's header shows no Waiting state, whoever wrote last", async () => {
  setupContacts();
  await openAddress(`/contacts/${amit.id}`);
  await screen.findByRole("heading", { level: 1, name: "Amit Levi" });

  expect(within(facts()).queryAllByText(waitingField.label)).toEqual([]);
  expect(waitingStates.values.filter(({ label }) => within(facts()).queryByText(label))).toEqual([]);
});

test("an Application with nothing logged shows no Needs You state in its header", async () => {
  setupApplications([elsewhere], { records: { interactions: [] } });
  await openAddress(`/applications/${elsewhere.id}`);
  await screen.findByRole("heading", { level: 1, name: /Bootcamp/ });

  expect(waitingStates.values.filter(({ label }) => within(facts()).queryByText(label))).toEqual([]);
});

const waitingCell = () => {
  const [, row] = screen.getAllByRole("row");
  return within(row as HTMLElement).getAllByRole("cell")[headers().indexOf(waitingField.label)]?.textContent;
};

const withFollowUp = (followUp: { at: string; timed: boolean; note: null }) => setupApplications([{ ...elsewhere, values: { ...elsewhere.values, followUp } }], { records: { interactions: [] } });

test("a Follow-Up that comes due while the list is open turns the row to Follow-Up Due with no reload", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"], shouldAdvanceTime: true });
  try {
    vi.setSystemTime(new Date(2026, 10, 23, 10, 0));
    withFollowUp({ at: new Date(2026, 10, 23, 10, 5).toISOString(), timed: true, note: null });
    await openAddress("/applications");
    await loadedRows();
    await waitFor(() => expect(waitingCell()).toBe(""));

    act(() => vi.advanceTimersByTime(10 * 60_000));

    await waitFor(() => expect(waitingCell()).toBe(states.followUpDue));
  } finally {
    vi.useRealTimers();
  }
});

test("a due Follow-Up on an open list says it is a day overdue once midnight passes, with no reload", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  try {
    vi.setSystemTime(new Date(2026, 10, 23, 23, 59, 30));
    withFollowUp({ at: new Date(2026, 10, 23).toISOString(), timed: false, note: null });
    await openAddress("/applications");
    await loadedRows();
    await waitFor(() => expect(waitingCell()).toBe(states.followUpDue));

    act(() => vi.advanceTimersByTime(60_000));

    await waitFor(() => expect(waitingCell()).toBe(states.followUpOverdue(1)));
  } finally {
    vi.useRealTimers();
  }
});
