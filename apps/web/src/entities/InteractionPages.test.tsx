import { contactType, copy, emptyEntityValues, type EntityRecord, interactionType, type Option, optionLists, organizationType } from "@nextrole/shared";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import { api, backend, json, loadedRows, openAddress, resetPage, serve, setupApplications, titles } from "./entity-pages-fixtures";
import { formatInstant } from "./fields/day";
import { testRecord } from "./fake-api";

const contact = (n: number, name: string) => testRecord(n, { ...emptyEntityValues(contactType), name });
const lena = contact(1, "Lena Hartmann");
const amit = contact(2, "Amit Levi");
const acme = testRecord(3, { ...emptyEntityValues(organizationType), name: "Acme" });
const linkedin: Option = { id: testId(60), name: "LinkedIn", position: 0, color: testPalette[0]?.id as string, extras: {} };

const interaction = (n: number, values: EntityRecord["values"]) =>
  testRecord(n, { ...emptyEntityValues(interactionType), kind: "message", direction: "outgoing", ...values });
const call = interaction(10, { occurredAt: "2026-11-09T14:40:00.000Z", kind: "call", contacts: [lena.id] });
const reply = interaction(11, { occurredAt: "2026-11-12T09:15:00.000Z", direction: "incoming", contacts: [amit.id], medium: linkedin.id });
const meeting = interaction(12, { occurredAt: "2026-11-01T16:00:00.000Z", kind: "meeting", organizations: [acme.id] });

const contactsLabel = copy.terms.contact.title.many;
const newInteractionLabel = copy.records.page.new(copy.terms.interaction);
const linkRequired = copy.records.interactions.linkRequired;
const kindName = (kind: "message" | "call" | "meeting") => copy.optionLists.fixed.interactionKinds[kind];
const made = copy.records.interactions.name;

function setupInteractions(interactions: EntityRecord[] = [call]) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), mediums: [structuredClone(linkedin)] });
  serve({
    records: { contacts: [structuredClone(lena), structuredClone(amit)], organizations: [structuredClone(acme)], applications: [], interactions: structuredClone(interactions) },
    fallback: fakeViewsApi([], lists.fetch).fetch,
    lists: lists.lists,
  });
}

beforeEach(() => setupInteractions());
afterEach(resetPage);

async function openNew(query = "") {
  await openAddress(`/interactions/new${query}`);
  await screen.findByRole("heading", { level: 1, name: newInteractionLabel });
}

const details = () => screen.getByRole("region", { name: copy.records.page.detailsTitle });
const contactsGroup = () => within(details()).getByRole("group", { name: contactsLabel });
const save = () => fireEvent.click(screen.getByRole("button", { name: copy.common.save }));
const checked = (label: string) => (screen.getByRole("radiogroup", { name: label }).querySelector("[data-state=checked]") as HTMLElement | null)?.textContent;
const nearNow = (at: unknown) => typeof at === "string" && Math.abs(Date.parse(at) - Date.now()) < 120_000;

test("the New page has no name to type, drafts now, a Message and Outgoing, and takes a Contact from the address", async () => {
  await openNew(`?contacts=${lena.id}`);

  expect(await within(contactsGroup()).findByRole("link", { name: "Lena Hartmann" })).toBeDefined();
  expect(screen.queryByRole("textbox", { name: copy.terms.interaction.title.one })).toBeNull();
  expect(document.activeElement).toBe(document.body);
  expect(checked(copy.records.interactions.kind)).toBe(kindName("message"));
  expect(checked(copy.records.interactions.direction)).toBe(copy.optionLists.fixed.interactionDirections.outgoing);
  expect(screen.queryByRole("button", { name: copy.records.fields.clear(copy.records.interactions.occurredAt) })).toBeNull();
  save();

  expect(await screen.findByText(copy.changes.added(copy.terms.interaction, made("message", "outgoing", ["Lena Hartmann"])))).toBeDefined();
  const body = api.writes.at(-1)?.body as Record<string, unknown>;
  expect(body).toMatchObject({ kind: "message", direction: "outgoing", contacts: [lena.id], applications: [], organizations: [] });
  expect(nearNow(body.occurredAt)).toBe(true);
  expect(Object.hasOwn(body, "title")).toBe(false);
});

test("the New page takes several Contacts from the address, and Save opens the record under its made name", async () => {
  await openNew(`?contacts=${json([lena.id, amit.id])}`);
  await within(contactsGroup()).findByRole("link", { name: "Amit Levi" });
  expect(within(contactsGroup()).getByRole("link", { name: "Lena Hartmann" })).toBeDefined();

  fireEvent.click(screen.getByRole("radio", { name: kindName("call") }));
  save();

  const name = made("call", "outgoing", ["Amit Levi", "Lena Hartmann"]);
  expect(await screen.findByRole("heading", { level: 1, name })).toBeDefined();
  expect(api.writes.at(-1)?.body).toMatchObject({ kind: "call", contacts: [lena.id, amit.id] });
  const header = document.querySelector("[data-slot=record-header]") as HTMLElement;
  expect(within(header).getByText(name)).toBeDefined();
  expect(within(header).queryByRole("textbox")).toBeNull();
});

