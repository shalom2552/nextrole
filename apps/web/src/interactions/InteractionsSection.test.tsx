import { contactType, copy, emptyEntityValues, type EntityRecord, interactionType, type Option, organizationType } from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, applicationLists, backend, openAddress, resetPage, serve } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";

const lena = testRecord(1, { ...emptyEntityValues(contactType), name: "Lena Hartmann" });
const acme = testRecord(2, { ...emptyEntityValues(organizationType), name: "Acme" });
const application = { ...backend, values: { ...backend.values, organization: acme.id } };
const linkedin: Option = { id: testId(60), name: "LinkedIn", position: 0, color: testPalette[0]?.id as string, extras: {} };

const interaction = (n: number, values: EntityRecord["values"]) =>
  testRecord(n, { ...emptyEntityValues(interactionType), kind: "message", direction: "outgoing", ...values });

const day = 86_400_000;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const notes = (line: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: line }] }] });

const older = interaction(10, { occurredAt: at(-3 * day), kind: "call", contacts: [lena.id] });
const newer = interaction(11, { occurredAt: at(-day), direction: "incoming", contacts: [lena.id], medium: linkedin.id, notes: notes("Asked about the team") });
const later = interaction(12, { occurredAt: at(5 * day), kind: "meeting", contacts: [lena.id] });
const sooner = interaction(13, { occurredAt: at(2 * day), kind: "call", contacts: [lena.id] });
const viaApplication = interaction(14, { occurredAt: at(-2 * day), kind: "meeting", applications: [application.id] });

const made = copy.records.interactions.name;
const title = copy.terms.interaction.title.many;
const quick = copy.records.interactions;

function setup(interactions: EntityRecord[]) {
  const lists = applicationLists({ mediums: [structuredClone(linkedin)] });
  serve({
    records: {
      contacts: [structuredClone(lena)],
      organizations: [structuredClone(acme)],
      applications: [structuredClone(application)],
      interactions: structuredClone(interactions),
    },
    fallback: async (url, init) => {
      if (url.startsWith("/api/changes/")) {
        api.records.interactions = (api.records.interactions ?? []).slice(0, -1);
        return Response.json({ undone: { id: "x", label: "x" } });
      }
      return fakeViewsApi([], lists.fetch).fetch(url, init);
    },
    lists: lists.lists,
  });
}

beforeEach(() => setup([older, newer, later, sooner]));
afterEach(resetPage);

async function openCard(path = `/contacts/${lena.id}`) {
  await openAddress(path);
  return screen.findByRole("region", { name: title });
}

const rowNames = (card: HTMLElement) => within(card).queryAllByRole("link").filter((link) => link.closest("li")).map((link) => link.querySelector("[data-slot=linked-row-title]")?.textContent);

test("planned Interactions come first under Upcoming, soonest first, then past ones newest first, with the count in the title", async () => {
  const card = await openCard();
  await waitFor(() => expect(rowNames(card)).toHaveLength(4));

  expect(rowNames(card)).toEqual([
    made("call", "outgoing", ["Lena Hartmann"]),
    made("meeting", "outgoing", ["Lena Hartmann"]),
    made("message", "incoming", ["Lena Hartmann"]),
    made("call", "outgoing", ["Lena Hartmann"]),
  ]);
  const headings = within(card).getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);
  expect(headings).toEqual([expect.stringContaining(quick.upcoming), expect.stringContaining(quick.past)]);
  expect(within(card).getByRole("heading", { level: 2 }).parentElement?.textContent).toContain("4");
});

