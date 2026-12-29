import { blockType, blockValues, changeToast, contactType, copy, type EntityRecord, emptyEntityValues, formatWeekdayOf, optionLists, reminderOf, settingDefaults, wallInstant } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browserTimeZone } from "../api/client";
import { api, hold, openAddress, resetPage, serve, toastOf, watchUndo } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";

const zone = browserTimeZone();
const at = (day: string, hour: number, minute = 0) => wallInstant(day, hour * 60 + minute, zone);
const weekdays = reminderOf({ at: at("2026-11-30", 9), timed: true }, "weekly", { days: [1, 2, 3, 4, 5] });
const outreach = testRecord(90, { ...emptyEntityValues(blockType), name: "Outreach", color: null, ...blockValues({ start: at("2026-11-30", 9), end: at("2026-11-30", 10) }, weekdays) });
const scope = copy.calendar.repeatScope;
const blockWrites = () => api.writes.filter((write) => write.url.startsWith(`/api/entities/${blockType.slug}`));
const address = () => `${window.location.pathname}${window.location.search}`;
const pieces = (title = "Outreach") => screen.getAllByRole("button", { name: new RegExp(`^${title}, ${copy.terms.block.title.one}, `), hidden: true }).filter((piece) => !piece.closest("[inert]"));
const pieceOn = (name: string, title = "Outreach") =>
  within(screen.getByRole("group", { name, hidden: true })).getByRole("button", { name: new RegExp(`^${title}, ${copy.terms.block.title.one}, `), hidden: true });
const dayPath = (day: string) => `/api/entities/blocks/${outreach.id}/days/${day}`;

function setup(blocks: EntityRecord[] = [outreach], contacts: EntityRecord[] = []) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  Object.assign(lists.settings, settingDefaults);
  serve({ records: { blocks: structuredClone(blocks), contacts: structuredClone(contacts) }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
}

const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const notesBox = () => within(panel()).getByRole("textbox", { name: copy.terms.notes.title }) as HTMLElement & { editor: Editor };
const linkNames = (surface: HTMLElement) => [...(within(surface).queryByRole("group", { name: copy.records.fields.links, hidden: true })?.querySelectorAll("a") ?? [])].map((link) => link.textContent);

async function addLink(name: RegExp) {
  fireEvent.click(within(panel()).getByRole("button", { name: copy.records.relation.addLink }));
  fireEvent.click(await screen.findByRole("option", { name }));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 9, 12));
  localStorage.clear();
  setup();
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  resetPage();
});

async function openDay(day = "2026-12-10") {
  await openAddress(`/calendar?view=day&day=${day}`);
  const [piece] = await screen.findAllByRole("button", { name: /^Outreach, / });
  const grid = document.querySelector<HTMLElement>("[data-slot=calendar-grid]") as HTMLElement;
  vi.spyOn(grid, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 700, 2400));
  return piece as HTMLElement;
}

function drag(piece: HTMLElement, fromY: number, toY: number) {
  fireEvent.pointerDown(piece, { pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, clientX: 10, clientY: fromY });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: 10, clientY: toY });
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: toY });
}

const question = (title: string) => screen.findByRole("alertdialog", { name: title });

test("each day of a repeating Block is its own piece, named as one that repeats: choosing one chooses only it, with its day in the address", async () => {
  await openAddress("/calendar");
  await waitFor(() => expect(pieces()).toHaveLength(5));
  expect(pieceOn("Thursday, December 10").getAttribute("aria-label")).toMatch(/, repeats$/);

  fireEvent.click(pieceOn("Thursday, December 10"));

  await waitFor(() => expect(address()).toBe(`/calendar?block=${outreach.id}&on=2026-12-10`));
  expect(pieces().filter((piece) => piece.dataset.selected === "true")).toEqual([pieceOn("Thursday, December 10")]);
  await screen.findByRole("dialog", { name: "Outreach" });
  expect((screen.getByLabelText(copy.common.date) as HTMLInputElement).value).toBe("2026-12-10");
});

test("a daily Block over midnight draws the night before's end and the day's start in one day, each its own piece", async () => {
  const late = testRecord(91, {
    ...emptyEntityValues(blockType),
    name: "Late Reading",
    color: null,
    ...blockValues({ start: at("2026-12-01", 23), end: at("2026-12-02", 0, 30) }, reminderOf({ at: at("2026-12-01", 23), timed: true }, "daily")),
  });
  setup([late]);
  const errors = vi.spyOn(console, "error");
  await openAddress("/calendar");

  const day = await screen.findByRole("group", { name: "Thursday, December 10" });
  await waitFor(() => expect(within(day).getAllByRole("button", { name: /^Late Reading, / })).toHaveLength(2));
  expect(errors.mock.calls.flat().join(" ")).not.toContain("same key");
});

test("a drop of a repeating Block asks which days, and Cancel puts the piece back with nothing sent", async () => {
  const piece = await openDay();
  drag(piece, 910, 1110);

  const asked = await question(scope.moveTitle("Outreach"));
  fireEvent.click(within(asked).getByRole("button", { name: copy.common.cancel }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await waitFor(() => expect(piece.hasAttribute("data-dragged")).toBe(false));
  expect((document.querySelector("[data-slot=calendar-ghost]") as HTMLElement).hidden).toBe(true);
  expect(blockWrites()).toEqual([]);
});

test("on a phone Back on the which-days question closes the question only, puts the piece back and stays on the Calendar", async () => {
  const width = window.innerWidth;
  window.innerWidth = 412;
  try {
    const piece = await openDay();
    const before = address();
    drag(piece, 910, 1110);
    await question(scope.moveTitle("Outreach"));
    await waitFor(() => expect((window.history.state as { layers?: string[] }).layers ?? []).toHaveLength(1));
    act(() => window.history.back());

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(piece.hasAttribute("data-dragged")).toBe(false));
    expect(address()).toBe(before);
    expect(blockWrites()).toEqual([]);
  } finally {
    window.innerWidth = width;
  }
});

test("This Block moves that day alone in one write with focus on the moved piece, and one Ctrl+Z asks for one undo", async () => {
  const piece = await openDay();
  drag(piece, 910, 1110);
  fireEvent.click(within(await question(scope.moveTitle("Outreach"))).getByRole("button", { name: scope.day }));

  await waitFor(() =>
    expect(blockWrites()).toEqual([
      { method: "PATCH", url: dayPath("2026-12-10"), body: { scope: "day", values: blockValues({ start: at("2026-12-10", 11), end: at("2026-12-10", 12) }), timeZone: zone, weekStart: "monday" } },
    ]),
  );
  await waitFor(() => expect(pieces()[0]?.getAttribute("aria-label")).toContain(copy.calendar.timeRange("11:00 AM", "12:00 PM")));
  expect(api.records.blocks?.find((record) => record.id === outreach.id)?.values.start).toEqual(outreach.values.start);
  await waitFor(() => expect(document.activeElement).toBe(pieces()[0]));

  const undo = vi.fn(async () => Response.json({ undone: { id: "change-1", label: "undone" } }));
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (url === "/api/changes/undo-latest" ? undo() : rest(url, init)));
  fireEvent.keyDown(window, { key: "z", ctrlKey: true });
  await waitFor(() => expect(undo).toHaveBeenCalledTimes(1));
});

