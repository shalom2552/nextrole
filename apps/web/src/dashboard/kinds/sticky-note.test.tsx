import { copy, emptyEntityValues, noteType, optionLists, type RichTextDoc, type Dashboard, type Widget, defaultDashboard } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../../App";
import { fakeEntitiesApi, testRecord } from "../../entities/fake-api";
import { answerEmpty } from "../../notifications/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../../option-lists/fake-api";
import { widgetKinds } from "../kinds";
import stickyNote from "./sticky-note";

const words = copy.dashboard.kinds.stickyNote;
const richText = copy.common.components.richText;
const [, red, blue] = testPalette as [(typeof testPalette)[number], (typeof testPalette)[number], (typeof testPalette)[number]];

const paragraphs = (...lines: string[]): RichTextDoc => ({ type: "doc", content: lines.map((line) => ({ type: "paragraph", content: [{ type: "text", text: line }] })) });
const bolded = (line: string): RichTextDoc => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: line, marks: [{ type: "bold" }] }] }] });

const note = (n: number, values: Record<string, unknown>, updatedAt = "2026-11-11T09:00:00.000Z") => ({
  ...testRecord(n, { ...emptyEntityValues(noteType), ...values }),
  updatedAt,
});

const salary = note(1, { title: "Salary research", body: paragraphs("Berlin pays 85K.", "Remote pays more.") }, "2026-11-20T09:00:00.000Z");
const weekly = note(
  2,
  { title: "Weekly review", body: paragraphs("Check every open application."), reminder: { at: "2026-11-20T00:00:00.000Z", timed: false, repeat: "weekly", days: [], anchor: null } },
  "2026-11-25T09:00:00.000Z",
);
const empty = note(3, { title: "Empty one" }, "2026-11-01T09:00:00.000Z");

const sticky = (n: number, options: Record<string, unknown>): Widget => ({ id: testId(n), kind: stickyNote.slug, width: 1, home: "main", stack: 0, options });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

async function openDashboard(widgets: Widget[], notes = [salary, weekly, empty]) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  const dashboard: Dashboard = { ...defaultDashboard, widgets };
  const api = fakeEntitiesApi({
    records: { notes: structuredClone(notes), organizations: [testRecord(40, { name: "Acme" })], contacts: [] },
    fallback: (url, init) => (url.startsWith("/api/option-lists") ? lists.fetch(url, init) : answerEmpty(url)),
    dashboard,
  });
  vi.stubGlobal("fetch", api.fetch);
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard });
  return api;
}

const noteWrites = (api: Awaited<ReturnType<typeof openDashboard>>) => api.writes.filter((write) => write.url.startsWith("/api/entities/notes"));

const sentBody = (api: Awaited<ReturnType<typeof openDashboard>>, at: number) => (noteWrites(api)[at]?.body as { body: RichTextDoc } | undefined)?.body;

async function editor(name: string) {
  const region = await screen.findByRole("region", { name });
  return within(region).findByRole("textbox", { name });
}

function selectAll(textbox: HTMLElement) {
  act(() => textbox.focus());
  fireEvent.keyDown(textbox, { key: "a", ctrlKey: true });
}

async function openGear(name: string) {
  fireEvent.click(await screen.findByRole("button", { name: copy.dashboard.settings(name) }));
  return screen.findByRole("dialog", { name: copy.dashboard.settings(name) });
}

test("Sticky Note is a known kind from its file alone, placed as often as you like, one column wide, opened as it is added", () => {
  expect(widgetKinds).toContain(stickyNote);
  expect(stickyNote.several).toBe(true);
  expect(stickyNote.width).toBe(1);
});

test("the Widget is named by its Note and shows the Note's text in the same editor as the Note's page", async () => {
  await openDashboard([sticky(1, { note: salary.id })]);

  const box = await editor("Salary research");
  await waitFor(() => expect(box.textContent).toBe("Berlin pays 85K.Remote pays more."));
  expect(screen.getByRole("textbox", { name: words.titleLabel("Salary research") })).toHaveProperty("value", "Salary research");
  expect(screen.getByRole("toolbar", { name: richText.toolbar })).toBeDefined();
});

test("an empty Note shows the Note page's placeholder", async () => {
  await openDashboard([sticky(1, { note: empty.id })]);

  const box = await editor("Empty one");
  const body = noteType.fields.find((field) => field.key === "body");
  expect(box.querySelector("p")?.getAttribute("data-placeholder")).toBe(body?.placeholder ?? body?.label);
});

