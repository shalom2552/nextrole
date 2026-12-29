import {
  changeToast,
  copy,
  dayOf,
  dayOnlyAt,
  defaultListState,
  emptyEntityValues,
  type EntityRecord,
  type EntityReferences,
  formatWeekdayOf,
  listFieldsOf,
  nextReminder,
  noteType,
  optionLists,
  type Reminder,
  type RichTextDoc,
  readReminder,
  resolveEntityType,
  updatedKey,
} from "@nextrole/shared";
import { act, fireEvent, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, type Mock, onTestFinished, test, vi } from "vitest";
import { browserTimeZone } from "../api/client";
import { api, openAddress, resetPage, serve, toastOf } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { whenTones } from "../components/when-tone";
import { fakeViewsApi } from "../views/fake-api";
import { type NoteSegment, useShownNotes } from "./note-cards";

const words = copy.records.notes;
const past = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const ahead = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const dayOnly = (at: string) => ({ at: dayOnlyAt(dayOf(new Date(at))), timed: false });

const text = (said: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: said }] }] });

function note(n: number, title: string, { repeat = "never", days = [], anchor = null, ...values }: Record<string, unknown> = {}, edited = n): EntityRecord {
  const when = values.reminder as { at: string; timed: boolean } | undefined;
  const reminder = when ? { ...when, repeat, days, anchor } : null;
  const record = testRecord(n, { ...emptyEntityValues(noteType), title, state: "open", ...values, reminder });
  return { ...record, createdAt: new Date(Date.UTC(2026, 10, n)).toISOString(), updatedAt: new Date(Date.UTC(2026, 10, edited)).toISOString() };
}

const ideas = note(1, "Ideas", { body: text("Ship the CLI first") }, 9);
const cv = note(2, "Update CV", { reminder: dayOnly(past(3)) }, 2);
const domain = note(3, "Renew the domain", { reminder: dayOnly(ahead(20)) }, 3);
const weekly = note(4, "Weekly review", { reminder: dayOnly(past(1)), repeat: "weekly" }, 4);
const booked = note(5, "Book a mock interview", { reminder: dayOnly(past(2)), state: "done" }, 5);
const seeded = [ideas, cv, domain, weekly, booked];

function setup(notes: EntityRecord[] = seeded, references: Record<string, Partial<EntityReferences>> = {}) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  serve({
    records: { notes: structuredClone(notes), contacts: [], organizations: [], applications: [], interactions: [] },
    fallback: fakeViewsApi([], lists.fetch).fetch,
    lists: lists.lists,
    references,
  });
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
  expect(within(cardOf("Update CV")).getByText(copy.app.notifications.followUpDue.overdue(3))).toBeDefined();
  expect(cardOf("Update CV").querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("overdue");
  expect(cardOf("Weekly review").textContent).toContain(words.rule.every(1, words.rule.units.weekly));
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
  expect(reminderSwitch().getAttribute("aria-checked")).toBe("true");
  expect(stateWords()).toBeNull();
});

test("New Note sits in the page's toolbar beside search, as on the other list pages, and not in the top bar", async () => {
  await openNotes();
  const toolbar = document.querySelector("[data-slot=list-toolbar]") as HTMLElement;
  expect(
    within(toolbar)
      .getByRole("link", { name: copy.records.page.new(copy.terms.note) })
      .getAttribute("href"),
  ).toBe("/notes/new");
  expect(within(document.querySelector("header") as HTMLElement).queryByRole("link", { name: copy.records.page.new(copy.terms.note) })).toBeNull();
  segment(words.segments.reminders);
  await waitFor(() =>
    expect(
      within(toolbar)
        .getByRole("link", { name: copy.records.page.new(copy.terms.note) })
        .getAttribute("href"),
    ).toBe(`/notes/new?reminder=${dayOf(new Date())}`),
  );
});

