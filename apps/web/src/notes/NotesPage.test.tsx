import { copy, dayOf, defaultListState, emptyEntityValues, type EntityRecord, formatWeekdayOf, listFieldsOf, nextReminder, noteType, optionLists, repeatWords, resolveEntityType, updatedKey } from "@nextrole/shared";
import { act, fireEvent, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, type Mock, test, vi } from "vitest";
import { browserTimeZone } from "../api/client";
import { api, openAddress, resetPage, serve, toastOf } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import { type NoteSegment, useShownNotes } from "./note-cards";

const words = copy.records.notes;
const past = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const ahead = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const dayOnly = (at: string) => ({ at, timed: false });

const text = (said: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: said }] }] });

function note(n: number, title: string, values: Record<string, unknown> = {}, edited = n): EntityRecord {
  const record = testRecord(n, { ...emptyEntityValues(noteType), title, repeat: "never", state: "open", ...values });
  return { ...record, createdAt: new Date(Date.UTC(2026, 10, n)).toISOString(), updatedAt: new Date(Date.UTC(2026, 10, edited)).toISOString() };
}

const ideas = note(1, "Ideas", { body: text("Ship the CLI first") }, 9);
const cv = note(2, "Update CV", { reminder: dayOnly(past(3)) }, 2);
const domain = note(3, "Renew the domain", { reminder: dayOnly(ahead(20)) }, 3);
const weekly = note(4, "Weekly review", { reminder: dayOnly(past(1)), repeat: "weekly" }, 4);
const booked = note(5, "Book a mock interview", { reminder: dayOnly(past(2)), state: "done" }, 5);
const seeded = [ideas, cv, domain, weekly, booked];

function setup(notes: EntityRecord[] = seeded) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  serve({ records: { notes: structuredClone(notes), contacts: [], organizations: [], applications: [], interactions: [] }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
}

beforeEach(() => setup());
afterEach(resetPage);

const cards = () => screen.queryAllByRole("listitem").filter((item) => item.hasAttribute("data-note-card"));
const cardTitles = () => cards().map((card) => card.querySelector("p")?.textContent);
const cardOf = (title: string) => {
  const card = cards().find((item) => item.querySelector("p")?.textContent === title);
  if (!card) throw new Error(`no card ${title}`);
  return card;
};

async function openNotes(path = "/notes") {
  await openAddress(path);
  await screen.findByRole("heading", { level: 1, name: noteType.labels.title.many });
  await waitFor(() => expect(cards().length).toBeGreaterThan(0));
}

const segment = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));