test.each([scope.day, scope.after])("a drop on one day of a repeating Block answered %s says it moved, with Undo, and Undo takes back that change by its id", async (answer) => {
  const piece = await openDay();
  const watched = watchUndo();
  drag(piece, 910, 1110);
  fireEvent.click(within(await question(scope.moveTitle("Outreach"))).getByRole("button", { name: answer }));

  const undo = await waitFor(() => {
    const found = screen
      .getAllByText(changeToast({ kind: "moved", thing: copy.terms.block }) as string)
      .map((text) => within(toastOf(text)).queryByRole("button", { name: copy.common.undo }))
      .find((button) => button !== null);
    if (!found) throw new Error("no toast with Undo");
    return found;
  });
  fireEvent.click(undo);
  await waitFor(() => expect(watched.undone).toEqual(watched.written));
  expect(watched.written).toHaveLength(1);
});

test("This and Following Blocks moves the repeat from that day with the series' own rule, and says so with Undo", async () => {
  const piece = await openDay();
  drag(piece, 910, 1110);
  fireEvent.click(within(await question(scope.moveTitle("Outreach"))).getByRole("button", { name: scope.after }));

  await waitFor(() =>
    expect(blockWrites()).toEqual([
      {
        method: "PATCH",
        url: dayPath("2026-12-10"),
        body: { scope: "after", values: blockValues({ start: at("2026-12-10", 11), end: at("2026-12-10", 12) }, weekdays), timeZone: zone, weekStart: "monday" },
      },
    ]),
  );
  const toast = toastOf(await screen.findByText(changeToast({ kind: "moved", thing: copy.terms.block }) as string));
  expect(within(toast).getByRole("button", { name: copy.common.undo })).toBeDefined();
});

test("All Blocks on a drop moves every day of the series with its own rule, with focus on the moved day", async () => {
  const piece = await openDay();
  drag(piece, 910, 1110);
  fireEvent.click(within(await question(scope.moveTitle("Outreach"))).getByRole("button", { name: scope.all }));

  await waitFor(() =>
    expect(blockWrites()).toEqual([
      {
        method: "PATCH",
        url: dayPath("2026-12-10"),
        body: { scope: "all", values: blockValues({ start: at("2026-12-10", 11), end: at("2026-12-10", 12) }, weekdays), timeZone: zone, weekStart: "monday" },
      },
    ]),
  );
  await waitFor(() => expect(pieces().every((each) => each.getAttribute("aria-label")?.includes(copy.calendar.timeRange("11:00 AM", "12:00 PM")))).toBe(true));
  await waitFor(() => expect(document.activeElement?.getAttribute("data-item-id")).toBe(`${outreach.id}:2026-12-10`));
});

test("a drop on a past day asks This Block or All Blocks", async () => {
  const piece = await openDay("2026-12-08");
  drag(piece, 910, 1110);

  const asked = await question(scope.moveTitle("Outreach"));
  expect(within(asked).queryByRole("button", { name: scope.after })).toBeNull();
  fireEvent.click(within(asked).getByRole("button", { name: scope.day }));
  await waitFor(() =>
    expect(blockWrites()).toEqual([
      { method: "PATCH", url: dayPath("2026-12-08"), body: { scope: "day", values: blockValues({ start: at("2026-12-08", 11), end: at("2026-12-08", 12) }), timeZone: zone, weekStart: "monday" } },
    ]),
  );
});

test("Delete on a past day asks, deletes that day alone on This Block, and offers Undo", async () => {
  await openAddress("/calendar");
  await waitFor(() => expect(pieces()).toHaveLength(5));
  const monday = pieceOn("Monday, December 7");

  act(() => monday.focus());
  fireEvent.keyDown(monday, { key: "Delete" });
  fireEvent.click(within(await question(scope.deleteTitle("Outreach"))).getByRole("button", { name: scope.day }));

  await waitFor(() => expect(blockWrites()).toEqual([{ method: "DELETE", url: `${dayPath("2026-12-07")}?scope=day&timeZone=${encodeURIComponent(zone)}&weekStart=monday`, body: undefined }]));
  await waitFor(() => expect(pieces()).toHaveLength(4));
  expect(within(toastOf(await screen.findByText(changeToast({ kind: "deleted", thing: copy.terms.block }) as string))).getByRole("button", { name: copy.common.undo })).toBeDefined();
});

const panel = () => {
  const dialogs = screen.getAllByRole("dialog").filter((dialog) => dialog.dataset.slot !== "repeat-popover");
  if (dialogs.length !== 1) throw new Error(`Expected 1 panel dialog, found ${dialogs.length}`);
  return dialogs[0] as HTMLElement;
};
const inPanel = (name: string) => within(panel()).getByRole("button", { name });
const noBar = () => within(panel()).queryByRole("button", { name: copy.common.save });
const barClean = () => (inPanel(copy.common.save) as HTMLButtonElement).disabled && (inPanel(copy.common.cancel) as HTMLButtonElement).disabled;
const barDirty = () => !(inPanel(copy.common.save) as HTMLButtonElement).disabled && !(inPanel(copy.common.cancel) as HTMLButtonElement).disabled;

function edit(label: string, value: string) {
  const box = within(panel()).getByLabelText(label) as HTMLInputElement;
  act(() => box.focus());
  fireEvent.change(box, { target: { value } });
  fireEvent.keyDown(box, { key: "Enter" });
}

async function openOn(day: string) {
  await openAddress(`/calendar?block=${outreach.id}&on=${day}`);
  await screen.findByRole("dialog", { name: "Outreach" });
  await waitFor(() => expect(pieces().length).toBeGreaterThan(0));
}

async function save() {
  fireEvent.click(inPanel(copy.common.save));
  return question(scope.saveTitle);
}

const answers = (asked: HTMLElement) =>
  within(asked)
    .getAllByRole("button")
    .map((button) => button.textContent)
    .filter((text) => text !== copy.common.cancel);

test("edits in a repeating Block's panel send nothing until Save, which asks once and sends them in one write with one Undo toast", async () => {
  await openOn("2026-12-10");
  expect(barClean()).toBe(true);
  const watched = watchUndo();

  edit(copy.records.blocks.name, "Calls");
  edit(copy.records.blocks.start, "11:00");
  await act(async () => {});
  expect(blockWrites()).toEqual([]);
  expect(barDirty()).toBe(true);

  const asked = await save();
  expect(answers(asked)).toEqual([scope.day, scope.after, scope.all]);
  fireEvent.click(within(asked).getByRole("button", { name: scope.all }));

  await waitFor(() =>
    expect(blockWrites()).toEqual([
      {
        method: "PATCH",
        url: dayPath("2026-12-10"),
        body: {
          scope: "all",
          values: { name: "Calls", ...blockValues({ start: at("2026-12-10", 11), end: at("2026-12-10", 12) }, { ...weekdays, at: at("2026-12-10", 9) }) },
          timeZone: zone,
          weekStart: "monday",
        },
      },
    ]),
  );
  await waitFor(() => expect(pieces("Calls")).toHaveLength(5));
  const undo = within(toastOf(await screen.findByText(changeToast({ kind: "changed", thing: copy.terms.block }) as string))).getByRole("button", { name: copy.common.undo });
  await waitFor(() => expect(barClean()).toBe(true));
  fireEvent.click(undo);
  await waitFor(() => expect(watched.undone).toEqual(watched.written));
  expect(watched.written).toHaveLength(1);
});

