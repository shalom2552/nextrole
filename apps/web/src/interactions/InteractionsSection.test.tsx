import { contactType, copy, dayMs, dayOf, emptyEntityValues, type EntityRecord, interactionType, type Option, organizationType, readDate } from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, applicationLists, backend, escapeRegExp, openAddress, resetPage, serve } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";

const shown = (at: string) => readDate(at, dayOf(new Date()), { time: true });

const lena = testRecord(1, { ...emptyEntityValues(contactType), name: "Lena Hartmann" });
const acme = testRecord(2, { ...emptyEntityValues(organizationType), name: "Acme" });
const application = { ...backend, values: { ...backend.values, organization: acme.id } };
const linkedin: Option = { id: testId(60), name: "LinkedIn", position: 0, color: testPalette[0]?.id as string, extras: {} };

const interaction = (n: number, values: EntityRecord["values"]) => testRecord(n, { ...emptyEntityValues(interactionType), kind: "message", direction: "outgoing", ...values });

const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const notes = (line: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: line }] }] });

const older = interaction(10, { occurredAt: at(-3 * dayMs), kind: "call", contacts: [lena.id] });
const newer = interaction(11, { occurredAt: at(-dayMs), direction: "incoming", contacts: [lena.id], medium: linkedin.id, notes: notes("Asked about the team") });
const later = interaction(12, { occurredAt: at(5 * dayMs), kind: "meeting", contacts: [lena.id] });
const sooner = interaction(13, { occurredAt: at(2 * dayMs), kind: "call", contacts: [lena.id] });
const viaApplication = interaction(14, { occurredAt: at(-2 * dayMs), kind: "meeting", applications: [application.id] });

const made = copy.records.interactions.name;
const details = () => screen.getByRole("region", { name: copy.records.page.detailsTitle });
const title = copy.terms.interaction.title.many;
const quick = copy.records.interactions;
const kinds = ["message", "call", "meeting"] as const;
const logButton = (card: HTMLElement, kind: (typeof kinds)[number]) => within(card).getByRole("button", { name: new RegExp(`^${quick.logShown[kind]}`) });
const directionLine = (card: HTMLElement, name: string) => within(card).getByRole("button", { name });

const pastCooldown = () => act(() => new Promise((resolve) => setTimeout(resolve, 1050)));

let undone: string[] = [];

function setup(interactions: EntityRecord[]) {
  const lists = applicationLists({ mediums: [structuredClone(linkedin)] });
  undone = [];
  serve({
    records: {
      contacts: [structuredClone(lena)],
      organizations: [structuredClone(acme)],
      applications: [structuredClone(application)],
      interactions: structuredClone(interactions),
    },
    fallback: async (url, init) => {
      if (url.startsWith("/api/changes/")) {
        undone.push(url);
        api.records.interactions = (api.records.interactions ?? []).slice(0, -1);
        return Response.json({ undone: { id: "x", label: "x" } });
      }
      return fakeViewsApi([], lists.fetch).fetch(url, init);
    },
    lists: lists.lists,
  });
}

function watchLogs() {
  const served = globalThis.fetch;
  const changes: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const response = await served(url, init);
    if (url === "/api/entities/interactions" && init?.method === "POST" && response.ok) changes.push((await response.clone().json()).change.id);
    return response;
  });
  return changes;
}

beforeEach(() => setup([older, newer, later, sooner]));
afterEach(resetPage);

async function openCard(path = `/contacts/${lena.id}`) {
  await openAddress(path);
  return screen.findByRole("region", { name: title });
}

const rowNames = (card: HTMLElement) =>
  within(card)
    .queryAllByRole("link")
    .filter((link) => link.closest("li"))
    .map((link) => link.querySelector("[data-slot=linked-row-title]")?.textContent);

test("planned Interactions come first under Upcoming, soonest first, then past ones newest first, with the count in the title", async () => {
  const card = await openCard();
  await waitFor(() => expect(rowNames(card)).toHaveLength(4));

  expect(rowNames(card)).toEqual([made("call", "outgoing", []), made("meeting", "outgoing", []), made("message", "incoming", []), made("call", "outgoing", [])]);
  const headings = within(card)
    .getAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent);
  expect(headings).toEqual([expect.stringContaining(quick.upcoming), expect.stringContaining(quick.past)]);
  expect(within(card).getByRole("heading", { level: 2 }).parentElement?.textContent).toContain("4");
});