test("All lists every Note newest made first, a done Reminder in its place, as cards with a text preview and the reminder line", async () => {
  await openNotes();
  expect(cardTitles()).toEqual(["Book a mock interview", "Weekly review", "Renew the domain", "Update CV", "Ideas"]);
  expect(within(cardOf("Ideas")).getByText("Ship the CLI first")).toBeDefined();
  expect(within(cardOf("Ideas")).getByText("Ship the CLI first").className).toContain("normal-nums");
  expect(within(cardOf("Update CV")).getByText(copy.app.notifications.followUpDue.overdue(3))).toBeDefined();
  expect(cardOf("Update CV").querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("overdue");
  expect(cardOf("Weekly review").textContent).toContain(words.repeats("weekly"));
  expect(within(cardOf("Book a mock interview")).getByText(words.doneMark)).toBeDefined();
  expect(within(cardOf("Book a mock interview")).queryByRole("button", { name: words.markDone.label("Book a mock interview") })).toBeNull();
  expect(within(cardOf("Ideas")).getByRole("link", { name: "Ideas" }).getAttribute("href")).toBe(`/notes/${ideas.id}`);
});

const doneFold = () => screen.getByRole("button", { name: new RegExp(`^${words.groups.done}`) });

test("Reminders lists the open ones soonest first, with the done ones in a Done section closed until pressed; the choice lives in the URL", async () => {
  await openNotes();
  expect(screen.getAllByRole("radio").map((radio) => radio.textContent)).toEqual([words.segments.all, words.segments.notes, words.segments.reminders]);
  segment(words.segments.reminders);
  await waitFor(() => expect(cardTitles()).toEqual(["Update CV", "Weekly review", "Renew the domain"]));
  expect(new URLSearchParams(window.location.search).get("show")).toBe("reminders");
  expect(doneFold().getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(doneFold());
  await waitFor(() => expect(cardTitles()).toEqual(["Update CV", "Weekly review", "Renew the domain", "Book a mock interview"]));
  expect(doneFold().getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(doneFold());
  await waitFor(() => expect(cardTitles()).toEqual(["Update CV", "Weekly review", "Renew the domain"]));

  segment(words.segments.all);
  await waitFor(() => expect(cards()).toHaveLength(5));
  expect(new URLSearchParams(window.location.search).get("show")).toBeNull();
});

test("the Done section stays open while the page does, through a segment change and a search with no match, and names the list it opens", async () => {
  await openNotes("/notes?show=reminders");
  expect(doneFold().getAttribute("aria-controls")).toBeNull();
  fireEvent.click(doneFold());
  await waitFor(() => expect(doneFold().getAttribute("aria-expanded")).toBe("true"));
  expect(doneFold().getAttribute("aria-controls")).toBe(screen.getByRole("list", { name: noteType.labels.title.many }).id);

  segment(words.segments.all);
  await waitFor(() => expect(cards()).toHaveLength(5));
  segment(words.segments.reminders);
  await waitFor(() => expect(cardTitles()).toContain("Book a mock interview"));
  expect(doneFold().getAttribute("aria-expanded")).toBe("true");

  const search = screen.getByRole("textbox", { name: copy.lists.search.label });
  fireEvent.change(search, { target: { value: "no such note" } });
  expect(await screen.findByText(copy.lists.empty.noMatches)).toBeDefined();
  fireEvent.change(search, { target: { value: "" } });
  await waitFor(() => expect(cardTitles()).toContain("Book a mock interview"));
  expect(doneFold().getAttribute("aria-expanded")).toBe("true");
});

test("Reminders heads each group, Overdue, Upcoming and Done here, with its count", async () => {
  await openNotes("/notes?show=reminders");
  const heads = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
  expect(heads).toEqual([`${words.groups.overdue}2`, `${words.groups.upcoming}1`, `${words.groups.done}1`]);
  segment(words.segments.all);
  await waitFor(() => expect(cards()).toHaveLength(5));
  expect(screen.queryAllByRole("heading", { level: 2 })).toEqual([]);
});

test("a reload on a segment and a search keeps both", async () => {
  await openNotes("/notes?show=reminders&q=review");
  expect(cardTitles()).toEqual(["Weekly review"]);
  expect((screen.getByRole("textbox", { name: copy.lists.search.label }) as HTMLTextAreaElement).value).toBe("review");
});

test("search matches the title and the text", async () => {
  await openNotes();
  fireEvent.change(screen.getByRole("textbox", { name: copy.lists.search.label }), { target: { value: "cli" } });
  await waitFor(() => expect(cardTitles()).toEqual(["Ideas"]));
  fireEvent.change(screen.getByRole("textbox", { name: copy.lists.search.label }), { target: { value: "nothing like it" } });
  expect(await screen.findByText(copy.lists.empty.noMatches)).toBeDefined();
  fireEvent.click(within(screen.getByText(copy.lists.empty.noMatches).closest("div")?.parentElement as HTMLElement).getByRole("button", { name: copy.lists.empty.clear("search") }));
  await waitFor(() => expect(cards()).toHaveLength(5));
});

test("Reminders with only done ones says none is open above the closed Done section, and shows no empty state", async () => {
  setup([ideas, booked]);
  await openAddress("/notes?show=reminders");
  await waitFor(() => expect(doneFold().getAttribute("aria-expanded")).toBe("false"));
  expect(screen.getByText(words.empty.noneOpen)).toBeDefined();
  expect(screen.queryByText(words.empty.reminders.title)).toBeNull();
  expect(cards()).toHaveLength(0);
});

test("each segment has its own empty state, and New Note from Reminders starts on today", async () => {
  setup([ideas]);
  await openAddress("/notes?show=reminders");
  expect(await screen.findByText(words.empty.reminders.title)).toBeDefined();
  const fromEmpty = within(screen.getByText(words.empty.reminders.title).closest("div")?.parentElement as HTMLElement).getByRole("link", {
    name: copy.records.page.new(copy.terms.note),
  });
  fireEvent.click(fromEmpty);
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });
  expect(new URLSearchParams(window.location.search).get("reminder")).toBe(dayOf(new Date()));
  expect((screen.getByLabelText(words.reminder) as HTMLInputElement).value).toBe(dayOf(new Date()));
});

test("New Note sits in the page's toolbar beside search, as on the other list pages, and not in the top bar", async () => {
  await openNotes();
  const toolbar = document.querySelector("[data-slot=list-toolbar]") as HTMLElement;
  expect(within(toolbar).getByRole("link", { name: copy.records.page.new(copy.terms.note) }).getAttribute("href")).toBe("/notes/new");
  expect(within(document.querySelector("header") as HTMLElement).queryByRole("link", { name: copy.records.page.new(copy.terms.note) })).toBeNull();
  segment(words.segments.reminders);
  await waitFor(() => expect(within(toolbar).getByRole("link", { name: copy.records.page.new(copy.terms.note) }).getAttribute("href")).toBe(`/notes/new?reminder=${dayOf(new Date())}`));
});

test("with no Notes, All says so and offers New Note", async () => {
  setup([]);
  await openAddress("/notes");
  expect(await screen.findByText(words.empty.all.title)).toBeDefined();
});

test("Done on a one-time Reminder writes Done, says so, and hands focus to the next card's Done", async () => {
  await openNotes("/notes?show=reminders");
  const done = within(cardOf("Update CV")).getByRole("button", { name: words.markDone.label("Update CV") });
  act(() => done.focus());
  fireEvent.click(done);
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${cv.id}`, body: { state: "done" } }));
  expect(await screen.findByText(words.markDone.done("Update CV"))).toBeDefined();
  await waitFor(() => expect(cardTitles().slice(0, 2)).toEqual(["Weekly review", "Renew the domain"]));
  await waitFor(() => expect(document.activeElement).toBe(within(cardOf("Weekly review")).getByRole("button", { name: words.markDone.label("Weekly review") })));
});

test("Done on a repeating Reminder moves it to its next date and keeps it open", async () => {
  await openNotes("/notes?show=reminders");
  fireEvent.click(within(cardOf("Weekly review")).getByRole("button", { name: words.markDone.label("Weekly review") }));
  const next = nextReminder(weekly.values.reminder as { at: string; timed: boolean }, { repeat: "weekly", repeatDay: null, weekdays: [] }, dayOf(new Date()), browserTimeZone());
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${weekly.id}`, body: { ...next, state: "open" } }));
  const toast = toastOf(await screen.findByText(words.markDone.done("Weekly review")));
  await waitFor(() => expect(cardOf("Weekly review").querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("ahead"));
  expect(cardTitles()).toEqual(["Update CV", "Weekly review", "Renew the domain"]);
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/changes\/.+\/undo$/), expect.objectContaining({ method: "POST" })));
});