test("notes in a repeating Block's panel enable Save and save to the whole series with no scope question, and Cancel drops them", async () => {
  await openOn("2026-12-10");
  const box = notesBox();
  act(() => {
    box.focus();
    box.editor.commands.insertContent("Warm intros first");
  });

  await waitFor(() => expect(barClean()).toBe(false));
  expect(within(panel()).getByText(scope.saveWholeHint)).toBeDefined();
  expect(blockWrites()).toEqual([]);

  fireEvent.click(inPanel(copy.common.cancel));
  await waitFor(() => expect(barClean()).toBe(true));
  expect(within(panel()).queryByText(scope.saveWholeHint)).toBeNull();
  expect(notesBox().textContent).toBe("");
  expect(blockWrites()).toEqual([]);

  const again = notesBox();
  act(() => {
    again.focus();
    again.editor.commands.insertContent("Warm intros first");
  });
  await waitFor(() => expect(barClean()).toBe(false));
  fireEvent.click(inPanel(copy.common.save));

  await waitFor(() =>
    expect(blockWrites()).toEqual([{ method: "PATCH", url: dayPath("2026-12-10"), body: { scope: "all", values: { notes: doc("Warm intros first") }, timeZone: zone, weekStart: "monday" } }]),
  );
  await waitFor(() => expect(barClean()).toBe(true));
  expect(within(panel()).queryByText(scope.saveWholeHint)).toBeNull();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("a Link picked in a repeating Block's panel enables Save and saves to the whole series with no scope question, and Cancel drops it", async () => {
  const dana = testRecord(70, { name: "Dana Levi" });
  setup([outreach], [dana]);
  await openOn("2026-12-10");

  await addLink(/Dana Levi/);
  await waitFor(() => expect(barClean()).toBe(false));
  expect(within(panel()).getByText(scope.saveWholeHint)).toBeDefined();
  expect(linkNames(panel())).toEqual(["Dana Levi"]);
  expect(blockWrites()).toEqual([]);

  fireEvent.click(inPanel(copy.common.cancel));
  await waitFor(() => expect(barClean()).toBe(true));
  expect(linkNames(panel())).toEqual([]);
  expect(blockWrites()).toEqual([]);

  await addLink(/Dana Levi/);
  await waitFor(() => expect(barClean()).toBe(false));
  fireEvent.click(inPanel(copy.common.save));

  await waitFor(() =>
    expect(blockWrites()).toEqual([
      { method: "PATCH", url: dayPath("2026-12-10"), body: { scope: "all", values: { links: [{ type: "contacts", id: dana.id }] }, timeZone: zone, weekStart: "monday" } },
    ]),
  );
  await waitFor(() => expect(barClean()).toBe(true));
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("a changed day shows the series' Links and notes", async () => {
  const dana = testRecord(70, { name: "Dana Levi" });
  const series = { ...outreach, values: { ...outreach.values, links: [{ type: "contacts", id: dana.id }], notes: doc("Warm intros first") } };
  const part = testRecord(91, {
    ...series.values,
    links: [],
    notes: null,
    series: outreach.id,
    seriesDay: "2026-12-10",
    skipped: false,
    ...blockValues({ start: at("2026-12-10", 9), end: at("2026-12-10", 10) }),
  });
  setup([series, part], [dana]);
  await openOn("2026-12-10");

  await waitFor(() => expect(linkNames(panel())).toEqual(["Dana Levi"]));
  expect(notesBox().textContent).toBe("Warm intros first");
});

test("on a renamed day the delete question names the series", async () => {
  const part = testRecord(91, {
    ...outreach.values,
    name: "Calls",
    series: outreach.id,
    seriesDay: "2026-12-10",
    skipped: false,
    ...blockValues({ start: at("2026-12-10", 9), end: at("2026-12-10", 10) }),
  });
  setup([outreach, part]);
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-10`);
  await screen.findByRole("dialog", { name: "Calls" });

  fireEvent.click(inPanel(copy.records.delete.action(copy.terms.block)));
  fireEvent.click(within(await question(scope.deleteTitle("Outreach"))).getByRole("button", { name: copy.common.cancel }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(blockWrites()).toEqual([]);
});

test("This Block renames that day alone", async () => {
  await openOn("2026-12-10");
  edit(copy.records.blocks.name, "Calls");
  fireEvent.click(within(await save()).getByRole("button", { name: scope.day }));

  await waitFor(() => expect(blockWrites()).toEqual([{ method: "PATCH", url: dayPath("2026-12-10"), body: { scope: "day", values: { name: "Calls" }, timeZone: zone, weekStart: "monday" } }]));
  expect(await screen.findByRole("button", { name: /^Calls, /, hidden: true })).toBeDefined();
  expect(pieceOn("Friday, December 11")).toBeDefined();
  expect(address()).toBe(`/calendar?block=${outreach.id}&on=2026-12-10`);
});

function watchNames(day: string) {
  const seen: string[] = [];
  const read = () => {
    const dialog = document.querySelector("[role=dialog]");
    const title = document.getElementById(dialog?.getAttribute("aria-labelledby") ?? "")?.textContent;
    const linked = dialog && linkNames(dialog as HTMLElement).join();
    const grid = [...(screen.queryByRole("group", { name: day, hidden: true })?.querySelectorAll("[data-slot=calendar-item]") ?? [])].map((item) => item.querySelector(":scope > span")?.textContent);
    const state = `${title} ${linked} | ${grid.join()}`;
    if (seen.at(-1) !== state) seen.push(state);
  };
  const observer = new MutationObserver(read);
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  read();
  return { seen, stop: () => observer.disconnect() };
}

function holdPatches() {
  const held = hold();
  const fetchRest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") await held.promise;
    return fetchRest(url, init);
  });
  return held;
}

test.each([scope.day, scope.after, scope.all])("Save for %s shows the saved values from the moment of Save, in the panel and the grid, and never the old ones again", async (answer) => {
  const dana = testRecord(70, { name: "Dana Levi" });
  setup([outreach], [dana]);
  await openOn("2026-12-10");
  edit(copy.records.blocks.name, "Calls");
  await addLink(/Dana Levi/);
  const asked = await save();
  expect(within(asked).getByText(scope.saveMixedNote)).toBeDefined();
  const patch = holdPatches();
  const names = watchNames("Thursday, December 10");

  fireEvent.click(within(asked).getByRole("button", { name: answer }));
  await waitFor(() => expect(names.seen.at(-1)).toBe("Calls Dana Levi | Calls"));
  await act(async () => {});
  patch.release();
  await waitFor(() => expect(blockWrites()).toHaveLength(1));
  await waitFor(() => expect(pieces("Calls").length).toBeGreaterThan(answer === scope.day ? 0 : 1));
  await act(async () => {});
  names.stop();

  expect(names.seen).toEqual(["Calls Dana Levi | Outreach", "Calls Dana Levi | Calls"]);
});

test("Save on a past day offers This Block and All Blocks", async () => {
  await openOn("2026-12-08");
  edit(copy.records.blocks.name, "Calls");
  expect(answers(await save())).toEqual([scope.day, scope.all]);
});

test("Cancel in the question keeps the draft and sends nothing", async () => {
  await openOn("2026-12-10");
  edit(copy.records.blocks.name, "Calls");
  fireEvent.click(within(await save()).getByRole("button", { name: copy.common.cancel }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(barClean()).toBe(false);
  expect((within(panel()).getByLabelText(copy.records.blocks.name) as HTMLInputElement).value).toBe("Calls");
  expect(blockWrites()).toEqual([]);
});

test("Cancel in the bar drops the draft: the panel shows the saved Block again and nothing is sent", async () => {
  await openOn("2026-12-10");
  edit(copy.records.blocks.name, "Calls");
  edit(copy.records.blocks.start, "11:00");
  fireEvent.click(inPanel(copy.common.cancel));

  await waitFor(() => expect(barClean()).toBe(true));
  expect((within(panel()).getByLabelText(copy.records.blocks.name) as HTMLInputElement).value).toBe("Outreach");
  expect((within(panel()).getByLabelText(copy.records.blocks.start) as HTMLInputElement).value).toBe("09:00");
  expect(blockWrites()).toEqual([]);
});

test("closing the panel with a draft asks to discard: Keep Editing keeps it, Discard closes with nothing sent", async () => {
  await openOn("2026-12-10");
  edit(copy.records.blocks.name, "Calls");
  const discard = copy.common.components.discardChanges;

  fireEvent.click(within(panel()).getByRole("button", { name: copy.common.close }));
  fireEvent.click(within(await question(discard.title)).getByRole("button", { name: discard.cancelButton }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(barClean()).toBe(false);

  fireEvent.click(within(panel()).getByRole("button", { name: copy.common.close }));
  fireEvent.click(within(await question(discard.title)).getByRole("button", { name: discard.confirmButton }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(address()).toBe("/calendar");
  expect(blockWrites()).toEqual([]);
});

test("leaving the Calendar with a draft asks to discard", async () => {
  await openOn("2026-12-10");
  edit(copy.records.blocks.name, "Calls");
  const discard = copy.common.components.discardChanges;

  fireEvent.click(screen.getAllByRole("link", { name: copy.app.nav.dashboard, hidden: true })[0] as HTMLElement);
  fireEvent.click(within(await question(discard.title)).getByRole("button", { name: discard.cancelButton }));
  await waitFor(() => expect(barClean()).toBe(false));
  expect(window.location.pathname).toBe("/calendar");
  expect(blockWrites()).toEqual([]);
});

test("Delete in the panel asks each time: This and Following Blocks takes that day and the rest away", async () => {
  await openOn("2026-12-10");
  await waitFor(() => expect(pieces()).toHaveLength(5));

  fireEvent.click(screen.getByRole("button", { name: copy.records.delete.action(copy.terms.block) }));
  fireEvent.click(within(await question(scope.deleteTitle("Outreach"))).getByRole("button", { name: scope.after }));

  await waitFor(() => expect(pieces()).toHaveLength(3));
  expect(address()).toBe("/calendar");
  await waitFor(() => expect(blockWrites()).toEqual([{ method: "DELETE", url: `${dayPath("2026-12-10")}?scope=after&timeZone=${encodeURIComponent(zone)}&weekStart=monday`, body: undefined }]));
});

test("a series' address with no day opens its next day from today", async () => {
  await openAddress(`/calendar?block=${outreach.id}`);
  await screen.findByRole("dialog", { name: "Outreach" });
  await waitFor(() => expect(address()).toBe(`/calendar?block=${outreach.id}&on=2026-12-09`));
});

test("an address whose day is not one of the series' days opens no panel and stays on its days", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-12`);
  await waitFor(() => expect(address()).toBe("/calendar"));
  expect(screen.queryByRole("dialog", { name: "Outreach" })).toBeNull();
  expect(pieces()).toHaveLength(5);
});

const deletedDay = testRecord(91, { ...outreach.values, ...blockValues({ start: at("2026-12-10", 9), end: at("2026-12-10", 10) }), series: outreach.id, seriesDay: "2026-12-10", skipped: true });

test("an address of a deleted day by the series and day opens no panel", async () => {
  setup([outreach, deletedDay]);
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-10`);
  await waitFor(() => expect(pieces()).toHaveLength(4));
  await waitFor(() => expect(address()).toBe("/calendar"));
  expect(screen.queryByRole("dialog", { name: "Outreach" })).toBeNull();
  expect(blockWrites()).toEqual([]);
});

test("an address of a deleted day by its own id opens no panel and says the Block doesn't exist", async () => {
  setup([outreach, deletedDay]);
  await openAddress(`/calendar?block=${deletedDay.id}`);
  expect(await screen.findByText(copy.calendar.blockGone)).toBeDefined();
  await waitFor(() => expect(address()).toBe("/calendar"));
  expect(screen.queryByRole("dialog", { name: "Outreach" })).toBeNull();
  expect(blockWrites()).toEqual([]);
});

test("an address of a day outside the shown days shows that day with its panel", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-17`);
  await waitFor(() => expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({ block: outreach.id, on: "2026-12-17", day: "2026-12-17" }));
  await screen.findByRole("dialog", { name: "Outreach" });
  expect(pieceOn("Thursday, December 17")).toBeDefined();
});

test("every 2 weeks draws its days by the week start in Settings", async () => {
  const fortnight = testRecord(91, {
    ...emptyEntityValues(blockType),
    name: "Fortnight",
    color: null,
    ...blockValues({ start: at("2026-11-29", 9), end: at("2026-11-29", 10) }, reminderOf({ at: at("2026-11-29", 9), timed: true }, "weekly", { days: [0, 1], every: 2 })),
  });
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  Object.assign(lists.settings, settingDefaults, { weekStart: "sunday" });
  serve({ records: { blocks: [fortnight] }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
  await openAddress("/calendar?view=day&day=2026-12-14");
  await screen.findByRole("button", { name: /^Fortnight, / });
});

const repeatRow = () => screen.getByRole("button", { name: new RegExp(`^${copy.records.notes.repeat}`) });

function repeatGroup() {
  if (repeatRow().getAttribute("aria-expanded") === "false") fireEvent.click(repeatRow());
  return screen.getByRole("radiogroup", { name: copy.records.notes.repeat });
}

const foldRepeat = () => fireEvent.click(repeatRow());

async function endWith(name: string) {
  repeatGroup();
  const group = screen.getByRole("radiogroup", { name: copy.records.notes.ends });
  const choice = within(group).getByRole("radio", { name });
  fireEvent.click(choice);
  await waitFor(() => expect(choice.getAttribute("aria-checked")).toBe("true"));
}

test("Weekly on a one-off Block saves its repeat in one change, and the panel then shows that day of it", async () => {
  const single = testRecord(93, { ...emptyEntityValues(blockType), name: "Prep", color: null, ...blockValues({ start: at("2026-12-10", 13), end: at("2026-12-10", 14) }) });
  setup([single]);
  await openAddress(`/calendar?block=${single.id}`);
  await screen.findByRole("dialog", { name: "Prep" });

  fireEvent.click(within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.weekly }));
  expect(blockWrites()).toEqual([]);
  const repeat = repeatRow();
  foldRepeat();

  await waitFor(() =>
    expect(blockWrites()).toEqual([
      {
        method: "PATCH",
        url: `/api/entities/blocks/${single.id}`,
        body: blockValues({ start: at("2026-12-10", 13), end: at("2026-12-10", 14) }, reminderOf({ at: at("2026-12-10", 13), timed: true }, "weekly")),
      },
    ]),
  );
  await waitFor(() => expect(address()).toBe(`/calendar?block=${single.id}&on=2026-12-10`));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await waitFor(() => expect(noBar()).not.toBeNull());
  expect(repeat.isConnected).toBe(true);
});

test("Weekly on days that leave out a one-off Block's day moves the Block to the first chosen day on or after it, keeping its length", async () => {
  const single = testRecord(93, { ...emptyEntityValues(blockType), name: "Prep", color: null, ...blockValues({ start: at("2026-12-10", 13), end: at("2026-12-10", 14) }) });
  setup([single]);
  await openAddress(`/calendar?block=${single.id}`);
  await screen.findByRole("dialog", { name: "Prep" });

  fireEvent.click(within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.weekly }));
  const well = screen.getByRole("group", { name: copy.records.notes.repeat });
  fireEvent.click(within(well).getByRole("button", { name: formatWeekdayOf(1, "long") }));
  fireEvent.click(within(well).getByRole("button", { name: formatWeekdayOf(4, "long") }));
  const repeat = repeatRow();
  foldRepeat();

  const moved = { start: at("2026-12-14", 13), end: at("2026-12-14", 14) };
  await waitFor(() =>
    expect(blockWrites()).toEqual([{ method: "PATCH", url: `/api/entities/blocks/${single.id}`, body: blockValues(moved, reminderOf({ at: moved.start, timed: true }, "weekly", { days: [1] })) }]),
  );
  await waitFor(() => expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({ block: single.id, on: "2026-12-14", day: "2026-12-14" }));
  await waitFor(() => expect(noBar()).not.toBeNull());
  expect(repeat.isConnected).toBe(true);
});

