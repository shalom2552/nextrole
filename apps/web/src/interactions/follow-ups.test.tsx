import { changeToast, type ClearedFollowUp, contactType, copy, dayMs, emptyEntityValues, followUpField, interactionType, organizationType } from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { api, applicationLists, backend, openAddress, resetPage, serve } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { formatDay, formatTime } from "../entities/fields/day";
import { fakeViewsApi } from "../views/fake-api";

const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const localText = (date: Date) => `${dayText(date.toISOString())}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
const dayText = (iso: string) => {
  const date = new Date(iso);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const due = { at: new Date(new Date(Date.now() - 2 * dayMs).setHours(0, 0, 0, 0)).toISOString(), timed: false, note: "Ask about the take-home" };
const later = { at: new Date(new Date(Date.now() + 3 * dayMs).setHours(0, 0, 0, 0)).toISOString(), timed: false, note: null };

const lena = testRecord(1, { ...emptyEntityValues(contactType), name: "Lena Hartmann" });
const acme = testRecord(2, { ...emptyEntityValues(organizationType), name: "Acme" });
const application = { ...backend, values: { ...backend.values, organization: acme.id } };
const older = testRecord(10, { ...emptyEntityValues(interactionType), kind: "call", direction: "outgoing", occurredAt: at(-5 * dayMs), contacts: [lena.id] });

const quick = copy.records.interactions;
const interactionAdded = changeToast({ kind: "added", thing: copy.terms.interaction }) as string;
const words = copy.records.followUps;
const title = copy.terms.interaction.title.many;
const label = followUpField.label;

let undone: string[] = [];
let logs: { change: string; cleared: ClearedFollowUp[] }[] = [];

function setup({ contact = null, onApplication = null }: { contact?: unknown; onApplication?: unknown } = {}) {
  const lists = applicationLists();
  undone = [];
  logs = [];
  serve({
    records: {
      contacts: [{ ...structuredClone(lena), values: { ...lena.values, followUp: contact } }],
      organizations: [structuredClone(acme)],
      applications: [{ ...structuredClone(application), values: { ...application.values, followUp: onApplication } }],
      interactions: [structuredClone(older)],
    },
    fallback: async (url, init) => {
      if (url.startsWith("/api/changes/")) {
        undone.push(url);
        const log = logs.find(({ change }) => url === `/api/changes/${change}/undo`);
        if (log) {
          api.records.interactions = (api.records.interactions ?? []).slice(0, -1);
          for (const { type, id, followUp } of log.cleared) {
            api.records[type] = (api.records[type] ?? []).map((record) => (record.id === id ? { ...record, values: { ...record.values, followUp } } : record));
          }
        }
        return Response.json({ undone: { id: "x", label: "x" } });
      }
      return fakeViewsApi([], lists.fetch).fetch(url, init);
    },
    lists: lists.lists,
  });
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const response = await served(url, init);
    if (url === "/api/entities/interactions" && init?.method === "POST" && response.ok) {
      const body = await response.clone().json();
      logs.push({ change: body.change.id, cleared: body.clearedFollowUps });
    }
    return response;
  });
}

afterEach(resetPage);

async function openCard(path = `/contacts/${lena.id}`) {
  await openAddress(path);
  return screen.findByRole("region", { name: title });
}

const toastSays = (text: string) => screen.findByText(text);
const toastButton = (name: string) => screen.getByRole("button", { name });
const noToastButton = (name: string) => screen.queryByRole("button", { name });
const stored = (slug: "contacts" | "applications") => api.records[slug]?.[0]?.values.followUp;
const lineDay = (card: HTMLElement) => within(card).getByLabelText(label, { selector: "input" }) as HTMLInputElement;
const summary = (card: HTMLElement) => within(card).findByRole("button", { name: label });
const addButton = (card: HTMLElement) => within(card).findByRole("button", { name: words.add });
const replied = (card: HTMLElement) => {
  fireEvent.click(within(card).getByRole("button", { name: quick.directionLine(quick.you, "Lena Hartmann") }));
  fireEvent.click(within(card).getByRole("button", { name: quick.logShown.message }));
};
const leave = (card: HTMLElement) => act(() => within(card).getByRole("button", { name: quick.logShown.meeting }).focus());

test("a log with no Follow-Up to clear toasts what it logged with Undo alone", async () => {
  setup();
  const card = await openCard();

  fireEvent.click(await within(card).findByRole("button", { name: quick.logShown.message }));

  await toastSays(interactionAdded);
  expect(toastButton(copy.app.undo.button)).toBeDefined();
  expect(noToastButton(words.keep(1))).toBeNull();
});

test("a log that clears the Follow-Up says what it logged, then that the Follow-Up was cleared, and Keep puts it back as it was", async () => {
  setup({ contact: due });
  const card = await openCard();
  expect((await summary(card)).textContent).toContain(due.note);

  replied(card);

  await toastSays(interactionAdded);
  await toastSays(words.cleared(1));
  expect(stored("contacts")).toBeNull();
  await addButton(card);
  expect(toastButton(copy.app.undo.button)).toBeDefined();

  fireEvent.click(toastButton(words.keep(1)));

  await screen.findByText(words.kept(1));
  expect(api.writes.at(-1)).toEqual({ method: "PATCH", url: `/api/entities/contacts/${lena.id}`, body: { followUp: due } });
  expect(stored("contacts")).toEqual(due);
  expect((await summary(card)).textContent).toContain(due.note);
  expect(api.records.interactions).toHaveLength(2);
});

test("Keep leaves alone a Follow-Up set again since the log", async () => {
  setup({ contact: due });
  const card = await openCard();
  await summary(card);
  replied(card);
  await toastSays(words.cleared(1));

  const moved = new Date(new Date(Date.now() + 5 * dayMs).setHours(0, 0, 0, 0)).toISOString();
  fireEvent.click(await addButton(card));
  fireEvent.change(lineDay(card), { target: { value: dayText(moved) } });
  leave(card);
  await waitFor(() => expect(stored("contacts")).toEqual({ at: moved, timed: false, note: null }));

  fireEvent.click(toastButton(words.keep(1)));

  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(stored("contacts")).toEqual({ at: moved, timed: false, note: null });
  expect(api.writes.filter(({ method }) => method === "PATCH").map(({ body }) => body)).toEqual([{ followUp: { at: moved, timed: false, note: null } }]);
});

test("Undo on a log that cleared the Follow-Up takes back the log and shows the Follow-Up again", async () => {
  setup({ contact: due });
  const card = await openCard();
  await summary(card);

  fireEvent.click(within(card).getByRole("button", { name: quick.logShown.call }));
  await toastSays(words.cleared(1));
  await addButton(card);
  fireEvent.click(toastButton(copy.app.undo.button));

  await waitFor(() => expect(undone).toEqual([`/api/changes/${logs[0]?.change}/undo`]));
  expect((await summary(card)).textContent).toContain(due.note);
  expect(api.records.interactions).toHaveLength(1);
  expect(api.writes.filter(({ method }) => method === "PATCH")).toEqual([]);
});

test("an Interaction saved from the full form with a Contact and an Application clears both, and Keep puts back both", async () => {
  setup({ contact: due, onApplication: later });
  await openAddress(`/interactions/new?contacts=${lena.id}&applications=${application.id}`);
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.interaction) });
  await within(screen.getByRole("group", { name: copy.terms.contact.title.many })).findByRole("link", { name: "Lena Hartmann" });

  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  await toastSays(words.cleared(2));
  expect(stored("contacts")).toBeNull();
  expect(stored("applications")).toBeNull();
  fireEvent.click(toastButton(words.keep(2)));

  await screen.findByText(words.kept(2));
  expect(stored("contacts")).toEqual(due);
  expect(stored("applications")).toEqual(later);
  expect(api.writes.filter(({ method }) => method === "PATCH").map(({ url }) => url)).toEqual([`/api/entities/contacts/${lena.id}`, `/api/entities/applications/${application.id}`]);
});

test("a planned Interaction clears nothing and toasts as any new record does", async () => {
  setup({ contact: due });
  await openAddress(`/interactions/new?contacts=${lena.id}`);
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.interaction) });
  await within(screen.getByRole("group", { name: copy.terms.contact.title.many })).findByRole("link", { name: "Lena Hartmann" });
  const when = screen.getByLabelText(quick.occurredAt) as HTMLInputElement;
  const ahead = new Date(Date.now() + 4 * dayMs);
  act(() => when.focus());
  fireEvent.change(when, { target: { value: `${dayText(ahead.toISOString())}T10:00` } });
  const save = screen.getByRole("button", { name: copy.common.save });
  act(() => save.focus());

  fireEvent.click(save);

  await toastSays(changeToast({ kind: "added", thing: copy.terms.interaction }) as string);
  expect(noToastButton(words.keep(1))).toBeNull();
  expect(stored("contacts")).toEqual(due);
});

test("with no Follow-Up the card shows only Add Follow-Up, which opens the control with the day focused and closes when left empty", async () => {
  setup();
  const card = await openCard(`/applications/${application.id}`);

  fireEvent.click(await addButton(card));

  expect(document.activeElement).toBe(lineDay(card));
  expect(lineDay(card).value).toBe("");
  leave(card);
  await addButton(card);
  expect(within(card).queryByLabelText(label)).toBeNull();
});

test("the card's Follow-Up shows as one line that opens the same control in place, saves a new day, and closes once focus leaves", async () => {
  setup({ onApplication: later });
  const card = await openCard(`/applications/${application.id}`);
  expect(within(card).queryByLabelText(label, { selector: "input" })).toBeNull();

  fireEvent.click(await summary(card));

  expect(document.activeElement).toBe(lineDay(card));
  expect(lineDay(card).value).toBe(dayText(later.at));
  const moved = new Date(Date.parse(later.at) + 2 * dayMs).toISOString();
  fireEvent.change(lineDay(card), { target: { value: dayText(moved) } });
  leave(card);
  await waitFor(() => expect(stored("applications")).toEqual({ at: moved, timed: false, note: null }));
  await summary(card);
  expect(within(card).queryByLabelText(label, { selector: "input" })).toBeNull();
});

test("the card's Follow-Up line leaves out this year, so the time and note have room, and names another year", async () => {
  const year = new Date().getFullYear();
  const thisYear = new Date(year, 5, 10, 15, 45).toISOString();
  const values = { contact: { at: thisYear, timed: true, note: "Call back" }, onApplication: { at: new Date(year + 1, 5, 10).toISOString(), timed: false, note: null } };
  setup(values);
  const card = await openCard();

  const line = (await summary(card)).textContent ?? "";
  expect(line).not.toContain(String(year));
  expect(line).toContain(formatTime(thisYear));
  expect(line).toContain("Call back");
  cleanup();
  setup(values);

  const applicationCard = await openCard(`/applications/${application.id}`);
  expect((await summary(applicationCard)).textContent).toContain(String(year + 1));
});

test("Clear on a Follow-Up with a note offers Undo", async () => {
  setup({ contact: due });
  const card = await openCard();
  fireEvent.click(await summary(card));

  fireEvent.click(within(card).getByRole("button", { name: copy.records.fields.clear(label) }));

  await waitFor(() => expect(stored("contacts")).toBeNull());
  expect(await screen.findByRole("button", { name: copy.app.undo.button })).toBeDefined();
  expect(lineDay(card).value).toBe("");
});

test("Clear on a Follow-Up that is a day alone offers no Undo", async () => {
  setup({ onApplication: later });
  const card = await openCard(`/applications/${application.id}`);
  fireEvent.click(await summary(card));

  fireEvent.click(within(card).getByRole("button", { name: copy.records.fields.clear(label) }));

  await waitFor(() => expect(stored("applications")).toBeNull());
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(noToastButton(copy.app.undo.button)).toBeNull();
});

test("an Organization's card has no Follow-Up line", async () => {
  setup();
  const card = await openCard(`/organizations/${acme.id}`);
  await within(card).findByRole("button", { name: quick.logShown.meeting });

  expect(within(card).queryByLabelText(label)).toBeNull();
  expect(within(card).queryByRole("button", { name: words.add })).toBeNull();
});

test("on a phone the direction line and the log buttons show their words, and the toast's Keep and Undo are named", async () => {
  const desktopWidth = window.innerWidth;
  window.innerWidth = 360;
  try {
    setup({ contact: due });
    const card = await openCard();
    for (const kind of ["message", "call", "meeting"] as const) {
      const button = await within(card).findByRole("button", { name: quick.logShown[kind] });
      expect(button.textContent).toBe(quick.logShown[kind]);
    }
    expect(within(card).getByRole("button", { name: quick.directionLine(quick.you, "Lena Hartmann") }).textContent).toContain(quick.you);

    replied(card);
    await toastSays(words.cleared(1));
    expect(toastButton(words.keep(1))).toBeDefined();
    expect(toastButton(copy.app.undo.button)).toBeDefined();
  } finally {
    window.innerWidth = desktopWidth;
  }
});

const row = copy.records.interactions.followUpRow;
const hintOf = (group: HTMLElement) =>
  (group.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join("");
const followUpRow = () => screen.queryByRole("radiogroup", { name: row.label });
const dayOnly = (days: number) => ({ at: `${dayText(new Date(Date.now() + days * dayMs).toISOString())}T00:00:00.000Z`, timed: false, note: null });

async function openForm(query: string) {
  await openAddress(`/interactions/new?${query}`);
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.interaction) });
}

test("the log form's Follow Up row starts on None, which sends no Follow-Up and keeps clearing as before", async () => {
  setup({ contact: due });
  await openForm(`contacts=${lena.id}`);
  const group = await screen.findByRole("radiogroup", { name: row.label });

  expect(within(group).getByRole("radio", { name: copy.common.none }).getAttribute("aria-checked")).toBe("true");
  expect(
    within(group)
      .getAllByRole("radio")
      .map((radio) => radio.textContent),
  ).toEqual([copy.common.none, row.ahead[1], row.ahead[3], row.ahead[7], row.choose]);
  expect(group.getAttribute("aria-describedby")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  await toastSays(words.cleared(1));
  expect(api.writes.find(({ method, url }) => method === "POST" && url === "/api/entities/interactions")?.body).not.toHaveProperty("followUp");
});

test("with an Application linked the chosen Follow-Up goes on it, the hint names it and the day, and its Contact is cleared as before", async () => {
  setup({ contact: due });
  await openForm(`contacts=${lena.id}&applications=${application.id}`);
  const group = await screen.findByRole("radiogroup", { name: row.label });

  fireEvent.click(within(group).getByRole("radio", { name: row.ahead[1] }));
  const hint = hintOf(group);
  expect(hint).toContain("Acme");
  expect(hint).not.toContain("Lena");
  expect(hint).toContain(formatDay(dayOnly(1).at.slice(0, 10)));
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  await toastSays(words.cleared(1));
  expect(stored("applications")).toEqual(dayOnly(1));
  expect(stored("contacts")).toBeNull();
});

test("with only a Contact linked the Follow-Up goes on the Contact", async () => {
  setup();
  await openForm(`contacts=${lena.id}`);
  const group = await screen.findByRole("radiogroup", { name: row.label });

  fireEvent.click(within(group).getByRole("radio", { name: row.ahead[7] }));
  expect(hintOf(group)).toBe(row.goesOn(["Lena Hartmann"], formatDay(dayOnly(7).at.slice(0, 10))));
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  await waitFor(() => expect(stored("contacts")).toEqual(dayOnly(7)));
});

test("with only an Organization linked there is no Follow Up row", async () => {
  setup();
  await openForm(`organizations=${acme.id}`);
  await within(screen.getByRole("group", { name: copy.terms.organization.title.many })).findByRole("link", { name: "Acme" });

  expect(followUpRow()).toBeNull();
});

test("Choose opens the Follow-Up's own day box, and the day typed there is the one saved", async () => {
  setup();
  await openForm(`contacts=${lena.id}`);
  const group = await screen.findByRole("radiogroup", { name: row.label });

  fireEvent.click(within(group).getByRole("radio", { name: row.choose }));
  expect(group.getAttribute("aria-describedby")).toBeNull();
  const day = (await screen.findByLabelText(row.label, { selector: "input" })) as HTMLInputElement;
  fireEvent.change(day, { target: { value: dayText(later.at) } });
  fireEvent.blur(day);
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  await waitFor(() => expect(stored("contacts")).toEqual(dayOnly(3)));
});

test("the day is worked out when Save is pressed, so Tomorrow chosen before midnight and saved after is the day after the save", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 8, 23, 59) });
  try {
    setup();
    await openForm(`contacts=${lena.id}`);
    const group = await screen.findByRole("radiogroup", { name: row.label });
    fireEvent.click(within(group).getByRole("radio", { name: row.ahead[1] }));

    vi.setSystemTime(new Date(2026, 11, 9, 0, 1));
    fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

    await waitFor(() => expect(stored("contacts")).toEqual({ at: "2026-12-10T00:00:00.000Z", timed: false, note: null }));
  } finally {
    vi.useRealTimers();
  }
});

test("for a planned Interaction the days count from its own day, and the hint says the day", async () => {
  setup();
  const planned = new Date(Date.now() + 10 * dayMs);
  planned.setHours(10, 0, 0, 0);
  await openForm(`contacts=${lena.id}`);
  await within(screen.getByRole("group", { name: copy.terms.contact.title.many })).findByRole("link", { name: "Lena Hartmann" });
  const when = screen.getByLabelText(quick.occurredAt) as HTMLInputElement;
  act(() => when.focus());
  fireEvent.change(when, { target: { value: localText(planned) } });
  act(() => screen.getByRole("button", { name: copy.common.save }).focus());
  const group = await screen.findByRole("radiogroup", { name: row.label });
  fireEvent.click(within(group).getByRole("radio", { name: row.ahead[3] }));

  const day = dayText(new Date(planned.getTime() + 3 * dayMs).toISOString());
  expect(hintOf(group)).toBe(row.goesOn(["Lena Hartmann"], formatDay(day)));
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));
  await waitFor(() => expect(stored("contacts")).toEqual({ at: `${day}T00:00:00.000Z`, timed: false, note: null }));
});

test("a Follow-Up chosen before every Application and Contact was unlinked is not sent", async () => {
  setup();
  await openForm(`contacts=${lena.id}&organizations=${acme.id}`);
  const group = await screen.findByRole("radiogroup", { name: row.label });
  fireEvent.click(within(group).getByRole("radio", { name: row.ahead[7] }));
  fireEvent.click(await screen.findByRole("button", { name: copy.records.relation.remove("Lena Hartmann") }));
  await waitFor(() => expect(followUpRow()).toBeNull());

  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));
  await waitFor(() => expect(api.writes.some(({ method, url }) => method === "POST" && url === "/api/entities/interactions")).toBe(true));
  expect(api.writes.find(({ method, url }) => method === "POST" && url === "/api/entities/interactions")?.body).not.toHaveProperty("followUp");
});

test("a refusal of the Follow-Up shows at the row and moves focus to it", async () => {
  setup();
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    url === "/api/entities/interactions" && init?.method === "POST" ? Response.json({ message: "Invalid", errors: { followUp: "Choose a day" } }, { status: 400 }) : served(url, init),
  );
  await openForm(`contacts=${lena.id}`);
  const group = await screen.findByRole("radiogroup", { name: row.label });
  fireEvent.click(within(group).getByRole("radio", { name: row.ahead[1] }));
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  await waitFor(() => expect(hintOf(group)).toContain("Choose a day"));
  expect(screen.getByRole("alert").textContent).toBe("Choose a day");
  expect(group.contains(document.activeElement)).toBe(true);
});
