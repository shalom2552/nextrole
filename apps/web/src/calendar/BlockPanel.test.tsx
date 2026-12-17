import { changeToast, blockType, blockValues, copy, type EntityRecord, emptyEntityValues, noteType, optionLists, reminderOf, settingDefaults, wallInstant } from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browserTimeZone } from "../api/client";
import { api, hold, openAddress, resetPage, serve, toastOf } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";

const zone = browserTimeZone();
const at = (day: string, hour: number, minute = 0) => wallInstant(day, hour * 60 + minute, zone);
const teal = testPalette[2];
const red = testPalette[1];
const outreach = testRecord(80, { name: "Outreach", color: teal?.id ?? null, ...blockValues({ start: at("2026-12-07", 9), end: at("2026-12-07", 10) }) });
const words = copy.records.blocks;
const newBlock = copy.records.page.new(copy.terms.block);
const deleteBlock = copy.records.delete.action(copy.terms.block);

const dana = testRecord(90, { name: "Dana Levi" });
const plan = testRecord(91, { ...emptyEntityValues(noteType), title: "Interview plan" });
const danaLink = { type: "contacts", id: dana.id };

function setup(blocks: EntityRecord[] = [outreach]) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  Object.assign(lists.settings, settingDefaults);
  serve({ records: { blocks: structuredClone(blocks), contacts: [structuredClone(dana)], notes: [structuredClone(plan)] }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 9, 12, 20));
  localStorage.clear();
  setup();
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  resetPage();
});

const address = () => `${window.location.pathname}${window.location.search}`;
const blockName = (title: string) => new RegExp(`^${title}, ${copy.terms.block.title.one}, `);
const blockButton = (title: string) => screen.getByRole("button", { name: blockName(title), hidden: true });
const blockWrites = () => api.writes.filter((write) => write.url.startsWith(`/api/entities/${blockType.slug}`));
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

async function addLink(panel: HTMLElement, name: RegExp) {
  fireEvent.click(within(panel).getByRole("button", { name: copy.records.relation.addLink }));
  fireEvent.click(await screen.findByRole("option", { name }));
}

const linkNames = (panel: HTMLElement) =>
  within(within(panel).getByRole("group", { name: copy.records.fields.links }))
    .queryAllByRole("link")
    .map((link) => link.textContent);

async function openBlock(path = `/calendar?block=${outreach.id}`) {
  await openAddress(path);
  return screen.findByRole("dialog", { name: "Outreach" });
}

function edit(label: string, value: string) {
  const box = field(label);
  act(() => box.focus());
  fireEvent.change(box, { target: { value } });
  fireEvent.keyDown(box, { key: "Enter" });
}

test("a Block's address opens its panel with its name, day, start, end and color", async () => {
  const panel = await openBlock();

  expect((within(panel).getByRole("textbox", { name: words.name }) as HTMLTextAreaElement).value).toBe("Outreach");
  expect(field(copy.common.date).value).toBe("2026-12-07");
  expect(field(words.start).value).toBe("09:00");
  expect(field(words.end).value).toBe("10:00");
  expect(within(panel).getByRole("combobox", { name: words.color }).textContent).toContain(teal?.name);
});

test("the old Block address leads to the Calendar with the panel open", async () => {
  await openAddress(`/blocks/${outreach.id}`);

  expect(await screen.findByRole("dialog", { name: "Outreach" })).toBeDefined();
  expect(address()).toBe(`/calendar?day=2026-12-07&block=${outreach.id}`);
});