test("an edit saves nothing while typing, then one write to the Note's text on blur, and none to the Dashboard", async () => {
  const api = await openDashboard([sticky(1, { note: salary.id })]);
  const box = await editor("Salary research");

  selectAll(box);
  fireEvent.click(screen.getByRole("button", { name: richText.bold }));
  await act(async () => {});
  expect(noteWrites(api)).toEqual([]);
  act(() => box.blur());

  await waitFor(() => expect(noteWrites(api)).toHaveLength(1));
  expect(noteWrites(api)[0]).toMatchObject({ method: "PATCH", url: `/api/entities/notes/${salary.id}` });
  expect(sentBody(api, 0)?.content?.[0]?.content?.[0]?.marks).toEqual([{ type: "bold" }]);
  expect(api.dashboard.writes).toEqual([]);
});

test("a Note pressed and left untouched saves nothing", async () => {
  const api = await openDashboard([sticky(1, { note: salary.id })]);
  const box = await editor("Salary research");

  act(() => box.focus());
  act(() => box.blur());
  await act(async () => {});

  expect(noteWrites(api)).toEqual([]);
});

test("Ctrl+Enter saves the text and keeps the caret; Escape saves and leaves the Note", async () => {
  const api = await openDashboard([sticky(1, { note: empty.id }), sticky(2, { note: weekly.id })]);
  const first = await editor("Weekly review");
  selectAll(first);
  fireEvent.click(within(screen.getByRole("region", { name: "Weekly review" })).getByRole("button", { name: richText.bold }));
  fireEvent.keyDown(first, { key: "Enter", ctrlKey: true });
  await waitFor(() => expect(noteWrites(api)).toEqual([{ method: "PATCH", url: `/api/entities/notes/${weekly.id}`, body: { body: bolded("Check every open application.") } }]));
  expect(document.activeElement).toBe(first);

  fireEvent.click(within(screen.getByRole("region", { name: "Weekly review" })).getByRole("button", { name: richText.italic }));
  fireEvent.keyDown(first, { key: "Escape" });
  await waitFor(() => expect(noteWrites(api)).toHaveLength(2));
  expect(noteWrites(api)[1]).toMatchObject({ method: "PATCH", url: `/api/entities/notes/${weekly.id}` });
  expect(document.activeElement).not.toBe(first);
});

test("@ in the Widget lists records, and the mention is saved in the Note's text", async () => {
  const api = await openDashboard([sticky(1, { note: empty.id })]);
  const box = (await editor("Empty one")) as HTMLElement & { editor: Editor };

  act(() => {
    box.editor.commands.focus();
    box.editor.commands.insertContent("Ask @ac");
  });
  await screen.findByRole("option", { name: /Acme/ });
  fireEvent.keyDown(box, { key: "Enter" });
  act(() => box.blur());

  await waitFor(() => expect(noteWrites(api)).toHaveLength(1));
  expect(sentBody(api, 0)?.content?.[0]?.content?.[1]).toMatchObject({ type: "mention", attrs: { id: testId(40), type: "organizations", label: "Acme" } });
});

test("the header edits the Note's title: Enter saves it with the caret kept, and a blank title goes back without a write", async () => {
  const api = await openDashboard([sticky(1, { note: salary.id })]);
  const title = await screen.findByRole("textbox", { name: words.titleLabel("Salary research") });

  act(() => title.focus());
  fireEvent.change(title, { target: { value: "Salary notes" } });
  fireEvent.keyDown(title, { key: "Enter" });
  await waitFor(() => expect(noteWrites(api)).toEqual([{ method: "PATCH", url: `/api/entities/notes/${salary.id}`, body: { title: "Salary notes" } }]));
  const region = await screen.findByRole("region", { name: "Salary notes" });
  expect(within(region).getByRole("textbox", { name: words.titleLabel("Salary notes") })).toBe(document.activeElement);

  const renamed = screen.getByRole("textbox", { name: words.titleLabel("Salary notes") });
  fireEvent.change(renamed, { target: { value: "  " } });
  expect(renamed.getAttribute("placeholder")).toBe("Salary notes");
  act(() => renamed.blur());
  await act(async () => {});
  expect(noteWrites(api)).toHaveLength(1);
  expect((renamed as HTMLInputElement).value).toBe("Salary notes");
});