test("a Repeat change leaves This Block out of the question; This and Following Blocks stops the series from that day on", async () => {
  await openOn("2026-12-10");

  fireEvent.click(within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.never }));
  foldRepeat();
  await act(async () => {});
  expect(blockWrites()).toEqual([]);

  const asked = await save();
  expect(answers(asked)).toEqual([scope.after, scope.all]);
  fireEvent.click(within(asked).getByRole("button", { name: scope.after }));

  await waitFor(() =>
    expect(blockWrites()).toEqual([
      {
        method: "PATCH",
        url: dayPath("2026-12-10"),
        body: {
          scope: "after",
          values: blockValues({ start: at("2026-12-10", 9), end: at("2026-12-10", 10) }, reminderOf({ at: at("2026-12-10", 9), timed: true }, "never")),
          timeZone: zone,
          weekStart: "monday",
        },
      },
    ]),
  );
  await waitFor(() => expect(address()).toMatch(/^\/calendar\?block=[^&]+$/));
  expect(address()).not.toContain(outreach.id);
});

test("a Repeat change on a past day offers All Blocks alone", async () => {
  await openOn("2026-12-08");
  fireEvent.click(within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.daily }));
  expect(answers(await save())).toEqual([scope.all]);
});

test("Ends set on one day and saved for All Blocks gives the series its end day, at the series' own time", async () => {
  await openOn("2026-12-10");
  await endWith(copy.records.notes.endings.on);
  const box = screen.getByLabelText(copy.records.notes.endDay) as HTMLInputElement;
  expect(box.min).toBe("2026-12-10");
  expect(box.value).toBe("2027-01-10");
  fireEvent.change(box, { target: { value: "2026-12-31" } });
  foldRepeat();

  fireEvent.click(within(await save()).getByRole("button", { name: scope.all }));

  const onTheDay = { ...weekdays, at: at("2026-12-10", 9), until: "2026-12-31" };
  await waitFor(() =>
    expect(blockWrites()).toEqual([
      {
        method: "PATCH",
        url: dayPath("2026-12-10"),
        body: { scope: "all", values: blockValues({ start: at("2026-12-10", 9), end: at("2026-12-10", 10) }, onTheDay), timeZone: zone, weekStart: "monday" },
      },
    ]),
  );
});