test("a Block chooses itself in the address, stays on its week and opens its panel, and Back closes it", async () => {
  await openAddress("/calendar");

  fireEvent.click(await screen.findByRole("button", { name: blockName("Outreach") }));
  await waitFor(() => expect(address()).toBe(`/calendar?block=${outreach.id}`));
  expect(await screen.findByRole("dialog", { name: "Outreach" })).toBeDefined();
  expect(blockButton("Outreach").dataset.selected).toBe("true");

  act(() => window.history.back());
  await waitFor(() => expect(address()).toBe("/calendar"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("on a wide screen Enter on a Block moves focus into its panel; a press with the pointer leaves it on the Block", async () => {
  const width = window.innerWidth;
  window.innerWidth = 1440;
  try {
    await openAddress("/calendar");
    const block = await screen.findByRole("button", { name: blockName("Outreach") });
    act(() => block.focus());
    fireEvent.keyDown(block, { key: "Enter" });
    fireEvent.click(block);
    const panel = await screen.findByRole("dialog", { name: "Outreach" });
    await waitFor(() => expect(document.activeElement).toBe(panel));

    fireEvent.click(within(panel).getByRole("button", { name: copy.common.close }));
    await waitFor(() => expect(document.activeElement).toBe(block));
    fireEvent.pointerDown(block);
    fireEvent.click(block);
    await screen.findByRole("dialog", { name: "Outreach" });
    expect(document.activeElement).toBe(block);
  } finally {
    window.innerWidth = width;
  }
});

test("a new Block opened from the grid hands focus to New Block when it closes before its save is answered, or when empty, never to the page", async () => {
  await openAddress("/calendar?view=day&day=2026-12-09");
  const create = await screen.findByRole("button", { name: newBlock });
  const answered = hold();
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/entities/blocks" && init?.method === "POST") await answered.promise;
    return rest(url, init);
  });
  const today = () => screen.getByRole("group", { name: copy.calendar.todayName("Wednesday, December 9") });
  fireEvent.click(today());
  const named = await screen.findByRole("dialog", { name: newBlock });
  fireEvent.change(within(named).getByRole("textbox", { name: words.name }), { target: { value: "Deep Work" } });

  fireEvent.keyDown(named, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(create));
  act(() => answered.release());
  await screen.findByRole("button", { name: blockName("Deep Work") });

  fireEvent.click(today());
  const empty = await screen.findByRole("dialog", { name: newBlock });
  fireEvent.keyDown(empty, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(create));
});

test("a rename saves in place and the grid shows it at once", async () => {
  await openBlock();
  const name = screen.getByRole("textbox", { name: words.name });

  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Outreach Calls" } });
  fireEvent.keyDown(name, { key: "Enter" });

  await waitFor(() => expect(blockWrites()).toEqual([{ method: "PATCH", url: `/api/entities/blocks/${outreach.id}`, body: { name: "Outreach Calls" } }]));
  expect(await screen.findByRole("dialog", { name: "Outreach Calls" })).toBeDefined();
  expect(blockButton("Outreach Calls")).toBeDefined();
});

test("a cleared name is refused at the field and nothing is sent", async () => {
  await openBlock();

  const name = screen.getByRole("textbox", { name: words.name });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: " " } });
  fireEvent.keyDown(name, { key: "Enter" });

  expect(await screen.findByText(copy.fields.value.required(words.name))).toBeDefined();
  expect(blockWrites()).toEqual([]);
});

test("a new date moves start and end together in one save, keeping the length", async () => {
  await openBlock();

  edit(copy.common.date, "2026-12-08");

  await waitFor(() => expect(blockWrites()).toEqual([{ method: "PATCH", url: `/api/entities/blocks/${outreach.id}`, body: blockValues({ start: at("2026-12-08", 9), end: at("2026-12-08", 10) }) }]));
  const tuesday = screen.getByRole("group", { name: "Tuesday, December 8", hidden: true });
  await waitFor(() => expect(within(tuesday).getByRole("button", { name: /^Outreach, /, hidden: true })).toBeDefined());
});

test("a new start keeps the length, so the end moves with it", async () => {
  await openBlock();

  edit(words.start, "13:30");

  expect(field(words.end).value).toBe("14:30");
  await waitFor(() => expect(blockWrites().map((write) => write.body)).toEqual([blockValues({ start: at("2026-12-07", 13, 30), end: at("2026-12-07", 14, 30) })]));
});

test("an end at the start shows the server's error at End", async () => {
  await openBlock();

  edit(words.end, "09:00");

  const error = await screen.findByText(copy.server.records.endAfterStartError(words.end, words.start));
  const end = field(words.end);
  expect(end.getAttribute("aria-invalid")).toBe("true");
  expect(end.getAttribute("aria-describedby")).toBe(error.id);
  expect(blockButton("Outreach").getAttribute("aria-label")).toMatch(/9:00|09:00/);
});

test("an end before the start ends the next day, and the panel says so", async () => {
  await openBlock();

  edit(words.end, "08:00");

  await waitFor(() => expect(blockWrites().map((write) => write.body)).toEqual([blockValues({ start: at("2026-12-07", 9), end: at("2026-12-08", 8) })]));
  const later = await screen.findByText(copy.calendar.endsLater(1));
  expect(field(words.end).getAttribute("aria-describedby")).toBe(later.id);
});