test("Save with no Contact, Application or Organization shows why at Contacts and goes there, and adding an Organization clears it", async () => {
  await openNew();
  save();

  const error = await screen.findByText(linkRequired);
  expect(contactsGroup().getAttribute("aria-describedby")).toBe(error.id);
  await waitFor(() => expect(contactsGroup().contains(document.activeElement)).toBe(true));
  expect(api.writes).toEqual([]);

  const organizations = within(details()).getByRole("group", { name: copy.terms.organization.title.many });
  fireEvent.click(within(organizations).getByRole("button", { name: copy.common.add }));
  fireEvent.click(await screen.findByRole("option", { name: /Acme/ }));
  await waitFor(() => expect(screen.queryByText(linkRequired)).toBeNull());
});

test("the record page shows its made name as text, and changing the Type saves in place and renames it", async () => {
  await openAddress(`/interactions/${call.id}`);
  await screen.findByRole("heading", { level: 1, name: made("call", "outgoing", ["Lena Hartmann"]) });
  expect(screen.queryByRole("textbox", { name: copy.terms.interaction.title.one })).toBeNull();

  fireEvent.click(screen.getByRole("radio", { name: kindName("meeting") }));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/interactions/${call.id}`, body: { kind: "meeting" } }]));
  expect(await screen.findByRole("heading", { level: 1, name: made("meeting", "outgoing", ["Lena Hartmann"]) })).toBeDefined();
});

test("removing an Interaction's last link shows the api's reason at that field and keeps the link stored", async () => {
  await openAddress(`/interactions/${call.id}`);
  await screen.findByRole("heading", { level: 1, name: made("call", "outgoing", ["Lena Hartmann"]) });

  fireEvent.click(await within(contactsGroup()).findByRole("button", { name: copy.records.relation.remove("Lena Hartmann") }));

  const error = await screen.findByText(linkRequired);
  expect(contactsGroup().getAttribute("aria-describedby")).toBe(error.id);
  expect(api.records.interactions?.[0]?.values.contacts).toEqual([lena.id]);
});

test("a Contact's page shows Last Contact as plain text, and the New Contact page leaves it out", async () => {
  await openAddress(`/contacts/${lena.id}`);
  await screen.findByRole("heading", { level: 1, name: "Lena Hartmann" });

  const row = (await within(details()).findByText(copy.terms.lastContact.title)).closest("[data-slot=record-property]") as HTMLElement;
  expect(within(row).getByText(formatInstant(call.values.occurredAt as string))).toBeDefined();
  expect(within(row).queryByRole("textbox")).toBeNull();
  expect(within(row).queryByRole("button")).toBeNull();
  expect(row.querySelector("input")).toBeNull();

  cleanup();
  await openAddress("/contacts/new");
  await screen.findAllByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.contact) });
  expect(screen.queryByText(copy.terms.lastContact.title)).toBeNull();
});

test("an Application's page shows Last Contact read-only too", async () => {
  const emailed = interaction(21, { occurredAt: "2026-11-05T08:00:00.000Z", applications: [backend.id] });
  setupApplications([backend], { records: { interactions: [emailed] } });
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: /Acme/ });

  const row = within(details()).getByText(copy.terms.lastContact.title).closest("[data-slot=record-property]") as HTMLElement;
  expect(await within(row).findByText(formatInstant("2026-11-05T08:00:00.000Z"))).toBeDefined();
  expect(row.querySelector("input, button, textarea")).toBeNull();
});

test("the Contacts list has a Last Contact column", async () => {
  await openAddress("/contacts");
  const rows = await loadedRows();
  expect(within(rows[0] as HTMLElement).getByRole("columnheader", { name: copy.terms.lastContact.title })).toBeDefined();
  await waitFor(() => expect(screen.getByText(formatInstant(call.values.occurredAt as string))).toBeDefined());
});

test("the Interactions list is newest first", async () => {
  setupInteractions([call, reply, meeting]);
  await openAddress("/interactions");
  await loadedRows();
  await waitFor(() =>
    expect(titles()).toEqual([made("message", "incoming", ["Amit Levi"]), made("call", "outgoing", ["Lena Hartmann"]), made("meeting", "outgoing", ["Acme"])]),
  );
});

test("the Interactions list filters by Type and groups by Direction", async () => {
  setupInteractions([call, reply, meeting]);
  await openAddress(`/interactions?filters=${json([{ field: "kind", type: "fixed", values: ["call", "message"] }])}&group=${json("direction")}`);
  await loadedRows();
  await waitFor(() => expect(titles()).toEqual([made("call", "outgoing", ["Lena Hartmann"]), made("message", "incoming", ["Amit Levi"])]));
  expect(screen.getAllByRole("rowheader").map((band) => band.textContent)).toEqual([
    expect.stringContaining(copy.optionLists.fixed.interactionDirections.outgoing),
    expect.stringContaining(copy.optionLists.fixed.interactionDirections.incoming),
  ]);
});