test("Done on a monthly Reminder sends the day of the month it keeps, so a short month does not move it for good", async () => {
  const monthly = note(6, "Pay rent", { reminder: dayOnly(past(1)), repeat: "monthly", repeatDay: 31 }, 6);
  setup([...seeded, monthly]);
  await openNotes("/notes?show=reminders");
  fireEvent.click(within(cardOf("Pay rent")).getByRole("button", { name: words.markDone.label("Pay rent") }));
  const next = nextReminder(dayOnly(past(1)), { repeat: "monthly", repeatDay: 31, weekdays: [] }, dayOf(new Date()), browserTimeZone());
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${monthly.id}`, body: { ...next, state: "open" } }));
  await screen.findByText(words.markDone.done("Pay rent"));
});

test("All heads pinned Notes Pinned and the rest Others, only while one is pinned, and marks a pinned card; Reminders ignores pins", async () => {
  setup([note(1, "Ideas", { body: text("Ship the CLI first"), pinned: true }, 9), cv, domain, weekly, booked]);
  await openNotes();
  expect(cardTitles()).toEqual(["Ideas", "Book a mock interview", "Weekly review", "Renew the domain", "Update CV"]);
  expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([`${words.groups.pinned}1`, `${words.groups.others}4`]);
  expect(within(cardOf("Ideas")).getByRole("img", { name: words.pin.pinned })).toBeDefined();
  expect(within(cardOf("Update CV")).queryByRole("img", { name: words.pin.pinned })).toBeNull();
  expect(screen.queryAllByRole("button", { name: new RegExp(`^${words.pin.pin}`) })).toEqual([]);
  segment(words.segments.reminders);
  await waitFor(() => expect(cardTitles()).toEqual(["Update CV", "Weekly review", "Renew the domain"]));
  expect(screen.queryByRole("heading", { level: 2, name: new RegExp(words.groups.pinned) })).toBeNull();
});

test("Notes lists the Notes with no date, pinned first under Pinned, and New Note there starts with no date", async () => {
  setup([note(1, "Ideas", { body: text("Ship the CLI first") }, 9), note(6, "Salary research", { pinned: true }, 6), cv, domain, weekly, booked]);
  await openNotes();
  segment(words.segments.notes);
  await waitFor(() => expect(cardTitles()).toEqual(["Salary research", "Ideas"]));
  expect(new URLSearchParams(window.location.search).get("show")).toBe("notes");
  expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([`${words.groups.pinned}1`, `${words.groups.others}1`]);
  expect(screen.getByRole("link", { name: copy.records.page.new(copy.terms.note) }).getAttribute("href")).toBe("/notes/new");
});

test("the Notes segment has its own empty state", async () => {
  setup([cv]);
  await openAddress("/notes?show=notes");
  expect(await screen.findByText(words.empty.notes.title)).toBeDefined();
});

test("Pin in a card's More is one write that moves the card under Pinned with an Undo toast, and Unpin moves it back", async () => {
  await openNotes();
  expect(screen.queryAllByRole("heading", { level: 2 })).toEqual([]);
  fireEvent.pointerDown(moreOf("Update CV"), { button: 0, ctrlKey: false });
  fireEvent.click(await screen.findByRole("menuitem", { name: words.pin.pin }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${cv.id}`, body: { pinned: true } }));
  await waitFor(() => expect(cardTitles()).toEqual(["Update CV", "Book a mock interview", "Weekly review", "Renew the domain", "Ideas"]));
  expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([`${words.groups.pinned}1`, `${words.groups.others}4`]);
  expect(within(cardOf("Update CV")).getByRole("img", { name: words.pin.pinned })).toBeDefined();
  const toast = toastOf(await screen.findByText(words.pin.done("Update CV")));
  expect(within(toast).getByRole("button", { name: copy.common.undo })).toBeDefined();
  await waitFor(() => expect(document.activeElement).toBe(moreOf("Update CV")));

  fireEvent.pointerDown(moreOf("Update CV"), { button: 0, ctrlKey: false });
  fireEvent.click(await screen.findByRole("menuitem", { name: words.pin.unpin }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${cv.id}`, body: { pinned: false } }));
  await waitFor(() => expect(cardTitles()).toEqual(["Book a mock interview", "Weekly review", "Renew the domain", "Update CV", "Ideas"]));
  expect(screen.queryAllByRole("heading", { level: 2 })).toEqual([]);
  expect(await screen.findByText(words.pin.undone("Update CV"))).toBeDefined();
});

const [, red] = testPalette as [(typeof testPalette)[number], (typeof testPalette)[number]];

test("Color in a card's More opens the Colors, and a pick is one write that tints the card where it stands", async () => {
  await openNotes();
  expect(cardOf("Update CV").hasAttribute("data-tint")).toBe(false);
  fireEvent.pointerDown(moreOf("Update CV"), { button: 0, ctrlKey: false });
  fireEvent.click(await screen.findByRole("menuitem", { name: words.color }));
  const dialog = await screen.findByRole("dialog", { name: copy.optionLists.colors.choose });
  const swatches = within(await within(dialog).findByRole("radiogroup")).getAllByRole("radio");
  expect(swatches.filter((swatch) => swatch.getAttribute("aria-checked") === "true").map((swatch) => swatch.getAttribute("aria-label"))).toEqual([copy.optionLists.colors.none]);
  fireEvent.click(within(dialog).getByRole("radio", { name: red.name }));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/notes/${cv.id}`, body: { color: red.id } }]));
  await waitFor(() => expect(cardOf("Update CV").style.getPropertyValue("--option-color")).toBe(red.color));
  expect(cardOf("Update CV").hasAttribute("data-tint")).toBe(true);
  expect(cardTitles()).toEqual(["Book a mock interview", "Weekly review", "Renew the domain", "Update CV", "Ideas"]);
});