test("a Block over midnight opens with its end on the next day, and a new start or date keeps its length", async () => {
  const late = testRecord(81, { name: "Late Reading", color: null, ...blockValues({ start: at("2026-12-07", 23), end: at("2026-12-08", 1, 30) }) });
  setup([late]);
  await openAddress(`/calendar?block=${late.id}`);
  await screen.findByRole("dialog", { name: "Late Reading" });

  expect(field(words.start).value).toBe("23:00");
  expect(field(words.end).value).toBe("01:30");
  expect(screen.getByText(copy.calendar.endsLater(1))).toBeDefined();

  edit(words.start, "22:00");
  expect(field(words.end).value).toBe("00:30");
  await waitFor(() => expect(blockWrites().map((write) => write.body)).toEqual([blockValues({ start: at("2026-12-07", 22), end: at("2026-12-08", 0, 30) })]));

  edit(copy.common.date, "2026-12-09");
  await waitFor(() => expect(blockWrites().at(-1)?.body).toEqual(blockValues({ start: at("2026-12-09", 22), end: at("2026-12-10", 0, 30) })));
});

test("a color pick saves at once", async () => {
  const panel = await openBlock();

  fireEvent.click(within(panel).getByRole("combobox", { name: words.color }));
  fireEvent.click(await screen.findByRole("radio", { name: red?.name }));

  await waitFor(() => expect(blockWrites().map((write) => write.body)).toEqual([{ color: red?.id }]));
});

test("in Day view the panel docks beside the Calendar from lg; in Week only from xl, and below that it opens over the grid so the week keeps its width", async () => {
  expect((await openBlock(`/calendar?view=day&day=2026-12-07&block=${outreach.id}`)).dataset.slot).toBe("side-panel");
  cleanup();

  const over = await openBlock(`/calendar?view=week&block=${outreach.id}`);
  expect(over.dataset.slot).not.toBe("side-panel");
  expect(over.closest("[data-slot=side-panel-slot]")).toBeNull();
  cleanup();

  const width = window.innerWidth;
  window.innerWidth = 1280;
  try {
    expect((await openBlock(`/calendar?view=week&block=${outreach.id}`)).dataset.slot).toBe("side-panel");
  } finally {
    window.innerWidth = width;
  }
});

test("a Block's Links take records of any type, each pick saved at once, a removed one saved without it, and its notes save in place", async () => {
  const panel = await openBlock();
  const url = `/api/entities/blocks/${outreach.id}`;
  expect(linkNames(panel)).toEqual([]);

  await addLink(panel, /Dana Levi/);
  await waitFor(() => expect(blockWrites()).toEqual([{ method: "PATCH", url, body: { links: [danaLink] } }]));
  await waitFor(() => expect(linkNames(panel)).toEqual(["Dana Levi"]));
  await addLink(panel, /Interview plan/);
  await waitFor(() => expect(blockWrites().at(-1)).toEqual({ method: "PATCH", url, body: { links: [danaLink, { type: "notes", id: plan.id }] } }));
  await waitFor(() => expect(linkNames(panel)).toEqual(["Dana Levi", "Interview plan"]));

  fireEvent.click(within(panel).getByRole("button", { name: copy.records.relation.remove("Dana Levi") }));
  await waitFor(() => expect(blockWrites().at(-1)).toEqual({ method: "PATCH", url, body: { links: [{ type: "notes", id: plan.id }] } }));
  await waitFor(() => expect(linkNames(panel)).toEqual(["Interview plan"]));

  const { editor } = within(panel).getByRole("textbox", { name: copy.terms.notes.title }) as HTMLElement & { editor: Editor };
  act(() => {
    editor.commands.focus();
    editor.commands.insertContent("Ask about on-call");
  });
  act(() => editor.commands.blur());
  const notes = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ask about on-call" }] }] };
  await waitFor(() => expect(blockWrites().at(-1)).toEqual({ method: "PATCH", url, body: { notes } }));
});