test("a row links to its Interaction and shows its Medium, the first line of its notes and its date as the list and Last Contact word it", async () => {
  const card = await openCard();
  const name = made("message", "incoming", []);
  const row = await within(card).findByRole("link", { name: new RegExp(`^${name}`) });

  expect(row.getAttribute("href")).toBe(`/interactions/${newer.id}`);
  expect(row.textContent).toContain(linkedin.name);
  expect(row.textContent).toContain("Asked about the team");
  expect(row.textContent).toContain(shown(newer.values.occurredAt as string));
});

test("a row names the other linked records, never the record whose page it is on", async () => {
  const amit = testRecord(30, { ...emptyEntityValues(contactType), name: "Amit Levi" });
  setup([interaction(15, { occurredAt: at(-dayMs), kind: "call", contacts: [lena.id, amit.id] }), viaApplication]);
  api.records.contacts?.push(structuredClone(amit));
  const card = await openCard();
  await waitFor(() => expect(rowNames(card)).toEqual([made("call", "outgoing", ["Amit Levi"])]));
  cleanup();

  const applicationCard = await openCard(`/applications/${application.id}`);
  await waitFor(() => expect(rowNames(applicationCard)).toEqual([made("meeting", "outgoing", [])]));
});

test("an Interaction the server stamped as it was logged is past, even when this browser's clock runs behind", async () => {
  const ahead = at(5 * 60_000);
  const logged = { ...interaction(16, { occurredAt: ahead, kind: "call", contacts: [lena.id] }), createdAt: new Date(Date.parse(ahead) - 20).toISOString() };
  setup([later, logged]);
  const card = await openCard();
  await waitFor(() => expect(rowNames(card)).toHaveLength(2));

  const bands = within(card)
    .getAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent);
  expect(bands).toEqual([`${quick.upcoming}1`, `${quick.past}1`]);
  expect(rowNames(card)).toEqual([made("meeting", "outgoing", []), made("call", "outgoing", [])]);
});

test("a page refetches as a planned Interaction passes, not up to a minute after", async () => {
  const soon = { ...interaction(17, { occurredAt: at(1500), kind: "call", contacts: [lena.id] }), createdAt: at(-dayMs) };
  setup([soon]);
  const served = globalThis.fetch;
  let reads = 0;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    if (url === `/api/entities/contacts/${lena.id}/interactions`) reads++;
    return served(url, init);
  });
  const card = await openCard();
  await waitFor(() => expect(rowNames(card)).toHaveLength(1));
  const before = reads;

  await waitFor(() => expect(reads).toBeGreaterThan(before));
});

test("with no Interactions the card invites the first log, and its + opens New with this Contact", async () => {
  setup([]);
  const card = await openCard();

  expect(await within(card).findByText(copy.common.components.record.empty(interactionType.labels))).toBeDefined();
  const add = within(card).getByRole("link", { name: copy.records.page.new(copy.terms.interaction) });
  expect(add.getAttribute("href")).toBe(`/interactions/new?contacts=${lena.id}`);
  expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
});

