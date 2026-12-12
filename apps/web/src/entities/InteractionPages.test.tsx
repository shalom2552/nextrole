import { changeToast, contactType, copy, dayOf, emptyEntityValues, type EntityRecord, interactionType, type Option, optionLists, organizationType, readDate } from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import { api, backend, json, loadedRows, openAddress, openMoreMenu, panelBeside, resetPage, resetPanelBeside, serve, setupApplications, titles } from "./entity-pages-fixtures";
import { testRecord } from "./fake-api";

const shown = (at: string) => readDate(at, dayOf(new Date()), { time: true });

const contact = (n: number, name: string) => testRecord(n, { ...emptyEntityValues(contactType), name });
const lena = contact(1, "Lena Hartmann");
const amit = contact(2, "Amit Levi");
const acme = testRecord(3, { ...emptyEntityValues(organizationType), name: "Acme" });
const linkedin: Option = { id: testId(60), name: "LinkedIn", position: 0, color: testPalette[0]?.id as string, extras: {} };

const interaction = (n: number, values: EntityRecord["values"]) => testRecord(n, { ...emptyEntityValues(interactionType), kind: "message", direction: "outgoing", ...values });
const call = interaction(10, { occurredAt: "2026-11-09T14:40:00.000Z", kind: "call", contacts: [lena.id] });
const reply = interaction(11, { occurredAt: "2026-11-12T09:15:00.000Z", direction: "incoming", contacts: [amit.id], medium: linkedin.id });
const meeting = interaction(12, { occurredAt: "2026-11-01T16:00:00.000Z", kind: "meeting", organizations: [acme.id] });

const contactsLabel = copy.terms.contact.title.many;
const newInteractionLabel = copy.records.page.new(copy.terms.interaction);
const linkRequired = copy.records.interactions.linkRequired;
const kindName = (kind: "message" | "call" | "meeting") => copy.optionLists.fixed.interactionKinds[kind];
const made = copy.records.interactions.name;
const addTo = copy.records.relation.add;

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

  expect(await screen.findByText(changeToast({ kind: "added", thing: copy.terms.interaction }) as string)).toBeDefined();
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
  fireEvent.click(within(organizations).getByRole("button", { name: addTo(copy.terms.organization) }));
  fireEvent.click(await screen.findByRole("option", { name: /Acme/ }));
  await waitFor(() => expect(screen.queryByText(linkRequired)).toBeNull());
});

test("Organizations shows only while no Application or Contact is picked, on New and on the record, and a hidden stored Organization stays", async () => {
  const organizations = () => within(details()).queryByRole("group", { name: copy.terms.organization.title.many });
  await openNew();
  expect(organizations()).not.toBeNull();

  fireEvent.click(within(contactsGroup()).getByRole("button", { name: addTo(copy.terms.contact) }));
  fireEvent.click(await screen.findByRole("option", { name: /Lena Hartmann/ }));
  await waitFor(() => expect(organizations()).toBeNull());
  fireEvent.click(within(contactsGroup()).getByRole("button", { name: copy.records.relation.remove("Lena Hartmann") }));
  await waitFor(() => expect(organizations()).not.toBeNull());

  cleanup();
  setupApplications([backend], { records: { contacts: [structuredClone(lena)], interactions: [] } });
  await openNew(`?applications=${backend.id}`);
  await within(details()).findByRole("group", { name: copy.terms.application.title.many });
  expect(organizations()).toBeNull();

  cleanup();
  setupInteractions([interaction(16, { occurredAt: "2026-11-10T10:00:00.000Z", contacts: [lena.id, amit.id], organizations: [acme.id] })]);
  await openAddress(`/interactions/${testId(16)}`);
  await screen.findByRole("heading", { level: 1, name: made("message", "outgoing", ["Lena Hartmann", "Amit Levi"]) });
  expect(organizations()).toBeNull();
  fireEvent.click(await within(contactsGroup()).findByRole("button", { name: copy.records.relation.remove("Amit Levi") }));
  await waitFor(() => expect(api.records.interactions?.[0]?.values).toMatchObject({ contacts: [lena.id], organizations: [acme.id] }));
  expect(organizations()).toBeNull();
});

test("each link field's Add is named for what it adds", async () => {
  await openNew();
  for (const noun of [copy.terms.contact, copy.terms.application, copy.terms.organization]) {
    const group = within(details()).getByRole("group", { name: noun.title.many });
    expect(within(group).getByRole("button", { name: addTo(noun) })).toBeDefined();
  }
});