test("a dated Note shows its Reminder line under the text, with Done; Done on a repeat moves it to its next date", async () => {
  const api = await openDashboard([sticky(1, { note: weekly.id }), sticky(2, { note: salary.id })]);
  const region = await screen.findByRole("region", { name: "Weekly review" });
  const when = await waitFor(() => region.querySelector("[data-slot=note-when]") as HTMLElement);
  expect(when.textContent).toContain(copy.records.notes.rule.every(1, copy.records.notes.rule.units.weekly));
  fireEvent.click(within(region).getByRole("button", { name: copy.records.notes.markDone.label("Weekly review") }));
  await waitFor(() => expect(noteWrites(api)).toEqual([expect.objectContaining({ method: "PATCH", url: `/api/entities/notes/${weekly.id}`, body: { reminder: expect.any(Object), state: "open" } })]));
  expect((await screen.findByRole("region", { name: "Salary research" })).querySelector("[data-slot=note-when]")).toBeNull();
});

test("Done on a one-time Note says Done, and focus on its button goes to the Widget as the button leaves", async () => {
  const cv = note(7, { title: "Update CV", reminder: { at: "2026-11-20T00:00:00.000Z", timed: false } });
  const api = await openDashboard([sticky(1, { note: cv.id })], [cv]);
  const region = await screen.findByRole("region", { name: "Update CV" });
  const done = await within(region).findByRole("button", { name: copy.records.notes.markDone.label("Update CV") });
  act(() => done.focus());
  fireEvent.click(done);

  await waitFor(() => expect(region.querySelector("[data-slot=note-when]")?.textContent).toBe(copy.records.notes.doneMark));
  expect(noteWrites(api)).toEqual([{ method: "PATCH", url: `/api/entities/notes/${cv.id}`, body: { state: "done" } }]);
  await waitFor(() => expect(document.activeElement).toBe(region.closest("[data-slot=dashboard-widget]")));
});

test("a done Note shows Done under its text and no Done button", async () => {
  const booked = note(6, { title: "Book a mock interview", reminder: { at: "2026-11-20T00:00:00.000Z", timed: false }, state: "done" });
  await openDashboard([sticky(1, { note: booked.id })], [booked]);
  const region = await screen.findByRole("region", { name: "Book a mock interview" });
  await waitFor(() => expect(region.querySelector("[data-slot=note-when]")?.textContent).toBe(copy.records.notes.doneMark));
  expect(within(region).queryByRole("button", { name: copy.records.notes.markDone.label("Book a mock interview") })).toBeNull();
});

test("Open leads to the Note's page", async () => {
  await openDashboard([sticky(1, { note: salary.id })]);

  const open = await screen.findByRole("link", { name: words.open("Salary research") });
  expect(open.getAttribute("href")).toBe(`/notes/${salary.id}`);
});

test("a deleted Note shows that it doesn't exist and none shows No Note Chosen, both with Choose Note and no Open", async () => {
  await openDashboard([sticky(1, { note: testId(99) }), sticky(2, {})]);

  const regions = await screen.findAllByRole("region", { name: new RegExp(`^${words.title}`) });
  expect(regions).toHaveLength(2);
  const [deleted, none] = regions as [HTMLElement, HTMLElement];
  expect(await within(deleted).findByText(words.gone.description)).toBeDefined();
  expect(await within(none).findByText(words.noNote.title)).toBeDefined();
  for (const region of regions) {
    expect(within(region).getByRole("button", { name: words.choose })).toBeDefined();
    expect(region.querySelector("a")).toBeNull();
  }
});

test("an archived Note shows the same as a deleted one", async () => {
  await openDashboard([sticky(1, { note: salary.id })], [{ ...salary, archivedAt: "2026-11-21T09:00:00.000Z" }, weekly]);

  const region = await screen.findByRole("region", { name: new RegExp(`^${words.title}`) });
  expect(await within(region).findByText(words.gone.description)).toBeDefined();
  expect(within(region).getByRole("button", { name: words.choose })).toBeDefined();
  expect(region.querySelector("a")).toBeNull();
});

test("two Widgets on one Note are told apart by a number", async () => {
  await openDashboard([sticky(1, { note: salary.id }), sticky(2, { note: salary.id })]);

  expect(await screen.findByRole("region", { name: copy.dashboard.nth("Salary research", 2) })).toBeDefined();
  expect(screen.getByRole("region", { name: "Salary research" })).toBeDefined();
});