test("a new Block's panel has the parts a saved one has, and a Link and notes set before the name go out with it in one save", async () => {
  await openAddress("/calendar");
  fireEvent.click(await screen.findByRole("button", { name: newBlock }));
  const panel = await screen.findByRole("dialog", { name: newBlock });

  await addLink(panel, /Dana Levi/);
  await waitFor(() => expect(linkNames(panel)).toEqual(["Dana Levi"]));
  const notesBox = within(panel).getByRole("textbox", { name: copy.terms.notes.title }) as HTMLElement & { editor: Editor };
  act(() => {
    notesBox.focus();
    notesBox.editor.commands.insertContent("Bring the brief");
  });
  await act(async () => notesBox.blur());
  expect(blockWrites()).toEqual([]);

  const name = within(panel).getByRole("textbox", { name: words.name });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Prep" } });
  fireEvent.keyDown(name, { key: "Enter" });

  const notes = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Bring the brief" }] }] };
  await waitFor(() =>
    expect(blockWrites().map((write) => write.body)).toEqual([{ name: "Prep", color: null, links: [danaLink], notes, ...blockValues({ start: at("2026-12-09", 13), end: at("2026-12-09", 14) }) }]),
  );
  const saved = await screen.findByRole("dialog", { name: "Prep" });
  expect(linkNames(saved)).toEqual(["Dana Levi"]);
});

test("a new Block's panel shows Repeat before it is saved, and a repeat picked there goes out with the name", async () => {
  await openAddress("/calendar");
  fireEvent.click(await screen.findByRole("button", { name: newBlock }));
  const panel = await screen.findByRole("dialog", { name: newBlock });
  const repeatRow = () => within(panel).getByRole("button", { name: new RegExp(`^${copy.records.notes.repeat}`) });

  fireEvent.click(repeatRow());
  fireEvent.click(within(screen.getByRole("radiogroup", { name: copy.records.notes.repeat })).getByRole("radio", { name: copy.optionLists.fixed.repeats.daily }));
  fireEvent.click(repeatRow());
  await act(async () => {});
  expect(blockWrites()).toEqual([]);

  const name = within(panel).getByRole("textbox", { name: words.name });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Prep" } });
  fireEvent.keyDown(name, { key: "Enter" });

  const start = at("2026-12-09", 13);
  await waitFor(() =>
    expect(blockWrites().map((write) => write.body)).toEqual([{ name: "Prep", color: null, ...blockValues({ start, end: at("2026-12-09", 14) }, reminderOf({ at: start, timed: true }, "daily")) }]),
  );
});

const closings = {
  Escape: (panel: HTMLElement) => fireEvent.keyDown(within(panel).getByRole("textbox", { name: words.name }), { key: "Escape" }),
  Close: (panel: HTMLElement) => fireEvent.click(within(panel).getByRole("button", { name: copy.common.close })),
  Back: () => act(() => window.history.back()),
};

async function draftWithLink() {
  await openAddress("/calendar");
  fireEvent.click(await screen.findByRole("button", { name: newBlock }));
  const panel = await screen.findByRole("dialog", { name: newBlock });
  await addLink(panel, /Dana Levi/);
  await waitFor(() => expect(linkNames(panel)).toEqual(["Dana Levi"]));
  return panel;
}

test.each(["Escape", "Close", "Back"] as const)("%s on a new Block with a Link and no name asks: Keep Editing keeps it, Discard drops it with nothing saved", async (how) => {
  const panel = await draftWithLink();
  const discard = copy.common.components.discardChanges;

  closings[how](panel);
  fireEvent.click(within(await screen.findByRole("alertdialog", { name: discard.title })).getByRole("button", { name: discard.cancelButton }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(screen.getByRole("dialog", { name: newBlock })).toBeDefined();
  expect(linkNames(panel)).toEqual(["Dana Levi"]);

  closings[how](panel);
  fireEvent.click(within(await screen.findByRole("alertdialog", { name: discard.title })).getByRole("button", { name: discard.confirmButton }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: newBlock })).toBeNull());
  await waitFor(() => expect(address()).toBe("/calendar"));
  expect(blockWrites()).toEqual([]);
});

test.each(["Escape", "Close", "Back"] as const)("%s on a new Block with a name saves it once and closes with no question", async (how) => {
  const panel = await draftWithLink();
  fireEvent.change(within(panel).getByRole("textbox", { name: words.name }), { target: { value: "Prep" } });

  closings[how](panel);

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() =>
    expect(blockWrites().map(({ method, body }) => [method, body])).toEqual([
      ["POST", { name: "Prep", color: null, links: [danaLink], ...blockValues({ start: at("2026-12-09", 13), end: at("2026-12-09", 14) }) }],
    ]),
  );
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await waitFor(() => expect(address()).toBe("/calendar"));
  expect(blockButton("Prep")).toBeDefined();
});