test("No Color takes a card's color away, and the color it has sends nothing", async () => {
  setup([note(1, "Ideas", { color: red.id })]);
  await openNotes();
  fireEvent.pointerDown(moreOf("Ideas"), { button: 0, ctrlKey: false });
  fireEvent.click(await screen.findByRole("menuitem", { name: words.color }));
  fireEvent.click(await within(await screen.findByRole("dialog", { name: copy.optionLists.colors.choose })).findByRole("radio", { name: red.name }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: copy.optionLists.colors.choose })).toBeNull());
  expect(api.writes).toEqual([]);

  fireEvent.pointerDown(moreOf("Ideas"), { button: 0, ctrlKey: false });
  fireEvent.click(await screen.findByRole("menuitem", { name: words.color }));
  fireEvent.click(await within(await screen.findByRole("dialog", { name: copy.optionLists.colors.choose })).findByRole("radio", { name: copy.optionLists.colors.none }));
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/notes/${ideas.id}`, body: { color: null } }]));
  await waitFor(() => expect(cardOf("Ideas").hasAttribute("data-tint")).toBe(false));
});

test("Done on a repeating Reminder in All leaves its card where it was, with focus on its Done", async () => {
  await openNotes();
  const done = () => within(cardOf("Weekly review")).getByRole("button", { name: words.markDone.label("Weekly review") });
  act(() => done().focus());
  fireEvent.click(done());
  await screen.findByText(words.markDone.done("Weekly review"));
  await waitFor(() => expect(cardOf("Weekly review").querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("ahead"));
  expect(cardTitles()).toEqual(["Book a mock interview", "Weekly review", "Renew the domain", "Update CV", "Ideas"]);
  expect(document.activeElement).toBe(done());
});

test("Done on a one-time Reminder in All keeps its card in place, drawn as done, with focus on its More", async () => {
  await openNotes();
  const done = within(cardOf("Update CV")).getByRole("button", { name: words.markDone.label("Update CV") });
  act(() => done.focus());
  fireEvent.click(done);
  await waitFor(() => expect(within(cardOf("Update CV")).queryByText(words.doneMark)).not.toBeNull());
  expect(cardTitles()).toEqual(["Book a mock interview", "Weekly review", "Renew the domain", "Update CV", "Ideas"]);
  await waitFor(() => expect(document.activeElement).toBe(moreOf("Update CV")));
});

test("a segment change keeps the searched and sorted Notes and only cuts them again", async () => {
  const fields = listFieldsOf(resolveEntityType(noteType, [])).map((field) => (field.key === updatedKey && field.sortKey ? { ...field, sortKey: vi.fn(field.sortKey) } : field));
  const sortKey = fields.find((field) => field.key === updatedKey)?.sortKey as Mock;
  const data = { records: seeded, fields, context: { options: () => [], linked: () => [] } };
  const state = { ...defaultListState(resolveEntityType(noteType, [])), search: "e" };
  const { result, rerender } = renderHook(({ segment }: { segment: NoteSegment }) => useShownNotes(data, state, "2026-11-29", segment), { initialProps: { segment: "all" } });
  const sorted = sortKey.mock.calls.length;
  expect(sorted).toBeGreaterThan(0);

  rerender({ segment: "reminders" });
  expect(result.current?.map((record) => record.values.title)).toEqual(["Update CV", "Weekly review", "Renew the domain", "Book a mock interview"]);
  rerender({ segment: "notes" });
  expect(result.current?.map((record) => record.values.title)).toEqual(["Ideas"]);
  expect(sortKey.mock.calls.length).toBe(sorted);
});

test("Done and Mark Not Done each toast with Undo, which undoes that one change", async () => {
  await openNotes("/notes?show=reminders");
  fireEvent.click(within(cardOf("Update CV")).getByRole("button", { name: words.markDone.label("Update CV") }));
  const done = toastOf(await screen.findByText(words.markDone.done("Update CV")));
  fireEvent.click(within(done).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(undoCalls()).toHaveLength(1));

  fireEvent.click(doneFold());
  fireEvent.pointerDown(within(await waitFor(() => cardOf("Book a mock interview"))).getByRole("button", { name: words.more("Book a mock interview") }), { button: 0, ctrlKey: false });
  fireEvent.click(await screen.findByRole("menuitem", { name: words.markNotDone.label }));
  const reopened = toastOf(await screen.findByText(words.markNotDone.done("Book a mock interview")));
  fireEvent.click(within(reopened).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(undoCalls()).toHaveLength(2));
  expect(new Set(undoCalls()).size).toBe(2);
});

const undoCalls = () => api.fetch.mock.calls.map(([url]) => String(url)).filter((url) => /^\/api\/changes\/.+\/undo$/.test(url));

test("Mark as Not Done in the Done section moves the card back up among the open ones with focus on its More, and Delete goes at once with Undo on its toast", async () => {
  await openNotes("/notes?show=reminders");
  fireEvent.click(doneFold());
  fireEvent.pointerDown(await waitFor(() => moreOf("Book a mock interview")), { button: 0, ctrlKey: false });
  fireEvent.click(await screen.findByRole("menuitem", { name: words.markNotDone.label }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${booked.id}`, body: { state: "open" } }));
  await waitFor(() => expect(cardTitles()).toEqual(["Update CV", "Book a mock interview", "Weekly review", "Renew the domain"]));
  expect(screen.queryByRole("button", { name: new RegExp(`^${words.groups.done}`) })).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(moreOf("Book a mock interview")));

  segment(words.segments.all);
  await waitFor(() => expect(cards()).toHaveLength(5));
  fireEvent.pointerDown(within(cardOf("Ideas")).getByRole("button", { name: words.more("Ideas") }), { button: 0, ctrlKey: false });
  fireEvent.click(await screen.findByRole("menuitem", { name: copy.records.delete.action(noteType.labels) }));
  const toast = toastOf(await screen.findByText(copy.changes.deleted(copy.terms.note, "Ideas")));
  expect(api.writes).toContainEqual({ method: "DELETE", url: `/api/entities/notes/${ideas.id}`, body: undefined });
  await waitFor(() => expect(cardTitles()).not.toContain("Ideas"));
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/changes\/.+\/undo$/), expect.objectContaining({ method: "POST" })));
});