const noteRow = (menu: HTMLElement, title: string) => within(menu).getByRole("option", { name: new RegExp(`^${noteType.labels.title.one}${title}`) });

const colorRow = (menu: HTMLElement, name: string) => within(menu).getByRole("option", { name: new RegExp(`^${copy.records.notes.color}.*${name}`) });

test("the Widget takes its tint from its Note's color, and the gear holds the Note row with its title and the Color row with its color", async () => {
  const colored = note(4, { title: "Interview prep", color: red.id });
  await openDashboard([sticky(1, { note: colored.id, color: blue.id }), sticky(2, { note: salary.id, color: blue.id })], [salary, weekly, empty, colored]);

  await waitFor(() => expect(screen.getByRole("region", { name: "Interview prep" }).style.getPropertyValue("--option-color")).toBe(red.color));
  expect(screen.getByRole("region", { name: "Interview prep" }).hasAttribute("data-tint")).toBe(true);
  expect(screen.getByRole("region", { name: "Salary research" }).hasAttribute("data-tint")).toBe(false);

  const menu = await openGear("Interview prep");
  expect(noteRow(menu, "Interview prep")).toBeDefined();
  expect(colorRow(menu, red.name)).toBeDefined();
});

test("Color in the gear opens the swatches and a pick is one write of the Note's own color; the Widget stores none", async () => {
  const api = await openDashboard([sticky(1, { note: salary.id })]);
  const menu = await openGear("Salary research");
  fireEvent.click(colorRow(menu, copy.optionLists.colors.none));
  fireEvent.click(await within(menu).findByRole("radio", { name: red.name }));

  await waitFor(() => expect(noteWrites(api)).toEqual([{ method: "PATCH", url: `/api/entities/notes/${salary.id}`, body: { color: red.id } }]));
  await waitFor(() => expect(screen.getByRole("region", { name: "Salary research" }).style.getPropertyValue("--option-color")).toBe(red.color));
  expect(api.writes.filter((write) => write.url.startsWith("/api/dashboard"))).toEqual([]);
});

test("Back from the Color view puts the focus back on the list, with the Color row that opened it highlighted", async () => {
  await openDashboard([sticky(1, { note: salary.id })]);
  const menu = await openGear("Salary research");
  fireEvent.click(colorRow(menu, copy.optionLists.colors.none));
  await within(menu).findByRole("radiogroup");

  fireEvent.click(within(menu).getByRole("button", { name: copy.common.back }));

  await waitFor(() => expect(document.activeElement).toBe(within(menu).getByRole("listbox")));
  expect(colorRow(menu, copy.optionLists.colors.none).getAttribute("aria-selected")).toBe("true");
});

test("with no Note chosen the gear offers no Color", async () => {
  await openDashboard([sticky(1, { note: null })]);
  const menu = await openGear(words.title);
  expect(noteRow(menu, copy.common.none)).toBeDefined();
  expect(within(menu).queryByRole("option", { name: new RegExp(copy.records.notes.color) })).toBeNull();
});

test("Choose a Note shows a Note's color as a dot before its title", async () => {
  const colored = note(4, { title: "Interview prep", color: red.id });
  await openDashboard([sticky(1, { note: salary.id })], [salary, weekly, empty, colored]);

  const dialog = await chooseFromGear("Salary research");
  const row = (await within(dialog).findAllByRole("option")).find((option) => option.textContent?.includes("Interview prep")) as HTMLElement;
  await waitFor(() => expect((row.querySelector("[data-slot=color-dot]") as HTMLElement | null)?.style.getPropertyValue("--option-color")).toBe(red.color));
  const plain = within(dialog)
    .getAllByRole("option")
    .find((option) => option.textContent?.includes("Weekly review")) as HTMLElement;
  expect(plain.querySelector("[data-slot=color-dot]")).toBeNull();
});

const rowsIn = (dialog: HTMLElement) =>
  within(dialog)
    .getAllByRole("option")
    .map((row) => row.textContent);

async function chooseFromGear(name: string) {
  const menu = await openGear(name);
  fireEvent.click(noteRow(menu, name));
  return screen.findByRole("dialog", { name: words.choose });
}