test("many Repeat changes show the bar at the first one and go out in the one write Save makes", async () => {
  await openOn("2026-12-10");
  const well = () => screen.getByRole("group", { name: copy.records.notes.repeat });
  fireEvent.click(within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.daily }));
  expect(barClean()).toBe(false);
  fireEvent.click(within(well()).getByRole("button", { name: "More Days" }));
  fireEvent.click(within(well()).getByRole("radio", { name: copy.optionLists.fixed.repeats.weekly }));
  await act(async () => {});
  expect(blockWrites()).toEqual([]);

  fireEvent.click(within(await save()).getByRole("button", { name: scope.after }));
  await waitFor(() => expect(blockWrites()).toHaveLength(1));
  expect(blockWrites()[0]).toMatchObject({ method: "PATCH", url: dayPath("2026-12-10"), body: { scope: "after", values: { start: { ...weekdays, at: at("2026-12-10", 9), every: 2 } } } });
});

test("Escape in the Repeat well drops its changes and keeps the panel open", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-10`);
  const panel = await screen.findByRole("dialog", { name: "Outreach" });
  const never = within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.never });
  fireEvent.click(never);
  expect(barDirty()).toBe(true);
  fireEvent.keyDown(never, { key: "Escape" });
  expect(repeatRow().getAttribute("aria-expanded")).toBe("false");
  expect(repeatRow().textContent).toBe(copy.optionLists.fixed.repeats.weekly);
  expect(barClean()).toBe(true);
  expect(panel.isConnected).toBe(true);
  await act(async () => {});
  expect(blockWrites()).toEqual([]);
});

test("typing a new Name in a repeating Block enables Save without blurring first", async () => {
  await openOn("2026-12-10");
  const name = within(panel()).getByRole("textbox", { name: copy.records.blocks.name });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Calls" } });
  expect(barDirty()).toBe(true);
  fireEvent.change(name, { target: { value: "Calls " } });
  expect(name).toHaveProperty("value", "Calls ");
  fireEvent.click(inPanel(copy.common.save));
  expect(await question(scope.saveTitle)).toBeDefined();
});

test("Never on the first day of a repeating Block makes it a one-off, and the address drops the day", async () => {
  const prep = testRecord(94, {
    ...emptyEntityValues(blockType),
    name: "Prep",
    color: null,
    ...blockValues({ start: at("2026-12-10", 13), end: at("2026-12-10", 14) }, reminderOf({ at: at("2026-12-10", 13), timed: true }, "weekly")),
  });
  setup([prep]);
  await openAddress(`/calendar?block=${prep.id}&on=2026-12-10`);
  await screen.findByRole("dialog", { name: "Prep" });

  fireEvent.click(within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.never }));
  foldRepeat();
  fireEvent.click(inPanel(copy.common.save));
  fireEvent.click(within(await question(scope.saveTitle)).getByRole("button", { name: scope.after }));

  await waitFor(() => expect(blockWrites()).toHaveLength(1));
  expect(blockWrites()[0]?.url).toBe(`/api/entities/blocks/${prep.id}/days/2026-12-10`);
  await waitFor(() => expect(address()).toBe(`/calendar?block=${prep.id}`));
  await act(() => new Promise((done) => setTimeout(done, 50)));
  expect(address()).toBe(`/calendar?block=${prep.id}`);
  expect(screen.queryByRole("combobox", { name: copy.records.notes.ends })).toBeNull();
});

const routine = testRecord(95, { ...outreach.values, name: "Deep Work", routine: true });
const routinePath = (day: string) => `/api/entities/blocks/${routine.id}/days/${day}`;
const routineOn = (name: string) => pieceOn(name, "Deep Work");
const markedRoutine = (piece: HTMLElement) => piece.querySelector("[data-slot=routine-mark]") !== null;

test("in List view a Routine day's row carries the Routine mark at its end and an ordinary Block's row does not", async () => {
  setup([routine, outreach]);
  await openAddress("/calendar?view=list");
  const row = (title: string) => screen.getAllByRole("button", { name: new RegExp(`^${title}, `) })[0] as HTMLElement;
  await waitFor(() => expect(row("Deep Work")).toBeDefined());

  expect(markedRoutine(row("Deep Work").closest("li") as HTMLElement)).toBe(true);
  expect(markedRoutine(row("Outreach").closest("li") as HTMLElement)).toBe(false);
});

async function openRoutine(day = "2026-12-10") {
  setup([routine]);
  await openAddress(`/calendar?block=${routine.id}&on=${day}`);
  return screen.findByRole("dialog", { name: "Deep Work" });
}

test("a Routine day is marked as one in the grid and its panel says where it comes from, with no Repeat and a way to the Planner", async () => {
  setup([routine, outreach]);
  await openAddress(`/calendar?block=${routine.id}&on=2026-12-10`);
  const opened = await screen.findByRole("dialog", { name: "Deep Work" });

  expect(markedRoutine(routineOn("Thursday, December 10"))).toBe(true);
  expect(markedRoutine(pieceOn("Thursday, December 10"))).toBe(false);
  expect(routineOn("Thursday, December 10").getAttribute("aria-label")).toMatch(new RegExp(`, ${copy.calendar.routineMark}$`));
  expect(within(opened).getByText(copy.calendar.fromRoutine)).toBeDefined();
  expect(within(opened).queryByRole("button", { name: new RegExp(`^${copy.records.notes.repeat}`) })).toBeNull();
  expect(within(opened).getByRole("link", { name: copy.calendar.openPlanner }).getAttribute("href")).toBe(`/planner?block=${routine.id}`);
});

test("Open in Planner on a Routine day's panel opens the Planner on that Block, and the Calendar does not take it back", async () => {
  const opened = await openRoutine();
  fireEvent.click(within(opened).getByRole("link", { name: copy.calendar.openPlanner }));

  await waitFor(() => expect(document.querySelector("[data-slot=calendar-plan-head]")).not.toBeNull());
  expect(address()).toBe(`/planner?block=${routine.id}`);
});

test("a name typed on a Routine day saves for that day when the panel's close button closes it", async () => {
  const opened = await openRoutine();
  const name = within(opened).getByRole("textbox", { name: copy.records.blocks.name });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Deep Work Q" } });
  fireEvent.click(within(opened).getByRole("button", { name: copy.common.close }));

  await waitFor(() => expect(blockWrites().map((write) => write.url)).toEqual([routinePath("2026-12-10")]));
  expect(blockWrites()[0]?.body).toMatchObject({ scope: "day", values: { name: "Deep Work Q" } });
});

test("a day of a Routine Block that has since ended still says where it comes from, with no way to the Planner", async () => {
  const ended = testRecord(96, { ...routine.values, name: "Old Work", start: reminderOf({ at: at("2026-11-30", 9), timed: true }, "weekly", { days: [1, 2, 3, 4, 5], until: "2026-12-11" }) });
  setup([ended]);
  await openAddress(`/calendar?block=${ended.id}&on=2026-12-10`);
  const opened = await screen.findByRole("dialog", { name: "Old Work" });

  await waitFor(() => expect(within(opened).getByText(copy.calendar.fromRoutine)).toBeDefined());
  await act(async () => {});
  expect(within(opened).queryByRole("link", { name: copy.calendar.openPlanner })).toBeNull();
});

test("a drop of a Routine day asks nothing, sends one write for that day, and the moved Block is no longer marked", async () => {
  setup([routine]);
  await openAddress("/calendar?view=day&day=2026-12-10");
  const [piece] = await screen.findAllByRole("button", { name: /^Deep Work, / });
  const grid = document.querySelector<HTMLElement>("[data-slot=calendar-grid]") as HTMLElement;
  vi.spyOn(grid, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 700, 2400));
  drag(piece as HTMLElement, 910, 1110);

  await waitFor(() =>
    expect(blockWrites()).toEqual([
      { method: "PATCH", url: routinePath("2026-12-10"), body: { scope: "day", values: blockValues({ start: at("2026-12-10", 11), end: at("2026-12-10", 12) }), timeZone: zone, weekStart: "monday" } },
    ]),
  );
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await waitFor(() => expect(screen.getByRole("button", { name: /^Deep Work, / }).getAttribute("aria-label")).toContain(copy.calendar.timeRange("11:00 AM", "12:00 PM")));
  expect(markedRoutine(screen.getByRole("button", { name: /^Deep Work, / }))).toBe(false);
});

test("a rename on a Routine day saves at once with no bar, and the panel stays open on the new Block with focus kept where it went and the same rows", async () => {
  await openRoutine();
  const name = within(panel()).getByRole("textbox", { name: copy.records.blocks.name });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Calls" } });
  const start = within(panel()).getByLabelText(copy.records.blocks.start);
  act(() => start.focus());

  await waitFor(() => expect(blockWrites()).toEqual([{ method: "PATCH", url: routinePath("2026-12-10"), body: { scope: "day", values: { name: "Calls" }, timeZone: zone, weekStart: "monday" } }]));
  const made = api.records.blocks?.find((record) => record.values.name === "Calls" && record.values.series === null);
  await waitFor(() => expect(address()).toBe(`/calendar?block=${made?.id}`));
  expect(await screen.findByRole("dialog", { name: "Calls" })).toBeDefined();
  expect(noBar()).toBeNull();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(document.activeElement).toBe(start);
  expect(start.isConnected).toBe(true);
  expect(within(panel()).getByText(copy.calendar.fromRoutine)).toBeDefined();
  expect(within(panel()).queryByRole("button", { name: new RegExp(`^${copy.records.notes.repeat}`) })).toBeNull();
});

test("a later edit on a Routine day made before its first save is answered goes to the new Block, not the deleted day", async () => {
  await openRoutine();
  const patch = holdPatches();
  edit(copy.records.blocks.name, "Calls");
  edit(copy.records.blocks.start, "11:00");
  await act(async () => {});
  patch.release();

  await waitFor(() => expect(blockWrites()).toHaveLength(2));
  const made = api.records.blocks?.find((record) => record.values.name === "Calls" && record.values.series === null);
  expect(blockWrites()[0]?.url).toBe(routinePath("2026-12-10"));
  expect(blockWrites()[1]).toMatchObject({ method: "PATCH", url: `/api/entities/blocks/${made?.id}` });
  await waitFor(() => expect(screen.getByRole("button", { name: /^Calls, / }).getAttribute("aria-label")).toContain(copy.calendar.timeRange("11:00 AM", "12:00 PM")));
});

test("notes and links on a Routine day save to that day alone while staying on the Routine, and carry over if the day later detaches", async () => {
  const dana = testRecord(97, { ...emptyEntityValues(contactType), name: "Dana Levi" });
  setup([routine], [dana]);
  await openAddress(`/calendar?block=${routine.id}&on=2026-12-10`);
  await screen.findByRole("dialog", { name: "Deep Work" });

  const box = notesBox();
  act(() => {
    box.focus();
    box.editor.commands.insertContent("Warm intros first");
  });
  fireEvent.blur(box);

  await waitFor(() =>
    expect(blockWrites()).toEqual([{ method: "PATCH", url: routinePath("2026-12-10"), body: { scope: "day", values: { notes: doc("Warm intros first") }, timeZone: zone, weekStart: "monday" } }]),
  );
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(address()).toBe(`/calendar?block=${routine.id}&on=2026-12-10`);
  expect(markedRoutine(routineOn("Thursday, December 10"))).toBe(true);
  expect(within(panel()).getByText(copy.calendar.fromRoutine)).toBeDefined();
  expect(within(panel()).getByRole("link", { name: copy.calendar.openPlanner }).getAttribute("href")).toBe(`/planner?block=${routine.id}`);

  await addLink(/Dana Levi/);
  await waitFor(() => expect(blockWrites()).toHaveLength(2));
  expect(blockWrites()[1]).toEqual({
    method: "PATCH",
    url: routinePath("2026-12-10"),
    body: { scope: "day", values: { links: [{ type: "contacts", id: dana.id }] }, timeZone: zone, weekStart: "monday" },
  });
  await waitFor(() => expect(linkNames(panel())).toEqual(["Dana Levi"]));

  fireEvent.click(routineOn("Friday, December 11"));
  await waitFor(() => expect(address()).toBe(`/calendar?block=${routine.id}&on=2026-12-11`));
  await waitFor(() => expect(notesBox().textContent).toBe(""));
  expect(linkNames(panel())).toEqual([]);

  fireEvent.click(routineOn("Thursday, December 10"));
  await waitFor(() => expect(address()).toBe(`/calendar?block=${routine.id}&on=2026-12-10`));
  await waitFor(() => expect(notesBox().textContent).toBe("Warm intros first"));
  expect(linkNames(panel())).toEqual(["Dana Levi"]);

  edit(copy.records.blocks.name, "Calls");
  const detached = await waitFor(() => {
    const found = api.records.blocks?.find((record) => record.values.name === "Calls" && record.values.series === null);
    expect(found).toBeDefined();
    return found as EntityRecord;
  });
  await waitFor(() => expect(address()).toBe(`/calendar?block=${detached.id}`));
  expect(detached.values.notes).toEqual(doc("Warm intros first"));
  expect(detached.values.links).toEqual([{ type: "contacts", id: dana.id }]);
  expect(notesBox().textContent).toBe("Warm intros first");
  expect(linkNames(panel())).toEqual(["Dana Levi"]);
});

test("Delete in a Routine day's panel and the Delete key each delete that day alone with no question", async () => {
  await openRoutine();
  await waitFor(() => expect(pieces("Deep Work")).toHaveLength(5));
  const deleteDay = (day: string) => ({ method: "DELETE", url: `${routinePath(day)}?scope=day&timeZone=${encodeURIComponent(zone)}&weekStart=monday`, body: undefined });

  fireEvent.click(inPanel(copy.records.delete.action(copy.terms.block)));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(blockWrites()).toEqual([deleteDay("2026-12-10")]));

  const friday = routineOn("Friday, December 11");
  act(() => friday.focus());
  fireEvent.keyDown(friday, { key: "Delete" });
  await waitFor(() => expect(blockWrites()).toEqual([deleteDay("2026-12-10"), deleteDay("2026-12-11")]));
  await waitFor(() => expect(pieces("Deep Work")).toHaveLength(3));
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

function holdEachPatch(failing: readonly number[] = []) {
  const sent: { url: string; body: unknown }[] = [];
  const waiting: (() => void)[] = [];
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method !== "PATCH") return rest(url, init);
    sent.push({ url, body: JSON.parse(String(init.body)) });
    const number = sent.length;
    await new Promise<void>((go) => waiting.push(go));
    return failing.includes(number) ? Response.json({ message: "Not saved." }, { status: 400 }) : rest(url, init);
  });
  return {
    sent,
    answer: async () => {
      await waitFor(() => expect(waiting.length).toBeGreaterThan(0));
      await act(async () => waiting.shift()?.());
    },
  };
}

const labelOf = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title}, `), hidden: true }).getAttribute("aria-label");
const madeFromRoutine = () => api.records.blocks?.find((record) => record.id !== routine.id && record.values.series === null);