test("on a phone the segments sit above the search row, where other lists keep their view tabs", async () => {
  const width = window.innerWidth;
  window.innerWidth = 390;
  try {
    await openNotes();
    const toolbar = document.querySelector("[data-slot=list-toolbar]") as HTMLElement;
    const segments = within(toolbar).getByRole("radiogroup");
    const search = within(toolbar).getByRole("textbox");

    expect(segments.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  } finally {
    window.innerWidth = width;
  }
});

const touch = { pointerId: 1, pointerType: "touch", isPrimary: true, button: 0, clientY: 300 };

function swipe(on: Element, from: number, to: number, dy = 0) {
  fireEvent.pointerDown(on, { ...touch, clientX: from });
  fireEvent.pointerMove(window, { ...touch, clientX: (from + to) / 2, clientY: touch.clientY + dy / 2 });
  fireEvent.pointerUp(window, { ...touch, clientX: to, clientY: touch.clientY + dy });
}

const shownSegment = () => new URLSearchParams(window.location.search).get("show");

test("on a phone a sideways swipe on the cards moves to the next or previous segment, and an upward drag does not", async () => {
  vi.stubGlobal("innerWidth", 390);
  await openNotes();

  swipe(cardOf("Ideas"), 300, 150);
  await waitFor(() => expect(shownSegment()).toBe("notes"));
  swipe(cardOf("Ideas"), 300, 150);
  await waitFor(() => expect(shownSegment()).toBe("reminders"));
  await waitFor(() => expect(screen.getByRole("radio", { name: words.segments.reminders }).getAttribute("aria-checked")).toBe("true"));

  swipe(cardOf("Update CV"), 200, 190, -200);
  await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
  expect(shownSegment()).toBe("reminders");

  swipe(cardOf("Update CV"), 150, 300);
  await waitFor(() => expect(shownSegment()).toBe("notes"));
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
  expect(await screen.findByText(changeToast({ kind: "done", thing: copy.terms.reminder }) as string)).toBeDefined();
  await waitFor(() => expect(cardTitles().slice(0, 2)).toEqual(["Weekly review", "Renew the domain"]));
  await waitFor(() => expect(document.activeElement).toBe(within(cardOf("Weekly review")).getByRole("button", { name: words.markDone.label("Weekly review") })));
});

test("Done on a repeating Reminder moves it to its next date and keeps it open", async () => {
  await openNotes("/notes?show=reminders");
  fireEvent.click(within(cardOf("Weekly review")).getByRole("button", { name: words.markDone.label("Weekly review") }));
  const next = nextReminder(readReminder(weekly.values.reminder) as Reminder, dayOf(new Date()), browserTimeZone(), "monday");
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${weekly.id}`, body: { reminder: next, state: "open" } }));
  const toast = toastOf(await screen.findByText(changeToast({ kind: "done", thing: copy.terms.reminder }) as string));
  await waitFor(() => expect(cardOf("Weekly review").querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("ahead"));
  expect(cardTitles()).toEqual(["Update CV", "Weekly review", "Renew the domain"]);
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/changes\/.+\/undo$/), expect.objectContaining({ method: "POST" })));
});

test("Done on a monthly Reminder sends the day of the month it keeps, so a short month does not move it for good", async () => {
  const monthly = note(6, "Pay rent", { reminder: dayOnly(past(1)), repeat: "monthly", anchor: 31 }, 6);
  setup([...seeded, monthly]);
  await openNotes("/notes?show=reminders");
  fireEvent.click(within(cardOf("Pay rent")).getByRole("button", { name: words.markDone.label("Pay rent") }));
  const next = nextReminder(readReminder(monthly.values.reminder) as Reminder, dayOf(new Date()), browserTimeZone(), "monday");
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${monthly.id}`, body: { reminder: next, state: "open" } }));
  await screen.findByText(changeToast({ kind: "done", thing: copy.terms.reminder }) as string);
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
  fireEvent.click(moreOf("Update CV"));
  fireEvent.click(await screen.findByRole("menuitem", { name: words.pin.pin }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${cv.id}`, body: { pinned: true } }));
  await waitFor(() => expect(cardTitles()).toEqual(["Update CV", "Book a mock interview", "Weekly review", "Renew the domain", "Ideas"]));
  expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([`${words.groups.pinned}1`, `${words.groups.others}4`]);
  expect(within(cardOf("Update CV")).getByRole("img", { name: words.pin.pinned })).toBeDefined();
  const toast = toastOf(await screen.findByText(changeToast({ kind: "pinned", thing: copy.terms.note }) as string));
  expect(within(toast).getByRole("button", { name: copy.common.undo })).toBeDefined();
  await waitFor(() => expect(document.activeElement).toBe(moreOf("Update CV")));

  fireEvent.click(moreOf("Update CV"));
  fireEvent.click(await screen.findByRole("menuitem", { name: words.pin.unpin }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${cv.id}`, body: { pinned: false } }));
  await waitFor(() => expect(cardTitles()).toEqual(["Book a mock interview", "Weekly review", "Renew the domain", "Update CV", "Ideas"]));
  expect(screen.queryAllByRole("heading", { level: 2 })).toEqual([]);
  expect(await screen.findByText(changeToast({ kind: "unpinned", thing: copy.terms.note }) as string)).toBeDefined();
});