test("Choose Note lists Notes newest edited first with their text, then Reminders with their Reminder line, and shows the focused one beside the rows", async () => {
  await openDashboard([sticky(1, { note: salary.id })]);
  const dialog = await chooseFromGear("Salary research");

  await waitFor(() => expect(rowsIn(dialog)).toEqual(["Salary researchBerlin pays 85K.\nRemote pays more.", `Empty one${words.noText}`, expect.stringMatching(/^Weekly review/)]));
  expect([...dialog.querySelectorAll("[cmdk-group-heading]")].map((heading) => heading.textContent)).toEqual([copy.records.notes.segments.notes, copy.records.notes.segments.reminders]);
  expect(
    within(dialog)
      .getByRole("option", { name: /Weekly review/ })
      .querySelector("[data-slot=note-when]"),
  ).not.toBeNull();
  const current = within(dialog).getByRole("option", { name: /Salary research/ });
  expect(current.getAttribute("aria-checked")).toBe("true");
  const preview = dialog.querySelector<HTMLElement>("[data-slot=note-picker-preview]");
  expect(preview?.textContent).toContain("Salary research");
  fireEvent.keyDown(within(dialog).getByRole("combobox"), { key: "ArrowDown" });
  fireEvent.keyDown(within(dialog).getByRole("combobox"), { key: "ArrowDown" });
  await waitFor(() => expect(preview?.textContent).toContain("Weekly review"));
  expect(preview?.querySelector("[data-slot=note-when]")?.textContent).toContain(copy.records.notes.rule.every(1, copy.records.notes.rule.units.weekly));
});

test("Choose Note lists pinned Notes first, each part newest edited first, and Reminders after them", async () => {
  const pinnedEmpty = { ...empty, values: { ...empty.values, pinned: true } };
  await openDashboard([sticky(1, { note: salary.id })], [salary, weekly, pinnedEmpty]);
  const dialog = await chooseFromGear("Salary research");
  await waitFor(() => expect(rowsIn(dialog)).toEqual([`Empty one${words.noText}`, "Salary researchBerlin pays 85K.\nRemote pays more.", expect.stringMatching(/^Weekly review/)]));
});

test("a Reminder row shows its Reminder line as its second line, a Note with no text says so; the pane shows the focused Note styled at once, with its Edited line, and reads no record", async () => {
  const callBack = note(4, { title: "Call back", reminder: { at: "2026-11-20T00:00:00.000Z", timed: false } }, "2026-11-10T09:00:00.000Z");
  const equity = note(5, { title: "Equity", body: bolded("Ask about vesting") }, "2026-11-24T09:00:00.000Z");
  const api = await openDashboard([sticky(1, { note: salary.id })], [salary, weekly, empty, callBack, equity]);
  const dialog = await chooseFromGear("Salary research");
  await waitFor(() => expect(rowsIn(dialog)).toHaveLength(5));
  expect(
    within(dialog)
      .getByRole("option", { name: /Call back/ })
      .querySelector("[data-slot=note-when]"),
  ).not.toBeNull();
  expect(
    within(dialog)
      .getByRole("option", { name: /Empty one/ })
      .querySelector("[data-slot=note-when]"),
  ).toBeNull();
  expect(rowsIn(dialog)).toContain(`Empty one${words.noText}`);

  const reads = () => api.fetch.mock.calls.filter(([url]) => typeof url === "string" && url.startsWith("/api/entities/notes/")).length;
  const before = reads();
  const preview = dialog.querySelector<HTMLElement>("[data-slot=note-picker-preview]") as HTMLElement;
  const box = within(dialog).getByRole("combobox");
  fireEvent.keyDown(box, { key: "ArrowDown" });
  fireEvent.keyDown(box, { key: "ArrowUp" });
  fireEvent.keyDown(box, { key: "ArrowUp" });
  expect(preview.querySelector("p")?.textContent).toBe("Equity");
  expect(preview.querySelector(".rich-text strong")?.textContent).toBe("Ask about vesting");
  expect(preview.querySelector("[data-slot=note-edited]")).not.toBeNull();
  await act(async () => {});
  expect(reads()).toBe(before);
});

test("on a phone Choose Note is rows alone, with no preview beside them", async () => {
  const desktop = window.innerWidth;
  window.innerWidth = 500;
  try {
    await openDashboard([sticky(1, { note: salary.id })]);
    const dialog = await chooseFromGear("Salary research");
    await waitFor(() => expect(rowsIn(dialog)).toHaveLength(3));
    expect(dialog.querySelector("[data-slot=note-picker-preview]")).toBeNull();
  } finally {
    window.innerWidth = desktop;
  }
});