test.each(["Escape", "Close", "Back"] as const)("%s on a new Block whose save then fails brings it back open with its name, its Link and the error", async (how) => {
  const panel = await draftWithLink();
  fireEvent.change(within(panel).getByRole("textbox", { name: words.name }), { target: { value: "Prep" } });
  const answered = hold();
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url !== `/api/entities/${blockType.slug}` || init?.method !== "POST") return rest(url, init);
    await answered.promise;
    return Response.json({ message: "The server is down" }, { status: 500 });
  });

  closings[how](panel);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(address()).toBe("/calendar"));
  act(() => answered.release());

  const back = await screen.findByRole("dialog", { name: newBlock });
  await waitFor(() => expect(within(back).getByText("The server is down")).toBeDefined());
  expect((within(back).getByRole("textbox", { name: words.name }) as HTMLTextAreaElement).value).toBe("Prep");
  expect(linkNames(back)).toEqual(["Dana Levi"]);
});

test("a link away while a closed new Block's save is on its way waits for it, and when it fails stays with the Block open and asks", async () => {
  const panel = await draftWithLink();
  fireEvent.change(within(panel).getByRole("textbox", { name: words.name }), { target: { value: "Prep" } });
  const answered = hold();
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url !== `/api/entities/${blockType.slug}` || init?.method !== "POST") return rest(url, init);
    await answered.promise;
    return Response.json({ message: "The server is down" }, { status: 500 });
  });
  closings.Escape(panel);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  fireEvent.click(screen.getAllByRole("link", { name: copy.app.nav.dashboard })[0] as HTMLElement);
  await act(async () => {});
  expect(window.location.pathname).toBe("/calendar");
  act(() => answered.release());

  const discard = copy.common.components.discardChanges;
  fireEvent.click(within(await screen.findByRole("alertdialog", { name: discard.title })).getByRole("button", { name: discard.cancelButton }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  const back = await screen.findByRole("dialog", { name: newBlock });
  expect((within(back).getByRole("textbox", { name: words.name }) as HTMLTextAreaElement).value).toBe("Prep");
  expect(within(back).getByText("The server is down")).toBeDefined();
  expect(window.location.pathname).toBe("/calendar");
});

test("a Link picked while a new Block's first save is on its way is saved after it, also when the panel closed first", async () => {
  await openAddress("/calendar");
  fireEvent.click(await screen.findByRole("button", { name: newBlock }));
  const panel = await screen.findByRole("dialog", { name: newBlock });
  const created = hold();
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === `/api/entities/${blockType.slug}` && init?.method === "POST") await created.promise;
    return rest(url, init);
  });
  const name = within(panel).getByRole("textbox", { name: words.name });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Prep" } });
  fireEvent.keyDown(name, { key: "Enter" });
  await addLink(panel, /Dana Levi/);
  await waitFor(() => expect(linkNames(panel)).toEqual(["Dana Levi"]));

  closings.Escape(panel);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  act(() => created.release());

  await waitFor(() =>
    expect(blockWrites().map(({ method, body }) => [method, body])).toEqual([
      ["POST", { name: "Prep", color: null, ...blockValues({ start: at("2026-12-09", 13), end: at("2026-12-09", 14) }) }],
      ["PATCH", { links: [danaLink] }],
    ]),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("Delete in the panel deletes at once and closes it, and Undo brings the Block back", async () => {
  await openBlock();
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/changes/") && url.endsWith("/undo")) {
      api.records.blocks = [outreach];
      return Response.json({ undone: { id: "change-1", label: copy.changes.deleted(copy.terms.block, "Outreach") } });
    }
    return rest(url, init);
  });

  fireEvent.click(screen.getByRole("button", { name: deleteBlock }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(address()).toBe("/calendar");
  expect(blockWrites()).toEqual([{ method: "DELETE", url: `/api/entities/blocks/${outreach.id}`, body: undefined }]);
  const toast = toastOf(await screen.findByText(changeToast({ kind: "deleted", thing: copy.terms.block }) as string));
  expect(screen.queryByRole("button", { name: /^Outreach, / })).toBeNull();

  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  expect(await screen.findByRole("button", { name: /^Outreach, / })).toBeDefined();
});