test("edits on a Routine day go out in the order made, also after the day became its own Block, and the last one stays", async () => {
  await openRoutine();
  const held = holdEachPatch();
  edit(copy.records.blocks.name, "Alpha");
  await waitFor(() => expect(held.sent).toHaveLength(1));
  edit(copy.records.blocks.name, "Beta");
  await held.answer();
  await waitFor(() => expect(held.sent).toHaveLength(2));
  const made = madeFromRoutine();
  await waitFor(() => expect(address()).toBe(`/calendar?block=${made?.id}`));

  edit(copy.records.blocks.name, "Gamma");
  await act(async () => {});
  expect(held.sent).toHaveLength(2);
  await held.answer();
  await waitFor(() => expect(held.sent).toHaveLength(3));
  await held.answer();

  await waitFor(() => expect(madeFromRoutine()?.values.name).toBe("Gamma"));
  expect(held.sent.map((write) => write.url)).toEqual([routinePath("2026-12-10"), `/api/entities/blocks/${made?.id}`, `/api/entities/blocks/${made?.id}`]);
  expect(held.sent.map((write) => write.body)).toEqual([{ scope: "day", values: { name: "Alpha" }, timeZone: zone, weekStart: "monday" }, { name: "Beta" }, { name: "Gamma" }]);
  await waitFor(() => expect(labelOf("Gamma")).toBeTruthy());
});