test("the record page shows its made name as text, and changing the Type saves in place and renames it", async () => {
  await openAddress(`/interactions/${call.id}`);
  await screen.findByRole("heading", { level: 1, name: made("call", "outgoing", ["Lena Hartmann"]) });
  expect(screen.queryByRole("textbox", { name: copy.terms.interaction.title.one })).toBeNull();

  fireEvent.click(screen.getByRole("radio", { name: kindName("meeting") }));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/interactions/${call.id}`, body: { kind: "meeting" } }]));
  expect(await screen.findByRole("heading", { level: 1, name: made("meeting", "outgoing", ["Lena Hartmann"]) })).toBeDefined();
});

test("a Type change renames the record at once, before the server answers", async () => {
  await openAddress(`/interactions/${call.id}`);
  await screen.findByRole("heading", { level: 1, name: made("call", "outgoing", ["Lena Hartmann"]) });
  const served = globalThis.fetch;
  let answer = () => {};
  const answered = new Promise<void>((resolve) => {
    answer = resolve;
  });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") await answered;
    return served(url, init);
  });

  fireEvent.click(screen.getByRole("radio", { name: kindName("meeting") }));

  expect(await screen.findByRole("heading", { level: 1, name: made("meeting", "outgoing", ["Lena Hartmann"]) })).toBeDefined();
  expect(api.writes).toEqual([]);
  await act(async () => answer());
  await waitFor(() => expect(api.writes).toHaveLength(1));
  expect(screen.getByRole("heading", { level: 1, name: made("meeting", "outgoing", ["Lena Hartmann"]) })).toBeDefined();
  vi.unstubAllGlobals();
});

test("the record page has no Mentioned In and asks for no mentions, since nothing can mention an Interaction", async () => {
  await openAddress(`/interactions/${call.id}`);
  await screen.findByRole("heading", { level: 1, name: made("call", "outgoing", ["Lena Hartmann"]) });
  expect(screen.queryByText(copy.records.mentions.title)).toBeNull();
  expect(api.fetch).not.toHaveBeenCalledWith(expect.stringMatching(/^\/api\/mentions/), expect.anything());
});

const switchNames = [copy.records.interactions.kind, copy.records.interactions.direction];

afterEach(resetPanelBeside);

function expectOnlyTheDateInHeader() {
  const header = document.querySelector("[data-slot=record-header]") as HTMLElement;
  const facts = header.querySelectorAll("[data-slot=record-fact]");
  expect(facts).toHaveLength(1);
  expect(facts[0]?.querySelector("[data-slot=date-input]")).not.toBeNull();
  for (const label of switchNames) expect(screen.queryByText(label)).toBeNull();
  expect(within(details()).getByText(copy.terms.medium.title.one)).toBeDefined();
  return header;
}

function expectSwitchesFirstInDetails() {
  const header = expectOnlyTheDateInHeader();
  const firstProperty = details().querySelector("[data-slot=record-property]") as HTMLElement;
  for (const label of switchNames) {
    const group = within(details()).getByRole("radiogroup", { name: label });
    expect(header.contains(group)).toBe(false);
    expect(group.compareDocumentPosition(firstProperty) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
}

function expectSwitchesUnderHeader() {
  const header = expectOnlyTheDateInHeader();
  for (const label of switchNames) {
    const group = screen.getByRole("radiogroup", { name: label });
    expect(header.contains(group)).toBe(true);
    expect(details().contains(group)).toBe(false);
  }
}

test("with Details beside the page, Type and Direction lead Details with no visible names, and still save", async () => {
  panelBeside();
  setupInteractions([reply]);
  await openAddress(`/interactions/${reply.id}`);
  await screen.findByRole("heading", { level: 1, name: made("message", "incoming", ["Amit Levi"]) });

  expectSwitchesFirstInDetails();
  expect(await within(details()).findByText(linkedin.name)).toBeDefined();

  fireEvent.click(screen.getByRole("radio", { name: copy.optionLists.fixed.interactionDirections.outgoing }));
  await waitFor(() => expect(api.writes.at(-1)?.body).toEqual({ direction: "outgoing" }));
  expect(await screen.findByRole("heading", { level: 1, name: made("message", "outgoing", ["Amit Levi"]) })).toBeDefined();
});

test("with Details beside the page, the New page places Type, Direction and Medium as the record page does", async () => {
  panelBeside();
  await openNew();
  expectSwitchesFirstInDetails();
});

test("with Details under the page, Type and Direction sit under the header with no visible names", async () => {
  setupInteractions([reply]);
  await openAddress(`/interactions/${reply.id}`);
  await screen.findByRole("heading", { level: 1, name: made("message", "incoming", ["Amit Levi"]) });
  expectSwitchesUnderHeader();
});

test("with Details under the page, New puts Type and Direction under the header, before Cancel and Save", async () => {
  await openNew();
  expectSwitchesUnderHeader();
  const direction = screen.getByRole("radiogroup", { name: copy.records.interactions.direction });
  for (const name of [copy.common.cancel, copy.common.save]) {
    expect(direction.compareDocumentPosition(screen.getByRole("button", { name })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
});

test("a Meeting keeps the Direction switch in its place, disabled with nothing chosen, on its record and on New, and the stored Direction stays as it was", async () => {
  const direction = () => screen.getByRole("radiogroup", { name: copy.records.interactions.direction });
  const off = () => direction().closest("fieldset")?.disabled === true && within(direction()).queryByRole("radio", { checked: true }) === null;
  setupInteractions([call, meeting]);
  await openAddress(`/interactions/${meeting.id}`);
  await screen.findByRole("heading", { level: 1, name: made("meeting", "outgoing", ["Acme"]) });
  expect(off()).toBe(true);

  cleanup();
  await openAddress(`/interactions/${call.id}`);
  await screen.findByRole("heading", { level: 1, name: made("call", "outgoing", ["Lena Hartmann"]) });
  const shown = direction();
  expect(off()).toBe(false);
  fireEvent.click(screen.getByRole("radio", { name: kindName("meeting") }));
  await waitFor(() => expect(off()).toBe(true));
  expect(direction()).toBe(shown);
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/interactions/${call.id}`, body: { kind: "meeting" } }]));
  expect(api.records.interactions?.find((record) => record.id === call.id)?.values.direction).toBe("outgoing");

  cleanup();
  await openNew(`?contacts=${lena.id}`);
  fireEvent.click(screen.getByRole("radio", { name: copy.optionLists.fixed.interactionDirections.incoming }));
  fireEvent.click(screen.getByRole("radio", { name: kindName("meeting") }));
  await waitFor(() => expect(off()).toBe(true));
  fireEvent.click(screen.getByRole("radio", { name: kindName("call") }));
  await waitFor(() => expect(off()).toBe(false));
  expect(checked(copy.records.interactions.direction)).toBe(copy.optionLists.fixed.interactionDirections.incoming);
});