test("a search reads the cut route with the typed text, and matches the text as well as the title", async () => {
  const api = await openDashboard([sticky(1, { note: salary.id })]);
  const dialog = await chooseFromGear("Salary research");
  await waitFor(() => expect(rowsIn(dialog)).toHaveLength(3));

  fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: "remote" } });

  await waitFor(() => expect(rowsIn(dialog)).toEqual(["Salary researchBerlin pays 85K.\nRemote pays more.", copy.common.components.relationPicker.create(noteType.labels.title.one, "remote")]));
  const reads = api.fetch.mock.calls.map(([url]) => url).filter((url) => url.startsWith("/api/notes/choices"));
  expect(reads).toEqual(["/api/notes/choices?search=", "/api/notes/choices?search=remote"]);
  expect(api.fetch.mock.calls.map(([url]) => url)).not.toContain("/api/entities/notes");
});

test("picking a Note from the gear puts the Widget on it in one edit", async () => {
  const api = await openDashboard([sticky(1, { note: salary.id })]);
  const dialog = await chooseFromGear("Salary research");

  fireEvent.click(await within(dialog).findByRole("option", { name: /Weekly review/ }));

  await waitFor(() => expect(api.dashboard.writes).toEqual([{ method: "PATCH", body: { options: { id: testId(1), options: { note: weekly.id } } } }]));
  expect(await editor("Weekly review")).toBeDefined();
});

test("New Note from the typed text makes the Note, puts the Widget on it and puts the caret in its text", async () => {
  const api = await openDashboard([sticky(1, { note: testId(99) })]);
  const region = await screen.findByRole("region", { name: words.title });
  fireEvent.click(await within(region).findByRole("button", { name: words.choose }));
  const dialog = await screen.findByRole("dialog", { name: words.choose });

  fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: "Call Dana" } });
  fireEvent.click(await within(dialog).findByRole("option", { name: copy.common.components.relationPicker.create(noteType.labels.title.one, "Call Dana") }));

  await waitFor(() => expect(noteWrites(api)).toEqual([{ method: "POST", url: "/api/entities/notes", body: { title: "Call Dana" } }]));
  const made = api.records.notes?.find((record) => record.values.title === "Call Dana");
  await waitFor(() => expect(api.dashboard.writes).toEqual([{ method: "PATCH", body: { options: { id: testId(1), options: { note: made?.id } } } }]));
  const box = await editor("Call Dana");
  await waitFor(() => expect(document.activeElement).toBe(box));
});

test("in Edit mode the title is plain text and the Note can't be typed in", async () => {
  await openDashboard([sticky(1, { note: salary.id })]);
  await editor("Salary research");
  fireEvent.click(screen.getByRole("button", { name: copy.dashboard.edit.editDashboard }));

  const region = await screen.findByRole("region", { name: "Salary research" });
  await waitFor(() => expect(within(region).queryByRole("textbox", { name: words.titleLabel("Salary research") })).toBeNull());
  expect(within(region).getByRole("heading", { name: "Salary research" })).toBeDefined();
  expect(region.querySelector("[contenteditable]")?.closest("[inert]")).not.toBeNull();
});

test("a Sticky Note added from the gallery asks for its Note first, then lands in the draft with focus on its card", async () => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
  const api = await openDashboard([]);
  fireEvent.click(await screen.findByRole("button", { name: copy.dashboard.edit.addWidget }));
  const gallery = await screen.findByRole("dialog", { name: copy.dashboard.edit.addWidget });
  fireEvent.click(within(gallery).getByRole("button", { name: words.title }));

  fireEvent.click(await within(gallery).findByRole("option", { name: /Weekly review/ }));

  const region = await screen.findByRole("region", { name: "Weekly review" });
  const card = region.closest("[data-slot=dashboard-widget]");
  await waitFor(() => expect(document.activeElement).toBe(card));
  expect(api.dashboard.writes).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: copy.dashboard.edit.save }));
  await waitFor(() =>
    expect(api.dashboard.writes).toEqual([
      { method: "PUT", body: { ...defaultDashboard, widgets: [{ id: card?.getAttribute("data-widget-id"), kind: stickyNote.slug, width: 1, home: "main", stack: 0, options: { note: weekly.id } }] } },
    ]),
  );
  expect(await screen.findByRole("button", { name: copy.dashboard.edit.editDashboard })).toBeDefined();
});