test("on a Routine day only the newest answer draws, and a failed edit goes back to the last one saved", async () => {
  setup([routine]);
  await openAddress(`/calendar?view=day&day=2026-12-10&block=${routine.id}&on=2026-12-10`);
  await screen.findByRole("dialog", { name: "Deep Work" });
  const grid = document.querySelector<HTMLElement>("[data-slot=calendar-grid]") as HTMLElement;
  vi.spyOn(grid, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 700, 2400));
  const held = holdEachPatch([3]);
  edit(copy.records.blocks.name, "Calls");
  await waitFor(() => expect(held.sent).toHaveLength(1));
  drag(screen.getByRole("button", { name: /^Calls, /, hidden: true }), 910, 1110);
  await waitFor(() => expect(labelOf("Calls")).toContain(copy.calendar.timeRange("11:00 AM", "12:00 PM")));
  edit(copy.records.blocks.end, "12:30");
  await waitFor(() => expect(labelOf("Calls")).toContain(copy.calendar.timeRange("11:00 AM", "12:30 PM")));

  await held.answer();
  await held.answer();
  await waitFor(() => expect(held.sent).toHaveLength(3));
  await act(async () => {});
  expect(labelOf("Calls")).toContain(copy.calendar.timeRange("11:00 AM", "12:30 PM"));

  await held.answer();
  await waitFor(() => expect(labelOf("Calls")).toContain(copy.calendar.timeRange("11:00 AM", "12:00 PM")));
});

test("a Routine day being changed keeps its Routine mark until its own Block is answered", async () => {
  await openRoutine();
  const held = holdEachPatch();
  edit(copy.records.blocks.name, "Calls");
  await waitFor(() => expect(held.sent).toHaveLength(1));
  await waitFor(() => expect(labelOf("Calls")).toMatch(new RegExp(`, ${copy.calendar.routineMark}$`)));
  expect(markedRoutine(screen.getByRole("button", { name: /^Calls, /, hidden: true }))).toBe(true);

  await held.answer();
  await waitFor(() => expect(markedRoutine(screen.getByRole("button", { name: /^Calls, /, hidden: true }))).toBe(false));
  expect(labelOf("Calls")).not.toMatch(new RegExp(`, (${copy.calendar.routineMark}|${copy.calendar.repeatsMark})$`));
});