test("the only link left has no remove button, and one of two has", async () => {
  setupInteractions([interaction(14, { occurredAt: "2026-11-10T10:00:00.000Z", contacts: [amit.id, lena.id] })]);
  await openAddress(`/interactions/${testId(14)}`);
  await screen.findByRole("heading", { level: 1, name: made("message", "outgoing", ["Amit Levi", "Lena Hartmann"]) });

  fireEvent.click(await within(contactsGroup()).findByRole("button", { name: copy.records.relation.remove("Amit Levi") }));

  await waitFor(() => expect(api.records.interactions?.[0]?.values.contacts).toEqual([lena.id]));
  await waitFor(() => expect(within(contactsGroup()).queryByRole("button", { name: copy.records.relation.remove("Lena Hartmann") })).toBeNull());
  expect(within(contactsGroup()).getByRole("link", { name: "Lena Hartmann" })).toBeDefined();
});

test("a removal the server refuses, since another link went elsewhere, shows why at that field, puts the link back and keeps focus on Add", async () => {
  setupInteractions([interaction(15, { occurredAt: "2026-11-10T10:00:00.000Z", contacts: [lena.id], organizations: [acme.id] })]);
  await openAddress(`/interactions/${testId(15)}`);
  await screen.findByRole("heading", { level: 1, name: made("message", "outgoing", ["Lena Hartmann"]) });
  const stored = api.records.interactions?.[0];
  if (stored) stored.values.organizations = [];

  const remove = await within(contactsGroup()).findByRole("button", { name: copy.records.relation.remove("Lena Hartmann") });
  remove.focus();
  fireEvent.click(remove);

  const error = await screen.findByText(linkRequired);
  expect(contactsGroup().getAttribute("aria-describedby")).toBe(error.id);
  expect(await within(contactsGroup()).findByRole("link", { name: "Lena Hartmann" })).toBeDefined();
  expect(document.activeElement).toBe(within(contactsGroup()).getByRole("button", { name: addTo(copy.terms.contact) }));
  expect(api.records.interactions?.[0]?.values.contacts).toEqual([lena.id]);

  const writes = api.writes.length;
  cleanup();
  await act(async () => {});
  expect(api.writes).toHaveLength(writes);
  expect(api.records.interactions?.[0]?.values.contacts).toEqual([lena.id]);
});