test("Delete in the panel moves focus to the next item, as the Delete key does", async () => {
  setup([outreach, testRecord(81, { name: "Review", color: null, ...blockValues({ start: at("2026-12-08", 9), end: at("2026-12-08", 10) }) })]);
  await openBlock();

  fireEvent.click(screen.getByRole("button", { name: deleteBlock }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(blockButton("Review")));
});

test("Delete on a focused Block deletes it with Undo and moves focus to the next item", async () => {
  setup([outreach, testRecord(81, { name: "Review", color: null, ...blockValues({ start: at("2026-12-08", 9), end: at("2026-12-08", 10) }) })]);
  await openAddress("/calendar");
  const button = await screen.findByRole("button", { name: /^Outreach, / });

  act(() => button.focus());
  fireEvent.keyDown(button, { key: "Delete" });

  await waitFor(() => expect(screen.queryByRole("button", { name: /^Outreach, / })).toBeNull());
  expect(document.activeElement).toBe(blockButton("Review"));
  expect(blockWrites()).toEqual([{ method: "DELETE", url: `/api/entities/blocks/${outreach.id}`, body: undefined }]);
  expect(await screen.findByText(changeToast({ kind: "deleted", thing: copy.terms.block }) as string)).toBeDefined();
});

test("New Block drafts at the next whole hour today with Name focused, and Escape drops it with nothing saved", async () => {
  await openAddress("/calendar");
  fireEvent.click(await screen.findByRole("button", { name: newBlock }));

  const panel = await screen.findByRole("dialog", { name: newBlock });
  const name = within(panel).getByRole("textbox", { name: words.name });
  await waitFor(() => expect(document.activeElement).toBe(name));
  expect(field(copy.common.date).value).toBe("2026-12-09");
  expect(field(words.start).value).toBe("13:00");
  expect(field(words.end).value).toBe("14:00");
  expect(document.querySelector("[data-slot=calendar-draft]")).not.toBeNull();

  fireEvent.keyDown(name, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.querySelector("[data-slot=calendar-draft]")).toBeNull();
  expect(blockWrites()).toEqual([]);
  expect(address()).toBe("/calendar");
});

test("a draft is saved once when its name is committed, then the panel is the new Block's", async () => {
  await openAddress("/calendar");
  fireEvent.click(await screen.findByRole("button", { name: newBlock }));
  const name = within(await screen.findByRole("dialog", { name: newBlock })).getByRole("textbox", { name: words.name });

  fireEvent.change(name, { target: { value: "Deep Work" } });
  fireEvent.keyDown(name, { key: "Enter" });
  fireEvent.blur(name);

  expect(await screen.findByRole("dialog", { name: "Deep Work" })).toBeDefined();
  const posts = blockWrites();
  expect(posts).toEqual([{ method: "POST", url: "/api/entities/blocks", body: { name: "Deep Work", color: null, ...blockValues({ start: at("2026-12-09", 13), end: at("2026-12-09", 14) }) } }]);
  const created = api.records.blocks?.find((record) => record.values.name === "Deep Work");
  await waitFor(() => expect(address()).toBe(`/calendar?block=${created?.id}`));
  expect(document.querySelector("[data-slot=calendar-draft]")).toBeNull();
  expect(blockButton("Deep Work")).toBeDefined();
});

test("Enter on a draft's name saves it and leaves the box for the panel, as Enter does in any name field", async () => {
  await openAddress("/calendar");
  fireEvent.click(await screen.findByRole("button", { name: newBlock }));
  const name = within(await screen.findByRole("dialog", { name: newBlock })).getByRole("textbox", { name: words.name });
  await waitFor(() => expect(document.activeElement).toBe(name));

  fireEvent.change(name, { target: { value: "Deep Work" } });
  fireEvent.keyDown(name, { key: "Enter" });

  const panel = await screen.findByRole("dialog", { name: "Deep Work" });
  await waitFor(() => expect(blockWrites()).toHaveLength(1));
  await waitFor(() => expect(document.activeElement).toBe(panel));
});

test("a draft's color and times are kept until the name saves them all in one go", async () => {
  await openAddress("/calendar");
  fireEvent.click(await screen.findByRole("button", { name: newBlock }));
  const panel = await screen.findByRole("dialog", { name: newBlock });

  edit(words.end, "15:30");
  fireEvent.click(within(panel).getByRole("combobox", { name: words.color }));
  fireEvent.click(await screen.findByRole("radio", { name: red?.name }));
  await waitFor(() => expect(within(panel).getByRole("combobox", { name: words.color }).textContent).toContain(red?.name));
  expect(blockWrites()).toEqual([]);

  const name = within(panel).getByRole("textbox", { name: words.name });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Reading" } });
  fireEvent.keyDown(name, { key: "Enter" });

  await waitFor(() => expect(blockWrites().map((write) => write.body)).toEqual([{ name: "Reading", color: red?.id, ...blockValues({ start: at("2026-12-09", 13), end: at("2026-12-09", 15, 30) }) }]));
});

test("New Block after 23:00 drafts the day's last hour", async () => {
  vi.setSystemTime(new Date(2026, 11, 9, 23, 20));
  await openAddress("/calendar");
  fireEvent.click(await screen.findByRole("button", { name: newBlock }));

  await screen.findByRole("dialog", { name: newBlock });
  expect(field(words.start).value).toBe("23:00");
  expect(field(words.end).value).toBe("00:00");
  expect(screen.queryByText(copy.calendar.endsLater(1))).toBeNull();
});

test("edits made to a draft while it is being saved are sent once it is", async () => {
  const rest = globalThis.fetch;
  const post = hold();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/entities/blocks" && init?.method === "POST") await post.promise;
    return rest(url, init);
  });
  await openAddress("/calendar");
  fireEvent.click(await screen.findByRole("button", { name: newBlock }));
  const panel = await screen.findByRole("dialog", { name: newBlock });
  const name = within(panel).getByRole("textbox", { name: words.name });
  fireEvent.change(name, { target: { value: "Deep Work" } });
  fireEvent.keyDown(name, { key: "Enter" });

  edit(words.start, "15:00");
  fireEvent.click(within(panel).getByRole("combobox", { name: words.color }));
  fireEvent.click(await screen.findByRole("radio", { name: red?.name }));
  await waitFor(() => expect(field(words.end).value).toBe("16:00"));
  act(() => post.release());

  await waitFor(() =>
    expect(blockWrites().map(({ method, body }) => [method, body])).toEqual([
      ["POST", { name: "Deep Work", color: null, ...blockValues({ start: at("2026-12-09", 13), end: at("2026-12-09", 14) }) }],
      ["PATCH", { color: red?.id, ...blockValues({ start: at("2026-12-09", 15), end: at("2026-12-09", 16) }) }],
    ]),
  );
  expect(await screen.findByRole("dialog", { name: "Deep Work" })).toBeDefined();
  await waitFor(() => expect(field(words.start).value).toBe("15:00"));
});