const [, red] = testPalette as [(typeof testPalette)[number], (typeof testPalette)[number]];

test("Color in a card's More opens the Colors, and a pick is one write that tints the card where it stands", async () => {
  await openNotes();
  expect(cardOf("Update CV").hasAttribute("data-tint")).toBe(false);
  fireEvent.click(moreOf("Update CV"));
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
  fireEvent.click(moreOf("Ideas"));
  fireEvent.click(await screen.findByRole("menuitem", { name: words.color }));
  fireEvent.click(await within(await screen.findByRole("dialog", { name: copy.optionLists.colors.choose })).findByRole("radio", { name: red.name }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: copy.optionLists.colors.choose })).toBeNull());
  expect(api.writes).toEqual([]);

  fireEvent.click(moreOf("Ideas"));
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
  await screen.findByText(changeToast({ kind: "done", thing: copy.terms.reminder }) as string);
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
  const done = toastOf(await screen.findByText(changeToast({ kind: "done", thing: copy.terms.reminder }) as string));
  fireEvent.click(within(done).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(undoCalls()).toHaveLength(1));

  fireEvent.click(doneFold());
  fireEvent.click(within(await waitFor(() => cardOf("Book a mock interview"))).getByRole("button", { name: words.more("Book a mock interview") }));
  fireEvent.click(await screen.findByRole("menuitem", { name: words.markNotDone.label }));
  const reopened = toastOf(await screen.findByText(changeToast({ kind: "reopened", thing: copy.terms.reminder }) as string));
  fireEvent.click(within(reopened).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(undoCalls()).toHaveLength(2));
  expect(new Set(undoCalls()).size).toBe(2);
});

const undoCalls = () => api.fetch.mock.calls.map(([url]) => String(url)).filter((url) => /^\/api\/changes\/.+\/undo$/.test(url));