test("removing one of several links saves at once and keeps focus on that field's Add", async () => {
  setupInteractions([interaction(13, { occurredAt: "2026-11-10T10:00:00.000Z", contacts: [amit.id, lena.id] })]);
  await openAddress(`/interactions/${testId(13)}`);
  await screen.findByRole("heading", { level: 1, name: made("message", "outgoing", ["Amit Levi", "Lena Hartmann"]) });
  const remove = await within(contactsGroup()).findByRole("button", { name: copy.records.relation.remove("Amit Levi") });
  remove.focus();
  fireEvent.click(remove);

  await waitFor(() => expect(api.records.interactions?.[0]?.values.contacts).toEqual([lena.id]));
  expect(document.activeElement).toBe(within(contactsGroup()).getByRole("button", { name: addTo(copy.terms.contact) }));
});

test("deleting an Interaction opened from a Contact's card goes back to that Contact, with focus on its page", async () => {
  await openAddress(`/contacts/${lena.id}`);
  const card = await screen.findByRole("region", { name: copy.terms.interaction.title.many });
  fireEvent.click(await within(card).findByRole("link", { name: new RegExp(`^${made("call", "outgoing", [])}`) }));
  await screen.findByRole("heading", { level: 1, name: made("call", "outgoing", ["Lena Hartmann"]) });

  fireEvent.click(within(await openMoreMenu()).getByRole("menuitem", { name: copy.records.delete.action(copy.terms.interaction) }));

  await screen.findByRole("heading", { level: 1, name: "Lena Hartmann" });
  expect(window.location.pathname).toBe(`/contacts/${lena.id}`);
  await waitFor(() => expect(document.activeElement?.closest("main")).not.toBeNull());
});

test("a Contact's page shows Last Contact as plain text, and the New Contact page leaves it out", async () => {
  await openAddress(`/contacts/${lena.id}`);
  await screen.findByRole("heading", { level: 1, name: "Lena Hartmann" });

  const row = (await within(details()).findByText(copy.terms.lastContact.title)).closest("[data-slot=record-property]") as HTMLElement;
  expect(within(row).getByText(shown(call.values.occurredAt as string))).toBeDefined();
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
  expect(await within(row).findByText(shown("2026-11-05T08:00:00.000Z"))).toBeDefined();
  expect(row.querySelector("input, button, textarea")).toBeNull();
});

test("the Contacts list has a Last Contact column, and its header sorts by it either way with the never contacted last", async () => {
  const noa = contact(4, "Noa Cohen");
  setupInteractions([call, reply]);
  api.records.contacts?.push(structuredClone(noa));
  await openAddress("/contacts");
  const rows = await loadedRows();
  const header = within(rows[0] as HTMLElement).getByRole("columnheader", { name: copy.terms.lastContact.title });
  await waitFor(() => expect(screen.getByText(shown(call.values.occurredAt as string))).toBeDefined());

  fireEvent.click(within(header).getByRole("button", { name: copy.terms.lastContact.title }));
  await waitFor(() => expect(titles()).toEqual(["Lena Hartmann", "Amit Levi", "Noa Cohen"]));
  fireEvent.click(within(screen.getByRole("columnheader", { name: copy.terms.lastContact.title })).getByRole("button", { name: copy.terms.lastContact.title }));
  await waitFor(() => expect(titles()).toEqual(["Amit Levi", "Lena Hartmann", "Noa Cohen"]));
});

test("the Interactions list is newest first", async () => {
  setupInteractions([call, reply, meeting]);
  await openAddress("/interactions");
  await loadedRows();
  await waitFor(() => expect(titles()).toEqual([made("message", "incoming", ["Amit Levi"]), made("call", "outgoing", ["Lena Hartmann"]), made("meeting", "outgoing", ["Acme"])]));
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