test("a Note's page offers Mark as Done in its header while open and dated, and has no Mentioned In", async () => {
  await openAddress(`/notes/${cv.id}`);
  await screen.findByRole("heading", { level: 1, name: "Update CV" });
  fireEvent.click(screen.getByRole("button", { name: words.markDone.tooltip }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${cv.id}`, body: { state: "done" } }));
  await waitFor(() => expect(screen.queryByRole("button", { name: words.markDone.tooltip })).toBeNull());
  expect(screen.queryByText(copy.records.mentions.title)).toBeNull();
  expect(api.fetch).not.toHaveBeenCalledWith(expect.stringMatching(/^\/api\/mentions/), expect.anything());
});

const headerWhen = () => document.querySelector("[data-slot=record-facts] [data-slot=note-when]");

test("a Note's header says what its card says beside the date: overdue in the overdue tone, a repeat, and Done once done", async () => {
  await openAddress(`/notes/${cv.id}`);
  await screen.findByRole("heading", { level: 1, name: "Update CV" });
  await waitFor(() => expect(headerWhen()?.textContent).toBe(copy.app.notifications.followUpDue.overdue(3)));
  expect(headerWhen()?.getAttribute("data-tone")).toBe("overdue");
  fireEvent.click(screen.getByRole("button", { name: words.markDone.tooltip }));
  await waitFor(() => expect(headerWhen()?.textContent).toBe(words.doneMark));
  expect(headerWhen()?.getAttribute("data-tone")).toBe("done");

  await openAddress(`/notes/${weekly.id}`);
  await screen.findByRole("heading", { level: 1, name: "Weekly review" });
  await waitFor(() => expect(headerWhen()?.textContent).toBe([copy.app.notifications.followUpDue.overdue(1), words.repeats("weekly")].join(copy.common.separator)));
});

test("a Reminder ahead has no words beside its date unless it repeats, and a Note with no date has none", async () => {
  await openAddress(`/notes/${domain.id}`);
  await screen.findByRole("heading", { level: 1, name: "Renew the domain" });
  expect(headerWhen()).toBeNull();

  await openAddress(`/notes/${ideas.id}`);
  await screen.findByRole("heading", { level: 1, name: "Ideas" });
  expect(headerWhen()).toBeNull();
});

test("a new date on a done Note shows it open again at once, as the api writes", async () => {
  await openAddress(`/notes/${booked.id}`);
  await screen.findByRole("heading", { level: 1, name: "Book a mock interview" });
  expect(screen.queryByRole("button", { name: words.markDone.tooltip })).toBeNull();
  const day = screen.getByLabelText(words.reminder);
  fireEvent.focus(day);
  fireEvent.change(day, { target: { value: dayOf(new Date(ahead(5))) } });
  fireEvent.blur(day);
  expect(await screen.findByRole("button", { name: words.markDone.tooltip })).toBeDefined();
});

test("a new time on a monthly Reminder that keeps the 31st sends that day with it, so the next month is the 31st again; a new day does not", async () => {
  const at = new Date(ahead(3));
  at.setHours(9, 0, 0, 0);
  const rent = note(6, "Pay rent", { reminder: { at: at.toISOString(), timed: true }, repeat: "monthly", repeatDay: 31 }, 6);
  setup([...seeded, rent]);
  await openAddress(`/notes/${rent.id}`);
  await screen.findByRole("heading", { level: 1, name: "Pay rent" });

  const time = screen.getByLabelText(copy.fields.dayTime.timeLabel(words.reminder));
  act(() => time.focus());
  fireEvent.change(time, { target: { value: "17:30" } });
  fireEvent.blur(time);
  const later = new Date(at);
  later.setHours(17, 30);
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/notes/${rent.id}`, body: { reminder: { at: later.toISOString(), timed: true }, repeatDay: 31 } }]));

  const day = screen.getByLabelText(words.reminder);
  const next = new Date(later);
  next.setDate(next.getDate() + 1);
  fireEvent.focus(day);
  fireEvent.change(day, { target: { value: dayOf(next) } });
  fireEvent.blur(day);
  await waitFor(() => expect(api.writes).toHaveLength(2));
  expect(api.writes[1]?.body).toHaveProperty("reminder");
  expect(api.writes[1]?.body).not.toHaveProperty("repeatDay");
});

