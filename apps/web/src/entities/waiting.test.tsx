import { contactType, copy, dayMs, emptyEntityValues, type EntityRecord, interactionType, optionLists, waitingStates } from "@nextrole/shared";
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

const waitingCell = (name: string) => {
  const column = screen.getAllByRole("columnheader").findIndex((header) => header.textContent === copy.terms.waiting.title);
  const row = screen.getAllByRole("row").find((one) => within(one).queryAllByRole("cell")[0]?.textContent === name) as HTMLElement;
  return within(row).getAllByRole("cell")[column]?.textContent;
};

test("the Contacts list opens on Relevance: a reply owed first, then the quiet ones, and Contacts with no state last with an empty cell", async () => {
  setupContacts();
  await openAddress("/contacts");
  await loadedRows();

  await waitFor(() => expect(titles()).toEqual(["Amit Levi", "Lena Hartmann", "Aaron Abel"]));
  expect(waitingCell("Amit Levi")).toBe(states.waitingOnMe);
  expect(waitingCell("Lena Hartmann")).toBe(states.quiet);
  expect(waitingCell("Aaron Abel")).toBe("");
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.lists.display.title}`) }));
  const panel = within(await screen.findByRole("dialog", { name: copy.lists.display.title }));
  expect(panel.getByRole("button", { name: copy.lists.display.sortedBy(copy.lists.state.relevance) })).toBeDefined();
  const directions = copy.common.components.sortDirection;
  expect(panel.queryByRole("button", { name: directions.ascending })).toBeNull();
  expect(panel.queryByRole("button", { name: directions.descending })).toBeNull();
});

test("a Contact with nothing logged for Quiet After plus 30 days has no state and sorts with the Contacts that have none", async () => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  const noa = contact(4, "Noa Peretz");
  const long = interaction(12, { occurredAt: daysAgo(40), direction: "incoming", contacts: [noa.id] });
  serve({
    records: {
      contacts: [structuredClone(aaron), structuredClone(lena), structuredClone(amit), noa],
      organizations: [],
      applications: [],
      interactions: [structuredClone(sent), structuredClone(replied), long],
    },
    fallback: fakeViewsApi([], lists.fetch).fetch,
    lists: lists.lists,
  });
  await openAddress("/contacts");
  await loadedRows();

  await waitFor(() => expect(titles().slice(0, 2)).toEqual(["Amit Levi", "Lena Hartmann"]));
  expect(titles().slice(2).toSorted()).toEqual(["Aaron Abel", "Noa Peretz"]);
  expect(waitingCell("Noa Peretz")).toBe("");
});

test("an empty Follow-Up cell is left blank, as an empty Waiting cell is, not drawn as a dash", async () => {
  setupContacts();
  await openAddress("/contacts");
  await loadedRows();

  const row = screen.getAllByRole("row").find((one) => within(one).queryAllByRole("cell")[0]?.textContent === "Aaron Abel") as HTMLElement;
  const cellOf = (title: string) => within(row).getAllByRole("cell")[screen.getAllByRole("columnheader").findIndex((header) => header.textContent === title)];
  expect(cellOf(copy.terms.waiting.title)?.querySelector("[data-blank]")).not.toBeNull();
  expect(cellOf(copy.terms.followUp.title.one)?.querySelector("[data-blank]")).not.toBeNull();
});

test("a sort the user picked wins over Relevance", async () => {
  setupContacts();
  await openAddress(`/contacts?sort=${JSON.stringify({ field: "name", direction: "asc" })}`);
  await loadedRows();

  await waitFor(() => expect(titles()).toEqual(["Aaron Abel", "Amit Levi", "Lena Hartmann"]));
});

const facts = () => document.querySelector("[data-slot=record-facts]") as HTMLElement;

test("a Contact's header shows its state, and a Contact with no state shows nothing for it", async () => {
  setupContacts();
  await openAddress(`/contacts/${amit.id}`);
  await screen.findByRole("heading", { level: 1, name: "Amit Levi" });
  await waitFor(() => expect(within(facts()).getByText(states.waitingOnMe)).toBeDefined());

  resetPage();
  setupContacts();
  await openAddress(`/contacts/${aaron.id}`);
  await screen.findByRole("heading", { level: 1, name: "Aaron Abel" });
  expect(within(facts()).queryAllByText(copy.terms.waiting.title)).toEqual([]);
  expect(waitingStates.values.filter(({ label }) => within(facts()).queryByText(label))).toEqual([]);
});

test("an Application with nothing logged reads Not Started in its header", async () => {
  setupApplications([elsewhere], { records: { interactions: [] } });
  await openAddress(`/applications/${elsewhere.id}`);
  await screen.findByRole("heading", { level: 1, name: /Bootcamp/ });

  await waitFor(() => expect(within(facts()).getByText(states.notStarted)).toBeDefined());
});

test("a Follow-Up that comes due while the list is open turns the row to Follow-Up Due with no reload", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"], shouldAdvanceTime: true });
  try {
    vi.setSystemTime(new Date(2026, 10, 23, 10, 0));
    const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
    const soon = { at: new Date(2026, 10, 23, 10, 5).toISOString(), timed: true, note: null };
    serve({
      records: { contacts: [testRecord(1, { ...emptyEntityValues(contactType), name: "Aaron Abel", followUp: soon })], interactions: [] },
      fallback: fakeViewsApi([], lists.fetch).fetch,
      lists: lists.lists,
    });
    await openAddress("/contacts");
    await loadedRows();
    await waitFor(() => expect(waitingCell("Aaron Abel")).toBe(states.waitingOnThem));

    act(() => vi.advanceTimersByTime(10 * 60_000));

    await waitFor(() => expect(waitingCell("Aaron Abel")).toBe(states.followUpDue));
  } finally {
    vi.useRealTimers();
  }
});

test("the Contacts Waiting filter offers only the states a Contact can hold", async () => {
  setupContacts();
  await openAddress(`/contacts?filters=${JSON.stringify([{ field: "waiting", type: "fixed", values: ["waitingOnMe"] }])}`);
  await loadedRows();

  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${copy.terms.waiting.title}:`) }));
  const editor = within(await screen.findByRole("dialog", { name: copy.lists.filter.title }));

  expect(editor.getAllByRole("option").map((option) => option.textContent)).toEqual([states.followUpDue, states.waitingOnMe, states.quiet, states.waitingOnThem]);
});

test("a due Follow-Up on an open list says it is a day overdue once midnight passes, with no reload", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  try {
    vi.setSystemTime(new Date(2026, 10, 23, 23, 59, 30));
    const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
    const due = { at: new Date(2026, 10, 23).toISOString(), timed: false, note: null };
    serve({
      records: { contacts: [testRecord(1, { ...emptyEntityValues(contactType), name: "Aaron Abel", followUp: due })], interactions: [] },
      fallback: fakeViewsApi([], lists.fetch).fetch,
      lists: lists.lists,
    });
    await openAddress("/contacts");
    await loadedRows();
    await waitFor(() => expect(waitingCell("Aaron Abel")).toBe(states.followUpDue));

    act(() => vi.advanceTimersByTime(60_000));

    const row = screen.getAllByRole("row").find((one) => within(one).queryAllByRole("cell")[0]?.textContent === "Aaron Abel") as HTMLElement;
    await waitFor(() => expect(within(row).getByText(states.followUpOverdue(1))).toBeDefined());
  } finally {
    vi.useRealTimers();
  }
});