test("Mark as Not Done in the Done section moves the card back up among the open ones with focus on its More, and Delete goes at once with Undo on its toast", async () => {
  await openNotes("/notes?show=reminders");
  fireEvent.click(doneFold());
  fireEvent.click(await waitFor(() => moreOf("Book a mock interview")));
  fireEvent.click(await screen.findByRole("menuitem", { name: words.markNotDone.label }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${booked.id}`, body: { state: "open" } }));
  await waitFor(() => expect(cardTitles()).toEqual(["Update CV", "Book a mock interview", "Weekly review", "Renew the domain"]));
  expect(screen.queryByRole("button", { name: new RegExp(`^${words.groups.done}`) })).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(moreOf("Book a mock interview")));

  segment(words.segments.all);
  await waitFor(() => expect(cards()).toHaveLength(5));
  fireEvent.click(within(cardOf("Ideas")).getByRole("button", { name: words.more("Ideas") }));
  fireEvent.click(await screen.findByRole("menuitem", { name: copy.records.delete.action(noteType.labels) }));
  const toast = toastOf(await screen.findByText(changeToast({ kind: "deleted", thing: copy.terms.note }) as string));
  expect(api.writes).toContainEqual({ method: "DELETE", url: `/api/entities/notes/${ideas.id}`, body: undefined });
  await waitFor(() => expect(cardTitles()).not.toContain("Ideas"));
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/changes\/.+\/undo$/), expect.objectContaining({ method: "POST" })));
});

test("Archive on a card's More menu archives the note and the card leaves the page", async () => {
  await openNotes();
  fireEvent.click(moreOf("Ideas"));
  fireEvent.click(await screen.findByRole("menuitem", { name: copy.records.archiving.archive(noteType.labels) }));

  await waitFor(() => expect(api.writes).toContainEqual(expect.objectContaining({ method: "POST", url: `/api/entities/notes/${ideas.id}/archive` })));
  await waitFor(() => expect(cardTitles()).not.toContain("Ideas"));
});

const reminderCard = () => screen.getAllByRole("region", { name: words.reminder }).at(-1) as HTMLElement;
const reminderSwitch = () => within(reminderCard()).getByRole("switch", { name: words.reminder });
const stateWords = () => reminderCard().querySelector("[data-slot=reminder-state]")?.textContent ?? null;
const markDone = () => screen.queryAllByRole("button", { name: words.markDone.tooltip }).at(-1) ?? null;
const markNotDone = () => screen.queryAllByRole("button", { name: words.markNotDone.label }).at(-1) ?? null;
const timeLabel = copy.fields.dayTime.timeLabel(words.reminder);

async function openReminder(record: EntityRecord) {
  await openAddress(`/notes/${record.id}`);
  await screen.findByRole("heading", { level: 1, name: String(record.values.title) });
  return reminderCard();
}

const openRepeat = () => fireEvent.click(within(reminderCard()).getByRole("button", { name: new RegExp(`^${words.repeat}`) }));

const leaveReminder = () => act(() => screen.getByRole("button", { name: copy.common.moreActions }).focus());

test("a Note's page has Mark as Done before More; pressed it turns to Mark as Not Done, pressed, with its done mark, with focus on it; it asks what mentions it, as any linkable record", async () => {
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
  onTestFinished(() => width.mockRestore());
  await openAddress(`/notes/${cv.id}`);
  await screen.findByRole("heading", { level: 1, name: "Update CV" });
  const done = markDone() as HTMLElement;
  expect(done.closest("[data-slot=reminder]")).toBeNull();
  expect(done.textContent).toBe(words.markDone.button);
  expect(done.nextElementSibling).toBe(screen.getByRole("button", { name: copy.common.moreActions }));
  expect(done.getAttribute("aria-pressed")).toBe("false");
  act(() => done.focus());
  fireEvent.click(done);
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${cv.id}`, body: { state: "done" } }));
  await waitFor(() => expect(markNotDone()).not.toBeNull());
  expect(markDone()).toBeNull();
  expect(markNotDone()?.querySelector("[data-slot=done-mark]")).not.toBeNull();
  expect(markNotDone()?.getAttribute("aria-pressed")).toBe("true");
  expect(document.activeElement).toBe(markNotDone());
  expect(api.fetch).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/mentions/), expect.anything());
});

test("on a phone a Note's Mark as Done is only its icon, the size of More beside it, so the name keeps the width", async () => {
  const width = window.innerWidth;
  window.innerWidth = 390;
  try {
    await openAddress(`/notes/${cv.id}`);
    await screen.findByRole("heading", { level: 1, name: "Update CV" });
    const done = markDone() as HTMLElement;
    expect(done.textContent).toBe("");
    expect(done.querySelector("svg")).not.toBeNull();
    expect(done.dataset.size).toBe(screen.getByRole("button", { name: copy.common.moreActions }).dataset.size);
  } finally {
    window.innerWidth = width;
  }
});

test("a Note's Reminder card heads its state as its card says it, in the same tone: overdue, then Done once done", async () => {
  await openAddress(`/notes/${cv.id}`);
  await screen.findByRole("heading", { level: 1, name: "Update CV" });
  await waitFor(() => expect(stateWords()).toBe(copy.app.notifications.followUpDue.overdue(3)));
  expect(reminderCard().querySelector("[data-slot=reminder-state]")?.className).toContain(whenTones.overdue);
  fireEvent.click(markDone() as HTMLElement);
  await waitFor(() => expect(stateWords()).toBe(words.doneMark));
  expect(reminderCard().querySelector("[data-slot=reminder-state]")?.className).toContain(whenTones.done);
});

test("a Reminder ahead heads no state, and a Note with no date has its switch off, only the card's head and no Done", async () => {
  await openAddress(`/notes/${domain.id}`);
  await screen.findByRole("heading", { level: 1, name: "Renew the domain" });
  expect(stateWords()).toBeNull();
  expect(reminderSwitch().getAttribute("aria-checked")).toBe("true");

  await openAddress(`/notes/${ideas.id}`);
  await screen.findByRole("heading", { level: 1, name: "Ideas" });
  expect(reminderSwitch().getAttribute("aria-checked")).toBe("false");
  expect(within(reminderCard()).queryByLabelText(words.date)).toBeNull();
  expect(markDone()).toBeNull();
});