test("opening a noted Routine day waits for its part record before mounting editable Notes and Links", async () => {
  const dana = testRecord(97, { ...emptyEntityValues(contactType), name: "Dana Levi" });
  const part = testRecord(98, {
    ...routine.values,
    series: routine.id,
    seriesDay: "2026-12-10",
    skipped: false,
    routine: true,
    notes: doc("Keep this note"),
    links: [{ type: "contacts", id: dana.id }],
    ...blockValues({ start: at("2026-12-10", 9), end: at("2026-12-10", 10) }),
  });
  setup([routine, part], [dana]);
  const waitPart = hold();
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === `/api/entities/blocks/${part.id}` && (!init?.method || init.method === "GET")) await waitPart.promise;
    return rest(url, init);
  });

  await openAddress(`/calendar?block=${routine.id}&on=2026-12-10`);
  const opened = await screen.findByRole("dialog", { name: "Deep Work" });
  expect(within(opened).getByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  expect(within(opened).queryByRole("textbox", { name: copy.terms.notes.title })).toBeNull();

  act(() => waitPart.release());
  await waitFor(() => expect(notesBox().textContent).toBe("Keep this note"));
  expect(linkNames(panel())).toEqual(["Dana Levi"]);
});

test.each([scope.after, scope.all])("what is typed after Save for %s and before its answer stays in the panel, and the next Save sends it", async (answer) => {
  await openOn("2026-12-10");
  edit(copy.records.blocks.name, "Calls");
  const asked = await save();
  const patch = holdPatches();
  fireEvent.click(within(asked).getByRole("button", { name: answer }));
  await act(async () => {});

  const name = within(panel()).getByRole("textbox", { name: copy.records.blocks.name });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Calls with leads" } });
  act(() => {
    notesBox().editor.commands.insertContent("Warm intros first");
  });
  patch.release();
  await waitFor(() => expect(blockWrites()).toHaveLength(1));
  await waitFor(() => expect(pieces("Calls").length).toBeGreaterThan(0));
  await act(async () => {});

  expect((within(panel()).getByRole("textbox", { name: copy.records.blocks.name }) as HTMLTextAreaElement).value).toBe("Calls with leads");
  expect(notesBox().textContent).toBe("Warm intros first");
  expect(document.activeElement).toBe(name);

  fireEvent.click(within(await save()).getByRole("button", { name: scope.all }));
  await waitFor(() => expect(blockWrites()).toHaveLength(2));
  expect(blockWrites()[1]).toMatchObject({ body: { scope: "all", values: { name: "Calls with leads", notes: doc("Warm intros first") } } });
});

test("what is typed after a Save that ends the repeat, and before its answer, saves to the Block it became", async () => {
  await openOn("2026-12-10");
  fireEvent.click(within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.never }));
  foldRepeat();
  const asked = await save();
  const patch = holdPatches();
  fireEvent.click(within(asked).getByRole("button", { name: scope.after }));
  await act(async () => {});
  edit(copy.records.blocks.name, "Last outreach");
  patch.release();

  await waitFor(() => expect(blockWrites()).toHaveLength(2));
  const made = api.records.blocks?.find((record) => record.values.name === "Last outreach");
  expect(blockWrites()[1]).toEqual({ method: "PATCH", url: `/api/entities/blocks/${made?.id}`, body: { name: "Last outreach" } });
  await waitFor(() => expect(address()).toBe(`/calendar?block=${made?.id}`));
  expect(await screen.findByRole("dialog", { name: "Last outreach" })).toBeDefined();
});

test("a Block whose record fails to load says so in its panel, and Try Again loads its fields", async () => {
  const rest = globalThis.fetch;
  let failing = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (failing && url === `/api/entities/blocks/${outreach.id}`) return Response.json({ message: "The server is busy." }, { status: 400 });
    return rest(url, init);
  });
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-10`);
  const opened = await screen.findByRole("dialog", { name: "Outreach" });
  const alert = await within(opened).findByRole("alert");
  expect(alert.textContent).toContain(copy.common.loadError(blockType.labels.title.one));
  expect(within(opened).queryByRole("textbox", { name: copy.records.blocks.name })).toBeNull();

  failing = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await within(opened).findByRole("textbox", { name: copy.records.blocks.name })).toBeDefined();
  expect(within(opened).queryByRole("alert")).toBeNull();
});

test("Undo of a Routine day's first note with its panel open goes back to the Routine's notes, with no load error while the week is read", async () => {
  await openRoutine();
  const box = notesBox();
  act(() => {
    box.focus();
    box.editor.commands.insertContent("Warm intros first");
  });
  fireEvent.blur(box);
  await waitFor(() => expect(blockWrites()).toHaveLength(1));
  await act(async () => {});

  const week = hold();
  const rest = globalThis.fetch;
  const answered: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/changes/")) {
      api.records.blocks = (api.records.blocks ?? []).filter((record) => record.values.series !== routine.id);
      return Response.json({ undone: { id: "1", label: "undone" } });
    }
    if (url.includes("/dated")) await week.promise;
    const answer: Response = await rest(url, init);
    answered.push(`${answer.status} ${url}`);
    return answer;
  });
  act(() => (document.activeElement as HTMLElement).blur());
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await waitFor(() => expect(answered.some((line) => line.startsWith("404 /api/entities/blocks/"))).toBe(true));
  await act(async () => {});
  expect(within(panel()).queryByRole("alert")).toBeNull();

  week.release();
  await waitFor(() => expect(notesBox().textContent).toBe(""));
  expect(within(panel()).queryByRole("alert")).toBeNull();
});

test("Remind in a repeating Block's panel saves to the whole series with no scope question", async () => {
  await openOn("2026-12-10");
  const remind = within(panel()).getByRole("button", { name: new RegExp(`^${copy.records.blocks.remind}, `) });
  fireEvent.click(remind);
  fireEvent.click(await screen.findByRole("radio", { name: copy.common.lead.atStart }));
  fireEvent.click(remind);
  await waitFor(() => expect(barClean()).toBe(false));
  expect(blockWrites()).toEqual([]);
  fireEvent.click(inPanel(copy.common.save));
  await waitFor(() => expect(blockWrites()).toEqual([{ method: "PATCH", url: dayPath("2026-12-10"), body: { scope: "all", values: { remind: 0 }, timeZone: zone, weekStart: "monday" } }]));
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("a Routine day shows the Planner's note and no Remind; emptied, it stays empty while the other days keep the note", async () => {
  setup([testRecord(95, { ...routine.values, notes: doc("Every week") })]);
  await openAddress(`/calendar?block=${routine.id}&on=2026-12-10`);
  await screen.findByRole("dialog", { name: "Deep Work" });
  await waitFor(() => expect(notesBox().textContent).toBe("Every week"));
  expect(within(panel()).queryByRole("button", { name: new RegExp(`^${copy.records.blocks.remind}, `) })).toBeNull();
  const box = notesBox();
  act(() => {
    box.focus();
    box.editor.commands.clearContent(true);
  });
  fireEvent.blur(box);
  await waitFor(() => expect(blockWrites().map((write) => write.body)).toEqual([{ scope: "day", values: { notes: null }, timeZone: zone, weekStart: "monday" }]));

  fireEvent.click(routineOn("Friday, December 11"));
  await waitFor(() => expect(notesBox().textContent).toBe("Every week"));
  fireEvent.click(routineOn("Thursday, December 10"));
  await waitFor(() => expect(address()).toBe(`/calendar?block=${routine.id}&on=2026-12-10`));
  await waitFor(() => expect(notesBox().textContent).toBe(""));
});