test("a click on an empty slot drafts an hour there, and Close drops a draft with no name", async () => {
  await openAddress("/calendar");
  await screen.findByRole("button", { name: /^Outreach, / });
  const grid = document.querySelector<HTMLElement>("[data-slot=calendar-grid]") as HTMLElement;
  vi.spyOn(grid, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 700, 2400));

  fireEvent.click(screen.getByRole("group", { name: "Thursday, December 10" }), { clientY: 1010 });

  await screen.findByRole("dialog", { name: newBlock });
  expect(field(copy.common.date).value).toBe("2026-12-10");
  expect(field(words.start).value).toBe("10:00");
  expect(field(words.end).value).toBe("11:00");

  fireEvent.click(screen.getByRole("button", { name: copy.common.close }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(blockWrites()).toEqual([]);
});

test.each(["the toast", "Ctrl+Z"])("Undo of a new Block from %s closes its panel after one read of the gone Block", async (from) => {
  const rest = globalThis.fetch;
  let made = "";
  let reads = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.endsWith("/undo") || url.endsWith("/undo-latest")) {
      api.records.blocks = [outreach];
      return Response.json({ undone: { id: made, label: copy.changes.added(copy.terms.block, "Deep Work") } });
    }
    if (made !== "" && url.startsWith("/api/entities/blocks/")) reads += 1;
    const answer: Response = await rest(url, init);
    if (url === "/api/entities/blocks" && init?.method === "POST") made = ((await answer.clone().json()) as { change: { id: string } }).change.id;
    return answer;
  });
  await openAddress("/calendar");
  fireEvent.click(await screen.findByRole("button", { name: newBlock }));
  const name = within(await screen.findByRole("dialog", { name: newBlock })).getByRole("textbox", { name: words.name });
  fireEvent.change(name, { target: { value: "Deep Work" } });
  fireEvent.keyDown(name, { key: "Enter" });
  await screen.findByRole("dialog", { name: "Deep Work" });
  const created = api.records.blocks?.find((record) => record.values.name === "Deep Work");
  await waitFor(() => expect(address()).toBe(`/calendar?block=${created?.id}`));
  const shown = toastOf(await screen.findByText(changeToast({ kind: "added", thing: copy.terms.block }) as string));
  reads = 0;

  if (from === "the toast") fireEvent.click(within(shown).getByRole("button", { name: copy.common.undo }));
  else {
    act(() => toast.dismiss());
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
  }

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(screen.queryByRole("button", { name: /^Deep Work, / })).toBeNull());
  expect(address()).toBe("/calendar");
  expect(screen.queryByText(copy.calendar.blockGone)).toBeNull();
  expect(reads).toBe(1);
});

