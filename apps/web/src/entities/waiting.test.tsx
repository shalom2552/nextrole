import { contactType, copy, emptyEntityValues, type EntityRecord, interactionType, optionLists } from "@nextrole/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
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
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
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
  return row.children[column]?.textContent;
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
  expect(facts().querySelector("[data-slot=value-mark]")).toBeNull();
});

test("an Application with nothing logged reads Not Started in its header, as plain", async () => {
  setupApplications([elsewhere], { records: { interactions: [] } });
  await openAddress(`/applications/${elsewhere.id}`);
  await screen.findByRole("heading", { level: 1, name: /Bootcamp/ });

  const mark = await waitFor(() => within(facts()).getByText(states.notStarted).closest("[data-slot=value-mark]"));
  expect(mark?.getAttribute("data-tone")).not.toBe("attention");
});

test("a Follow-Up that comes due while the list is open turns the row to Follow-Up Due with no reload", async () => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  const soon = { at: new Date(Date.now() + 300).toISOString(), timed: true, note: null };
  serve({ records: { contacts: [testRecord(1, { ...emptyEntityValues(contactType), name: "Aaron Abel", followUp: soon })], interactions: [] }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
  await openAddress("/contacts");
  await loadedRows();
  await waitFor(() => expect(waitingCell("Aaron Abel")).toBe(states.waitingOnThem));

  await waitFor(() => expect(waitingCell("Aaron Abel")).toBe(states.followUpDue), { timeout: 3000 });
});