test("a dated Note's page has a labeled Repeat in Details and no State control; a done one reopens from More", async () => {
  await openAddress(`/notes/${booked.id}`);
  await screen.findByRole("heading", { level: 1, name: "Book a mock interview" });
  expect(screen.getByRole("radiogroup", { name: words.repeat })).toBeDefined();
  expect(screen.getByText(words.repeat, { selector: "label span" })).toBeDefined();
  expect(screen.queryByRole("radiogroup", { name: words.state })).toBeNull();
  expect(screen.queryByText(copy.common.components.record.noFields)).toBeNull();

  fireEvent.pointerDown(screen.getByRole("button", { name: copy.common.moreActions }), { button: 0, ctrlKey: false });
  fireEvent.click(await screen.findByRole("menuitem", { name: words.markNotDone.label }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${booked.id}`, body: { state: "open" } }));
  expect(await screen.findByRole("button", { name: words.markDone.tooltip })).toBeDefined();
});

test("a Note's Color is a row in its Details that opens the Colors, a pick is one write, and the page's More has no Color", async () => {
  await openAddress(`/notes/${ideas.id}`);
  await screen.findByRole("heading", { level: 1, name: "Ideas" });
  const row = screen.getByRole("combobox", { name: words.color });
  expect(row.textContent).toBe(copy.common.none);
  fireEvent.click(row);
  fireEvent.click(await within(await screen.findByRole("dialog", { name: copy.optionLists.colors.choose })).findByRole("radio", { name: red.name }));
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/notes/${ideas.id}`, body: { color: red.id } }]));
  await waitFor(() => expect(screen.getByRole("combobox", { name: words.color }).textContent).toBe(red.name));

  fireEvent.pointerDown(screen.getByRole("button", { name: copy.common.moreActions }), { button: 0, ctrlKey: false });
  await screen.findByRole("menuitem", { name: copy.records.delete.action(noteType.labels) });
  expect(screen.queryByRole("menuitem", { name: words.color })).toBeNull();
});