test("a Block gone by an undo elsewhere closes its panel after one read of it", async () => {
  await openBlock();
  const rest = globalThis.fetch;
  let reads = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === `/api/entities/blocks/${outreach.id}`) reads += 1;
    if (url === "/api/changes/undo-latest") {
      api.records.blocks = [];
      return Response.json({ undone: { id: "change-0", label: copy.changes.added(copy.terms.block, "Outreach") } });
    }
    return rest(url, init);
  });

  fireEvent.keyDown(window, { key: "z", ctrlKey: true });

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(address()).toBe("/calendar");
  expect(screen.queryByText(copy.calendar.blockGone)).toBeNull();
  await act(async () => {});
  expect(reads).toBe(1);
});

const blockPanel = () => within(screen.getAllByRole("dialog").find((dialog) => dialog.dataset.slot !== "lead-popover") as HTMLElement);
const remindSwitch = () => blockPanel().getByRole("switch", { name: words.remind });
const leadWords = copy.common.lead;
const leadCard = () => within(screen.getByRole("group", { name: words.remind }));
const openLead = () => fireEvent.click(blockPanel().getByRole("button", { name: new RegExp(`^${words.remind}, `) }));
const remindsSent = () => blockWrites().map((write) => write.body);

test("Remind is off until switched on At Start; its card saves the time once on closing, and the switch takes it off", async () => {
  await openBlock();
  expect(remindSwitch().getAttribute("aria-checked")).toBe("false");
  fireEvent.click(remindSwitch());
  await waitFor(() => expect(remindsSent()).toEqual([{ remind: 0 }]));

  openLead();
  fireEvent.click(leadCard().getByRole("radio", { name: leadWords.units.hours }));
  fireEvent.change(leadCard().getByRole("textbox", { name: leadWords.count }), { target: { value: "2" } });
  fireEvent.click(leadCard().getByRole("button", { name: leadWords.more("hours") }));
  expect(remindsSent()).toHaveLength(1);
  openLead();
  await waitFor(() => expect(remindsSent()).toEqual([{ remind: 0 }, { remind: 180 }]));

  fireEvent.click(remindSwitch());
  await waitFor(() => expect(remindsSent()).toEqual([{ remind: 0 }, { remind: 180 }, { remind: null }]));
});

test("Remind switched off while its card holds a change writes only the off", async () => {
  setup([testRecord(80, { ...outreach.values, remind: 15 })]);
  await openBlock();
  openLead();
  fireEvent.click(leadCard().getByRole("button", { name: leadWords.more("minutes") }));
  fireEvent.click(remindSwitch());
  await waitFor(() => expect(remindsSent()).toEqual([{ remind: null }]));
  expect(screen.queryByRole("group", { name: words.remind })).toBeNull();
});

test("a new Block takes its Remind along", async () => {
  await openAddress("/calendar?view=day&day=2026-12-09");
  fireEvent.click(await screen.findByRole("button", { name: newBlock }));
  const named = await screen.findByRole("dialog", { name: newBlock });
  fireEvent.click(remindSwitch());
  openLead();
  fireEvent.click(leadCard().getByRole("radio", { name: leadWords.units.minutes }));
  const name = within(named).getByRole("textbox", { name: words.name });
  fireEvent.change(name, { target: { value: "Deep Work" } });
  fireEvent.blur(name);
  await waitFor(() => expect(remindsSent()[0]).toMatchObject({ name: "Deep Work", remind: 15 }));
});