test("the Reminder switch off is one write of none with Undo, and on again is one write of today with no time", async () => {
  await openReminder(domain);
  fireEvent.click(reminderSwitch());
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/notes/${domain.id}`, body: { reminder: null } }]));
  expect(await screen.findByRole("button", { name: copy.common.undo })).toBeDefined();
  expect(within(reminderCard()).queryByLabelText(words.date)).toBeNull();

  fireEvent.click(reminderSwitch());
  await waitFor(() => expect(api.writes).toHaveLength(2));
  expect(api.writes[1]?.body).toEqual({ reminder: { at: dayOnlyAt(dayOf(new Date())), timed: false, repeat: "never", days: [], anchor: null } });
});

test("a new date on a done Note shows it open again at once, as the api writes", async () => {
  await openReminder(booked);
  expect(markNotDone()).not.toBeNull();
  act(() => screen.getByLabelText(words.date).focus());
  fireEvent.change(screen.getByLabelText(words.date), { target: { value: dayOf(new Date(ahead(5))) } });
  leaveReminder();
  await waitFor(() => expect(markDone()).not.toBeNull());
  expect(markNotDone()).toBeNull();
});

test("a new time on a monthly Reminder that keeps the 31st sends that day with it, so the next month is the 31st again; a new day does not", async () => {
  const at = new Date(ahead(3));
  at.setHours(9, 0, 0, 0);
  const rent = note(6, "Pay rent", { reminder: { at: at.toISOString(), timed: true }, repeat: "monthly", anchor: 31 }, 6);
  setup([...seeded, rent]);
  await openReminder(rent);

  fireEvent.change(screen.getByLabelText(timeLabel), { target: { value: "17:30" } });
  fireEvent.keyDown(screen.getByLabelText(timeLabel), { key: "Enter" });
  const later = new Date(at);
  later.setHours(17, 30);
  await waitFor(() =>
    expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/notes/${rent.id}`, body: { reminder: { at: later.toISOString(), timed: true, repeat: "monthly", days: [], anchor: 31 } } }]),
  );

  const next = new Date(later);
  next.setDate(next.getDate() + 1);
  fireEvent.change(screen.getByLabelText(words.date), { target: { value: dayOf(next) } });
  fireEvent.keyDown(screen.getByLabelText(words.date), { key: "Enter" });
  await waitFor(() => expect(api.writes).toHaveLength(2));
  expect(api.writes[1]?.body).toMatchObject({ reminder: { repeat: "monthly", anchor: null } });
});

test("a Note's Repeat lives in its Reminder card, not in Details, beside no State control; a done one reopens from its Mark as Not Done button, and More has no Mark as Not Done", async () => {
  await openReminder(booked);
  openRepeat();
  expect(screen.getByRole("radiogroup", { name: words.repeat })).toBeDefined();
  expect(screen.queryByRole("radiogroup", { name: words.state })).toBeNull();
  expect(within(screen.getByRole("region", { name: copy.records.page.detailsTitle })).queryByRole("radiogroup")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: copy.common.moreActions }));
  await screen.findByRole("menuitem", { name: copy.records.delete.action(noteType.labels) });
  expect(screen.queryByRole("menuitem", { name: words.markNotDone.label })).toBeNull();
  fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });

  fireEvent.click(markNotDone() as HTMLElement);
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${booked.id}`, body: { state: "open" } }));
  await waitFor(() => expect(markDone()).not.toBeNull());
});

test("a Note's Color is the fact under its title, not in Details; a pick is one write; the stamp stays under the text and the Reminder card under it; More has no Color", async () => {
  await openAddress(`/notes/${ideas.id}`);
  await screen.findByRole("heading", { level: 1, name: "Ideas" });
  const row = screen.getByRole("combobox", { name: words.color });
  expect(row.closest("[data-slot=record-facts]")).not.toBeNull();
  expect(within(screen.getByRole("region", { name: copy.records.page.detailsTitle })).queryByRole("combobox")).toBeNull();
  expect(row.textContent).toBe(copy.optionLists.colors.none);
  const stamp = document.querySelector("[data-slot=note-edited]") as HTMLElement;
  expect(stamp.closest("[data-slot=record-facts]")).not.toBeNull();
  expect(document.querySelector("[data-slot=note-document]")).not.toBeNull();
  expect(reminderCard().closest("[data-slot=record-panel]")).not.toBeNull();
  fireEvent.click(row);
  fireEvent.click(await within(await screen.findByRole("dialog", { name: copy.optionLists.colors.choose })).findByRole("radio", { name: red.name }));
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/notes/${ideas.id}`, body: { color: red.id } }]));
  await waitFor(() => expect(screen.getByRole("combobox", { name: words.color }).textContent).toBe(red.name));

  fireEvent.click(screen.getByRole("button", { name: copy.common.moreActions }));
  await screen.findByRole("menuitem", { name: copy.records.delete.action(noteType.labels) });
  expect(screen.queryByRole("menuitem", { name: words.color })).toBeNull();
});