test("a colored Note's text box on its page is tinted by its color, as its card is", async () => {
  setup([note(1, "Ideas", { body: text("Ship the CLI first"), color: red.id }, 9)]);
  await openAddress(`/notes/${testId(1)}`);
  await screen.findByRole("heading", { level: 1, name: "Ideas" });
  const frame = await waitFor(() => document.querySelector("[data-slot=tall-notes] [data-slot=rich-text-frame][data-tint]") as HTMLElement);
  expect(frame.style.getPropertyValue("--option-color")).toBe(red.color);
});

test("a Note with no date offers Add Reminder in place of a bare date box, and its Details holds only Color", async () => {
  await openAddress(`/notes/${ideas.id}`);
  await screen.findByRole("heading", { level: 1, name: "Ideas" });
  expect(screen.queryByLabelText(words.reminder)).toBeNull();
  expect(screen.getByText(copy.records.page.detailsTitle)).toBeDefined();
  expect(screen.queryByRole("radiogroup", { name: words.repeat })).toBeNull();
  expect(screen.queryByRole("toolbar", { name: words.weekdays })).toBeNull();
  expect(screen.getByRole("combobox", { name: words.color })).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: copy.records.page.addFact(words.reminder) }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(words.reminder)));
});

test("a weekly Reminder's Details shows the seven days under Repeat, its date's own day pressed until days are chosen; a pick is one write and does not move the date", async () => {
  await openAddress(`/notes/${weekly.id}`);
  await screen.findByRole("heading", { level: 1, name: "Weekly review" });
  const days = within(screen.getByRole("toolbar", { name: words.weekdays })).getAllByRole("button");
  expect(days.map((day) => day.getAttribute("aria-label"))).toEqual([0, 1, 2, 3, 4, 5, 6].map((day) => formatWeekdayOf(day, "long")));
  const own = new Date(past(1)).getDay();
  expect(days.map((day) => day.getAttribute("aria-pressed") === "true")).toEqual(days.map((_, index) => index === own));

  const other = (own + 2) % 7;
  fireEvent.click(days[other] as HTMLElement);
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/notes/${weekly.id}`, body: { weekdays: [own, other].toSorted((a, b) => a - b) } }]));
  await waitFor(() => expect(headerWhen()?.textContent).toContain(repeatWords("weekly", [own, other].toSorted((a, b) => a - b))));
});

test("pressing the only chosen day sends nothing, and days show only while Repeat is Weekly", async () => {
  await openAddress(`/notes/${weekly.id}`);
  await screen.findByRole("heading", { level: 1, name: "Weekly review" });
  const own = new Date(past(1)).getDay();
  fireEvent.click(within(screen.getByRole("toolbar", { name: words.weekdays })).getAllByRole("button")[own] as HTMLElement);
  fireEvent.click(screen.getByRole("radio", { name: copy.optionLists.fixed.repeats.daily }));
  await waitFor(() => expect(screen.queryByRole("toolbar", { name: words.weekdays })).toBeNull());
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/notes/${weekly.id}`, body: { repeat: "daily" } }]);
});