test("a row links to its Interaction and shows its Medium, the first line of its notes and its date", async () => {
  const card = await openCard();
  const name = made("message", "incoming", ["Lena Hartmann"]);
  const row = await within(card).findByRole("link", { name: new RegExp(name) });

  expect(row.getAttribute("href")).toBe(`/interactions/${newer.id}`);
  expect(row.textContent).toContain(linkedin.name);
  expect(row.textContent).toContain("Asked about the team");
  expect(row.textContent).toContain(new Date(newer.values.occurredAt as string).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
});

test("with no Interactions the card invites the first log, and its + opens New with this Contact", async () => {
  setup([]);
  const card = await openCard();

  expect(await within(card).findByText(quick.empty)).toBeDefined();
  const add = within(card).getByRole("link", { name: copy.records.page.new(copy.terms.interaction) });
  expect(add.getAttribute("href")).toBe(`/interactions/new?contacts=${lena.id}`);
  expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
});

test("an Application's and an Organization's + open New with that record, and an Organization lists its Applications' Interactions", async () => {
  setup([viaApplication]);
  const applicationCard = await openCard(`/applications/${application.id}`);
  expect(within(applicationCard).getByRole("link", { name: copy.records.page.new(copy.terms.interaction) }).getAttribute("href")).toBe(
    `/interactions/new?applications=${application.id}`,
  );
  await waitFor(() => expect(rowNames(applicationCard)).toHaveLength(1));
  cleanup();
  setup([viaApplication]);

  const organizationCard = await openCard(`/organizations/${acme.id}`);
  expect(within(organizationCard).getByRole("link", { name: copy.records.page.new(copy.terms.interaction) }).getAttribute("href")).toBe(
    `/interactions/new?organizations=${acme.id}`,
  );
  await waitFor(() => expect(rowNames(organizationCard)).toHaveLength(1));
});

test("a failed first load shows why with Retry, and Retry loads it", async () => {
  let fail = true;
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
    fail && url.endsWith("/interactions") && url.includes("/contacts/") ? Promise.resolve(Response.json({ message: "Down" }, { status: 400 })) : served(url, init),
  );
  const card = await openCard();

  const alert = await within(card).findByRole("alert");
  fail = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));

  await waitFor(() => expect(rowNames(card)).toHaveLength(4));
});

test("one tap logs a message now, linked to this Contact, toasts what it logged with Undo, and the card and Last Contact refresh", async () => {
  setup([older]);
  const card = await openCard();
  await waitFor(() => expect(rowNames(card)).toHaveLength(1));

  fireEvent.click(within(card).getByRole("button", { name: quick.sentMessage }));

  const logged = made("message", "outgoing", ["Lena Hartmann"]);
  const toast = await screen.findByText(copy.changes.added(copy.terms.interaction, logged));
  expect(api.writes).toEqual([{ method: "POST", url: "/api/entities/interactions", body: { kind: "message", direction: "outgoing", contacts: [lena.id] } }]);
  await waitFor(() => expect(rowNames(card)).toEqual([logged, made("call", "outgoing", ["Lena Hartmann"])]));
  expect(within(card).queryByRole("heading", { level: 3 })).toBeNull();
  const lastContact = api.records.interactions?.at(-1)?.values.occurredAt as string;
  await waitFor(() => expect(screen.getByText(new Date(lastContact).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }))).toBeDefined());

  const undo = within(toast.closest("li") as HTMLElement).getByRole("button", { name: copy.app.undo.button });
  fireEvent.click(undo);
  await waitFor(() => expect(rowNames(card)).toHaveLength(1));
});

test("each log button sets its kind and direction, and a double tap logs once", async () => {
  setup([]);
  const card = await openCard();
  await within(card).findByText(quick.empty);

  fireEvent.click(within(card).getByRole("button", { name: quick.theyReplied }), { detail: 1 });
  fireEvent.click(within(card).getByRole("button", { name: quick.theyReplied }), { detail: 2 });
  await screen.findByText(copy.changes.added(copy.terms.interaction, made("message", "incoming", ["Lena Hartmann"])));
  fireEvent.click(within(card).getByRole("button", { name: quick.hadCall }));
  await screen.findByText(copy.changes.added(copy.terms.interaction, made("call", "outgoing", ["Lena Hartmann"])));
  fireEvent.click(within(card).getByRole("button", { name: quick.met }));
  await screen.findByText(copy.changes.added(copy.terms.interaction, made("meeting", "outgoing", ["Lena Hartmann"])));

  expect(api.writes.map(({ body }) => body)).toEqual([
    { kind: "message", direction: "incoming", contacts: [lena.id] },
    { kind: "call", direction: "outgoing", contacts: [lena.id] },
    { kind: "meeting", direction: "outgoing", contacts: [lena.id] },
  ]);
});

test("a long timeline draws only the rows near the screen, and scrolling draws the rest", async () => {
  setup(Array.from({ length: 300 }, (_, index) => interaction(100 + index, { occurredAt: at(-(index + 1) * day), contacts: [lena.id] })));
  const card = await openCard();
  await waitFor(() => expect(rowNames(card).length).toBeGreaterThan(0));

  expect(rowNames(card).length).toBeLessThan(60);
  const last = `/interactions/${testId(399)}`;
  expect(card.querySelector(`a[href="${last}"]`)).toBeNull();

  act(() => {
    Object.defineProperty(window, "scrollY", { configurable: true, value: 40 * 300 });
    fireEvent.scroll(window);
  });
  await waitFor(() => expect(card.querySelector(`a[href="${last}"]`)).not.toBeNull());
  Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
});