test("an Application's and an Organization's + open New with that record, and an Organization lists its Applications' Interactions", async () => {
  setup([viaApplication]);
  const applicationCard = await openCard(`/applications/${application.id}`);
  expect(
    within(applicationCard)
      .getByRole("link", { name: copy.records.page.new(copy.terms.interaction) })
      .getAttribute("href"),
  ).toBe(`/interactions/new?applications=${application.id}`);
  await waitFor(() => expect(rowNames(applicationCard)).toHaveLength(1));
  cleanup();
  setup([viaApplication]);

  const organizationCard = await openCard(`/organizations/${acme.id}`);
  expect(
    within(organizationCard)
      .getByRole("link", { name: copy.records.page.new(copy.terms.interaction) })
      .getAttribute("href"),
  ).toBe(`/interactions/new?organizations=${acme.id}`);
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

test("one tap logs a message now, linked to this Contact, toasts what it logged with Undo, and Undo takes back that change and Last Contact and hands focus back", async () => {
  setup([older]);
  const changes = watchLogs();
  const card = await openCard();
  await waitFor(() => expect(rowNames(card)).toHaveLength(1));
  const lastContact = () => (within(details()).getByText(copy.terms.lastContact.title).closest("[data-slot=record-property]") as HTMLElement).textContent;
  await waitFor(() => expect(lastContact()).toContain(shown(older.values.occurredAt as string)));

  const sent = logButton(card, "message");
  sent.focus();
  fireEvent.click(sent);

  const toast = await screen.findByText(quick.logged("message", "outgoing", ["Lena Hartmann"]));
  expect(api.writes).toEqual([{ method: "POST", url: "/api/entities/interactions", body: { kind: "message", direction: "outgoing", contacts: [lena.id] } }]);
  await waitFor(() => expect(rowNames(card)).toEqual([made("message", "outgoing", []), made("call", "outgoing", [])]));
  expect(within(card).queryByRole("heading", { level: 3 })).toBeNull();
  const logged = api.records.interactions?.at(-1)?.values.occurredAt as string;
  await waitFor(() => expect(lastContact()).toContain(shown(logged)));

  const undo = within(toast.closest("li") as HTMLElement).getByRole("button", { name: copy.app.undo.button });
  undo.focus();
  fireEvent.click(undo);
  await waitFor(() => expect(rowNames(card)).toHaveLength(1));
  expect(undone).toEqual([`/api/changes/${changes[0]}/undo`]);
  await waitFor(() => expect(lastContact()).toContain(shown(older.values.occurredAt as string)));
  await waitFor(() => expect(document.activeElement).toBe(sent));
});

test("the line reads You to the Contact and a tap swaps it; each kind logs that way, a meeting always outgoing, and the line is back on You after each log", async () => {
  setup([]);
  const card = await openCard();
  await within(card).findByText(copy.common.components.record.empty(interactionType.labels));
  const outgoing = quick.directionLine(quick.you, "Lena Hartmann");
  const incoming = quick.directionLine("Lena Hartmann", quick.you);
  expect(directionLine(card, outgoing)).toBeDefined();

  for (const [index, kind] of kinds.entries()) {
    fireEvent.click(logButton(card, kind));
    await waitFor(() => expect(api.writes).toHaveLength(index + 1));
  }
  await pastCooldown();
  for (const [index, kind] of kinds.entries()) {
    fireEvent.click(directionLine(card, outgoing));
    expect(directionLine(card, incoming)).toBeDefined();
    fireEvent.click(logButton(card, kind));
    await waitFor(() => expect(api.writes).toHaveLength(kinds.length + index + 1));
    await waitFor(() => expect(directionLine(card, outgoing)).toBeDefined());
  }

  expect(api.writes.map(({ body }) => body)).toEqual([
    ...kinds.map((kind) => ({ kind, direction: "outgoing", contacts: [lena.id] })),
    { kind: "message", direction: "incoming", contacts: [lena.id] },
    { kind: "call", direction: "incoming", contacts: [lena.id] },
    { kind: "meeting", direction: "outgoing", contacts: [lena.id] },
  ]);
  await waitFor(() => expect(rowNames(card)).toHaveLength(6));
});

test("the toast names the log as its record is titled", async () => {
  setup([]);
  const card = await openCard();
  await within(card).findByText(copy.common.components.record.empty(interactionType.labels));

  for (const way of ["outgoing", "incoming"] as const) {
    if (way === "incoming") await pastCooldown();
    for (const kind of kinds) {
      if (way === "incoming") fireEvent.click(directionLine(card, quick.directionLine(quick.you, "Lena Hartmann")));
      fireEvent.click(logButton(card, kind));
      const toast = await screen.findByText(quick.logged(kind, way, ["Lena Hartmann"]));
      expect(toast.textContent).toContain(made(kind, way, ["Lena Hartmann"]));
      await waitFor(() => expect(directionLine(card, quick.directionLine(quick.you, "Lena Hartmann"))).toBeDefined());
    }
  }
});

test("the toast names an Application by its Organization, so the verb always shows", async () => {
  setup([]);
  const applicationCard = await openCard(`/applications/${application.id}`);
  await within(applicationCard).findByText(copy.common.components.record.empty(interactionType.labels));
  fireEvent.click(logButton(applicationCard, "call"));
  expect(await screen.findByText(quick.logged("call", "outgoing", ["Acme"]))).toBeDefined();
});

test("each log button's name starts with the word it shows, and the line's with its first name", async () => {
  setup([]);
  const card = await openCard();
  await within(card).findByText(copy.common.components.record.empty(interactionType.labels));

  for (const kind of kinds) {
    const button = logButton(card, kind);
    expect(button.textContent).toBe(quick.logShown[kind]);
  }
  const line = directionLine(card, quick.directionLine(quick.you, "Lena Hartmann"));
  expect(line.textContent?.startsWith(quick.you)).toBe(true);
  expect(document.getElementById(line.getAttribute("aria-describedby") ?? "")?.textContent).toBe(quick.swapDirection);
});

test("on an Application the line names its Organization, and on an Organization the Organization", async () => {
  setup([]);
  const applicationCard = await openCard(`/applications/${application.id}`);
  expect(await within(applicationCard).findByRole("button", { name: quick.directionLine(quick.you, "Acme") })).toBeDefined();
  cleanup();
  setup([]);

  const organizationCard = await openCard(`/organizations/${acme.id}`);
  expect(await within(organizationCard).findByRole("button", { name: quick.directionLine(quick.you, "Acme") })).toBeDefined();
});

test("an incoming message leaves the Contact Waiting on Me and an incoming call Waiting on Them", async () => {
  setup([]);
  const card = await openCard();
  await within(card).findByText(copy.common.components.record.empty(interactionType.labels));
  const waiting = copy.optionLists.fixed.waitingStates;

  fireEvent.click(directionLine(card, quick.directionLine(quick.you, "Lena Hartmann")));
  fireEvent.click(logButton(card, "message"));
  expect(await screen.findByText(waiting.waitingOnMe)).toBeDefined();
  await waitFor(() => expect(rowNames(card)).toEqual([made("message", "incoming", [])]));

  await waitFor(() => expect(directionLine(card, quick.directionLine(quick.you, "Lena Hartmann"))).toBeDefined());
  await pastCooldown();
  fireEvent.click(directionLine(card, quick.directionLine(quick.you, "Lena Hartmann")));
  fireEvent.click(logButton(card, "call"));
  expect(await screen.findByText(waiting.waitingOnThem)).toBeDefined();
  expect(api.writes.map(({ body }) => body as { kind: string; direction: string }).map(({ kind, direction }) => [kind, direction])).toEqual([
    ["message", "incoming"],
    ["call", "incoming"],
  ]);
});

test("two fast taps on one button log once, whether the second comes while the first is out or just after it lands", async () => {
  setup([]);
  const card = await openCard();
  await within(card).findByText(copy.common.components.record.empty(interactionType.labels));
  const button = logButton(card, "call");

  fireEvent.click(button);
  fireEvent.click(button);
  await screen.findByText(quick.logged("call", "outgoing", ["Lena Hartmann"]));
  await waitFor(() => expect(rowNames(card)).toHaveLength(1));
  fireEvent.click(button);
  await act(async () => {});

  expect(api.writes).toHaveLength(1);
  expect(document.activeElement === document.body || card.contains(document.activeElement)).toBe(true);
});

test("a log the server refuses says it couldn't log, adds no row, and the button logs on the next tap", async () => {
  setup([older]);
  const served = globalThis.fetch;
  let fail = true;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
    fail && init?.method === "POST" && url === "/api/entities/interactions" ? Promise.resolve(Response.json({ message: "The server is busy." }, { status: 500 })) : served(url, init),
  );
  const card = await openCard();
  await waitFor(() => expect(rowNames(card)).toHaveLength(1));

  fireEvent.click(logButton(card, "meeting"));

  expect(await screen.findByText(new RegExp(escapeRegExp(quick.logError)))).toBeDefined();
  expect(rowNames(card)).toHaveLength(1);
  expect(api.records.interactions).toHaveLength(1);
  fail = false;
  fireEvent.click(logButton(card, "meeting"));
  await waitFor(() => expect(rowNames(card)).toHaveLength(2));
});

test("a long timeline draws only the rows near the screen, and scrolling draws the rest", async () => {
  setup(Array.from({ length: 300 }, (_, index) => interaction(100 + index, { occurredAt: at(-(index + 1) * dayMs), contacts: [lena.id] })));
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