test("a Note's page says when it was edited, with the exact time and when it was made in its tooltip; New has none", async () => {
  await openAddress(`/notes/${ideas.id}`);
  await screen.findByRole("heading", { level: 1, name: "Ideas" });
  const line = await waitFor(() => document.querySelector("[data-slot=note-edited]") as HTMLElement);
  expect(line.textContent).toContain(words.edited(""));
  expect(line.getAttribute("title")).toContain(words.created(""));
  expect(screen.getByText(line.getAttribute("title") ?? "")).toBeDefined();

  await openAddress("/notes/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });
  expect(document.querySelector("[data-slot=note-edited]")).toBeNull();
});

test("a Note never edited says when it was made instead", async () => {
  await openAddress(`/notes/${cv.id}`);
  await screen.findByRole("heading", { level: 1, name: "Update CV" });
  const line = await waitFor(() => document.querySelector("[data-slot=note-edited]") as HTMLElement);
  expect(line.textContent).toContain(words.created(""));
  expect(line.textContent).not.toContain(words.edited(""));
  expect(line.getAttribute("title")).not.toContain(words.edited(""));
});

const moreOf = (title: string) => within(cardOf(title)).getByRole("button", { name: words.more(title) });

test("deleting the only Note hands focus to the empty state's New Note", async () => {
  setup([ideas]);
  await openNotes();
  act(() => moreOf("Ideas").focus());
  fireEvent.pointerDown(moreOf("Ideas"), { button: 0, ctrlKey: false });
  fireEvent.click(await screen.findByRole("menuitem", { name: copy.records.delete.action(noteType.labels) }));
  expect(await screen.findByText(words.empty.all.title)).toBeDefined();
  const emptyState = screen.getByText(words.empty.all.title).closest("div")?.parentElement as HTMLElement;
  await waitFor(() => expect(document.activeElement).toBe(within(emptyState).getByRole("link", { name: copy.records.page.new(copy.terms.note) })));
});

function answerUndo(restore: () => void) {
  const served = api.fetch.getMockImplementation();
  api.fetch.mockImplementation(async (url: string, init?: RequestInit) => {
    if (init?.method !== "POST" || !/^\/api\/changes\/.+\/undo$/.test(url)) return served?.(url, init) as Promise<Response>;
    restore();
    return Response.json({ undone: { id: "change-undone", label: copy.changes.deleted(copy.terms.note, "Renew the domain") } });
  });
}

test("Delete from a card's More hands focus to the next card's More, and its toast's Undo brings the card back with focus on its More", async () => {
  await openNotes();
  answerUndo(() => {
    api.records.notes = [...(api.records.notes ?? []), structuredClone(domain)];
  });
  act(() => moreOf("Renew the domain").focus());
  fireEvent.pointerDown(moreOf("Renew the domain"), { button: 0, ctrlKey: false });
  fireEvent.click(await screen.findByRole("menuitem", { name: copy.records.delete.action(noteType.labels) }));
  await waitFor(() => expect(cardTitles()).not.toContain("Renew the domain"));
  await waitFor(() => expect(document.activeElement).toBe(moreOf("Update CV")));

  const toast = toastOf(await screen.findByText(copy.changes.deleted(copy.terms.note, "Renew the domain")));
  const undo = within(toast).getByRole("button", { name: copy.common.undo });
  act(() => undo.focus());
  fireEvent.click(undo);
  await waitFor(() => expect(cardTitles()).toContain("Renew the domain"));
  await waitFor(() => expect(document.activeElement).toBe(moreOf("Renew the domain")));
});

test("focus moved elsewhere while Done is on its way drops the hand-off, so a later change pulls nothing", async () => {
  await openNotes("/notes?show=reminders");
  const search = screen.getByRole("textbox", { name: copy.lists.search.label });
  act(() => search.focus());
  fireEvent.click(within(cardOf("Update CV")).getByRole("button", { name: words.markDone.label("Update CV") }));
  await waitFor(() => expect(cardTitles()[0]).toBe("Weekly review"));
  expect(document.activeElement).toBe(search);

  act(() => search.blur());
  segment(words.segments.all);
  await waitFor(() => expect(cards()).toHaveLength(5));
  expect(document.activeElement).toBe(document.body);
});

function failNotePatches() {
  const served = api.fetch.getMockImplementation();
  api.fetch.mockImplementation(async (url: string, init?: RequestInit) =>
    init?.method === "PATCH" && url.startsWith("/api/entities/notes/") ? Response.json({ message: copy.common.unexpectedError }, { status: 500 }) : (served?.(url, init) as Promise<Response>),
  );
}

const errorToasts = () => [...document.querySelectorAll("[data-sonner-toast]")].filter((toast) => toast.textContent?.includes(words.markDone.error));

test("a failed Done shows one error, and the card and the focus on its Done stay", async () => {
  await openNotes("/notes?show=reminders");
  failNotePatches();
  const done = within(cardOf("Update CV")).getByRole("button", { name: words.markDone.label("Update CV") });
  act(() => done.focus());
  fireEvent.click(done);

  await waitFor(() => expect(errorToasts()).toHaveLength(1));
  expect(cardTitles()).toContain("Update CV");
  expect(document.activeElement).toBe(within(cardOf("Update CV")).getByRole("button", { name: words.markDone.label("Update CV") }));
});

test("Ctrl+Z after Done undoes it", async () => {
  await openNotes("/notes?show=reminders");
  fireEvent.click(within(cardOf("Update CV")).getByRole("button", { name: words.markDone.label("Update CV") }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${cv.id}`, body: { state: "done" } }));

  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith("/api/changes/undo-latest", expect.objectContaining({ method: "POST" })));
});