test("a colored Note's text box on its page is tinted by its color, as its card is", async () => {
  setup([note(1, "Ideas", { body: text("Ship the CLI first"), color: red.id }, 9)]);
  await openAddress(`/notes/${testId(1)}`);
  await screen.findByRole("heading", { level: 1, name: "Ideas" });
  const frame = await waitFor(() => {
    const found = document.querySelector<HTMLElement>("[data-slot=note-document-sheet][data-tint]");
    expect(found).not.toBeNull();
    return found as HTMLElement;
  });
  expect(frame.style.getPropertyValue("--option-color")).toBe(red.color);
});

test("Import .md in the Notes toolbar imports one or more markdown files as Notes titled with their file names", async () => {
  setup([note(1, "Existing", { body: text("Old") }, 5)]);
  await openAddress("/notes");
  await screen.findByText("Existing");

  expect(screen.getByRole("button", { name: words.importMarkdown })).toBeDefined();

  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  expect(input).not.toBeNull();
  const first = new File(["# Prep\n\n- [ ] Send CV\n\nCall @Dana"], "Interview Prep.md", { type: "text/markdown" });
  const second = new File(["**Salary** notes"], "Offer.markdown", { type: "text/markdown" });
  Object.defineProperty(first, "text", { value: async () => "# Prep\n\n- [ ] Send CV\n\nCall @Dana" });
  Object.defineProperty(second, "text", { value: async () => "**Salary** notes" });

  fireEvent.change(input as HTMLInputElement, { target: { files: [first, second] } });

  await waitFor(() => expect(api.writes.filter((write) => write.method === "POST" && write.url === "/api/entities/notes")).toHaveLength(2));
  const created = api.writes.filter((write) => write.method === "POST" && write.url === "/api/entities/notes").map((write) => write.body as { title: string; body: RichTextDoc });
  expect(created[0]?.title).toBe("Interview Prep");
  expect(created[0]?.body.content?.[0]).toEqual({ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Prep" }] });
  expect(created[0]?.body.content?.[1]?.type).toBe("taskList");
  expect(JSON.stringify(created[0]?.body)).not.toContain('"type":"mention"');
  expect(created[1]?.title).toBe("Offer");
  expect(created[1]?.body.content?.[0]?.content?.[0]).toEqual({ type: "text", text: "Salary", marks: [{ type: "bold" }] });
  expect(await screen.findByText(words.imported(2))).toBeDefined();
});

test("when there are no Notes yet, Import .md is available in the empty state", async () => {
  setup([]);
  await openAddress("/notes");
  await screen.findByText(words.empty.all.title);

  expect(screen.getByRole("button", { name: words.importMarkdown })).toBeDefined();
});

test("a weekly Reminder's days sit under Repeat, its date's own day pressed until days are chosen; a pick is one write of the whole Reminder", async () => {
  await openReminder(weekly);
  openRepeat();
  const mondayFirst = [1, 2, 3, 4, 5, 6, 0];
  const days = within(screen.getByRole("group", { name: words.days })).getAllByRole("button");
  expect(days.map((day) => day.getAttribute("aria-label"))).toEqual(mondayFirst.map((day) => formatWeekdayOf(day, "long")));
  const own = new Date(past(1)).getDay();
  expect(days.map((day) => day.getAttribute("aria-pressed") === "true")).toEqual(mondayFirst.map((day) => day === own));

  const other = (own + 2) % 7;
  const chosen = [own, other].toSorted((a, b) => a - b);
  fireEvent.click(days[mondayFirst.indexOf(other)] as HTMLElement);
  expect(api.writes).toEqual([]);
  openRepeat();
  await waitFor(() =>
    expect(api.writes).toEqual([
      { method: "PATCH", url: `/api/entities/notes/${weekly.id}`, body: { reminder: { at: readReminder(weekly.values.reminder)?.at, timed: false, repeat: "weekly", days: chosen, anchor: null } } },
    ]),
  );
});

test("pressing the only chosen day sends nothing, and Daily takes the days away", async () => {
  await openReminder(weekly);
  openRepeat();
  const own = new Date(past(1)).getDay();
  const days = () => within(screen.getByRole("group", { name: words.days })).getAllByRole("button");
  fireEvent.click(days()[(own + 6) % 7] as HTMLElement);
  fireEvent.click(screen.getByRole("radio", { name: copy.optionLists.fixed.repeats.daily }));
  await waitFor(() => expect(screen.queryByRole("group", { name: words.days })).toBeNull());
  openRepeat();
  await waitFor(() =>
    expect(api.writes).toEqual([
      { method: "PATCH", url: `/api/entities/notes/${weekly.id}`, body: { reminder: { at: readReminder(weekly.values.reminder)?.at, timed: false, repeat: "daily", days: [], anchor: null } } },
    ]),
  );
});

test("leaving a Note's page with the Repeat well open writes its changes once", async () => {
  await openReminder(weekly);
  openRepeat();
  fireEvent.click(screen.getByRole("radio", { name: copy.optionLists.fixed.repeats.daily }));
  expect(api.writes).toEqual([]);
  await openAddress("/notes");
  await waitFor(() =>
    expect(api.writes).toEqual([
      { method: "PATCH", url: `/api/entities/notes/${weekly.id}`, body: { reminder: { at: readReminder(weekly.values.reminder)?.at, timed: false, repeat: "daily", days: [], anchor: null } } },
    ]),
  );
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
  fireEvent.click(moreOf("Ideas"));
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
  fireEvent.click(moreOf("Renew the domain"));
  fireEvent.click(await screen.findByRole("menuitem", { name: copy.records.delete.action(noteType.labels) }));
  await waitFor(() => expect(cardTitles()).not.toContain("Renew the domain"));
  await waitFor(() => expect(document.activeElement).toBe(moreOf("Update CV")));

  const toast = toastOf(await screen.findByText(changeToast({ kind: "deleted", thing: copy.terms.note }) as string));
  const undo = within(toast).getByRole("button", { name: copy.common.undo });
  act(() => undo.focus());
  fireEvent.click(undo);
  await waitFor(() => expect(cardTitles()).toContain("Renew the domain"));
  await waitFor(() => expect(document.activeElement).toBe(moreOf("Renew the domain")));
});

test("Delete from a card's More asks first when the Note is linked elsewhere, as on its page", async () => {
  setup(seeded, { [ideas.id]: { removedFrom: 2 } });
  await openNotes();
  fireEvent.click(moreOf("Ideas"));
  fireEvent.click(await screen.findByRole("menuitem", { name: copy.records.delete.action(noteType.labels) }));
  const dialog = await screen.findByRole("alertdialog", { name: copy.records.delete.confirmTitle("Ideas") });
  expect(within(dialog).getByText(copy.records.delete.removedFromOne(2))).toBeDefined();
  expect(api.writes).toEqual([]);
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.delete }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "DELETE", url: `/api/entities/notes/${ideas.id}`, body: undefined }));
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

const markdownFile = (name: string, text: () => Promise<string>) => Object.defineProperty(new File([], name, { type: "text/markdown" }), "text", { value: text });

function importFiles(...files: File[]) {
  fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files } });
}

test("an import where one file fails keeps the others and names the one that failed", async () => {
  setup([note(1, "Existing", { body: text("Old") }, 5)]);
  await openAddress("/notes");
  await screen.findByText("Existing");

  importFiles(
    markdownFile("Good.md", async () => "Fine"),
    markdownFile("Bad.md", async () => {
      throw new Error("unreadable");
    }),
  );

  expect(await screen.findByText("Good")).toBeDefined();
  const said = await screen.findByText((shown) => shown.includes(words.importError(["Bad.md"])));
  expect(said.textContent).toContain(words.importedSome(1));
});

test("an import from Reminders shows the new Notes", async () => {
  setup([note(1, "Existing", { body: text("Old") }, 5)]);
  await openAddress("/notes?show=reminders");
  await screen.findByRole("button", { name: words.importMarkdown });

  importFiles(markdownFile("Plan.md", async () => "Fine"));

  expect(await screen.findByText("Plan")).toBeDefined();
});
