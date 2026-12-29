import { changeToast, copy, optionLists, type RichTextDoc } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import { api, openAddress, resetPage, serve } from "./entity-pages-fixtures";
import { testRecord } from "./fake-api";

const words = copy.records.notes;

async function pickDay() {
  fireEvent.click(screen.getByRole("switch", { name: words.reminder }));
  const day = await screen.findByLabelText(words.date);
  act(() => day.focus());
  fireEvent.change(day, { target: { value: "2026-12-03" } });
  fireEvent.keyDown(day, { key: "Enter" });
}

beforeEach(() => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  serve({
    records: { contacts: [], organizations: [testRecord(40, { name: "Acme" })], applications: [], interactions: [], notes: [] },
    fallback: fakeViewsApi([], lists.fetch).fetch,
    lists: lists.lists,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  resetPage();
});

function header() {
  const color = screen.getByRole("combobox", { name: words.color });
  expect(color.closest("[data-slot=record-facts]")).not.toBeNull();
  const card = screen.getByRole("region", { name: words.reminder });
  expect(card.closest("[data-slot=record-panel]")).not.toBeNull();
  return { color, card };
}

test("with Details beside the page, a New Note has Color under its title, the Reminder card under the text and Details beside, before and after dating it", async () => {
  await openAddress("/notes/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });

  expect(header().color.textContent).toBe(copy.optionLists.colors.none);
  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
  expect(within(details).getByRole("link", { name: copy.terms.field.title.many })).toBeDefined();
  expect(within(details).getByText(copy.common.components.record.empty(copy.terms.field))).toBeDefined();

  await pickDay();
  header();
  expect(screen.getByRole("region", { name: copy.records.page.detailsTitle })).toBeDefined();
  expect(screen.queryByRole("radiogroup", { name: words.state })).toBeNull();
});

test("on a phone a Note shows Details with its Fields link and No fields, Color under its title and the Reminder card", async () => {
  vi.stubGlobal("innerWidth", 500);
  const idea = testRecord(1, { title: "Ideas", body: null, reminder: null, state: "open", pinned: false });
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  serve({ records: { contacts: [], organizations: [], applications: [], interactions: [], notes: [idea] }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
  await openAddress(`/notes/${idea.id}`);
  await screen.findByRole("heading", { level: 1, name: "Ideas" });

  header();
  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
  expect(within(details).getByRole("link", { name: copy.terms.field.title.many })).toBeDefined();
  expect(within(details).getByText(copy.common.components.record.empty(copy.terms.field))).toBeDefined();
});

test("on a phone a New Note shows Color under its title, the Reminder card, and Details with No fields and the Fields link, as its record page", async () => {
  vi.stubGlobal("innerWidth", 500);
  await openAddress("/notes/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });
  header();
  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
  expect(within(details).getByRole("link", { name: copy.terms.field.title.many })).toBeDefined();
  expect(within(details).getByText(copy.common.components.record.empty(copy.terms.field))).toBeDefined();
});

test("Save on New Note sends the title, the day and time, and the text with its @ mention in one write", async () => {
  await openAddress("/notes/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });

  fireEvent.change(screen.getByRole("textbox", { name: words.title }), { target: { value: "Call Acme" } });
  await pickDay();
  const time = screen.getByLabelText(copy.fields.dayTime.timeLabel(words.reminder));
  fireEvent.change(time, { target: { value: "09:30" } });
  fireEvent.keyDown(time, { key: "Enter" });
  const box = screen.getByRole("textbox", { name: words.body }) as HTMLElement & { editor: Editor };
  act(() => {
    box.editor.commands.focus();
    box.editor.commands.insertContent("Ask @ac");
  });
  await screen.findByRole("option", { name: /Acme/ });
  fireEvent.keyDown(box, { key: "Enter" });
  act(() => box.blur());
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  const posts = () => api.writes.filter((write) => write.method === "POST" && write.url === "/api/entities/notes");
  await waitFor(() => expect(posts()).toHaveLength(1));
  const sent = posts()[0]?.body as { title: string; reminder: unknown; body: RichTextDoc };
  expect(sent).toMatchObject({ title: "Call Acme", reminder: { at: new Date(2026, 11, 3, 9, 30).toISOString(), timed: true, repeat: "never", days: [], anchor: null } });
  expect(sent.body.content?.[0]?.content?.[1]).toMatchObject({ type: "mention", attrs: { id: testId(40), type: "organizations", label: "Acme" } });
});

test("a Note's page has Pin and Unpin in its actions menu, each one write with an Undo toast, and no Pin field", async () => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  const idea = testRecord(1, { title: "Ideas", body: null, reminder: null, state: "open", pinned: false });
  serve({ records: { contacts: [], organizations: [], applications: [], interactions: [], notes: [idea] }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
  await openAddress(`/notes/${idea.id}`);
  const more = await screen.findByRole("button", { name: copy.common.moreActions });
  fireEvent.click(more);
  fireEvent.click(await screen.findByRole("menuitem", { name: words.pin.pin }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${idea.id}`, body: { pinned: true } }));
  expect(await screen.findByText(changeToast({ kind: "pinned", thing: copy.terms.note }) as string)).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: copy.common.moreActions }));
  fireEvent.click(await screen.findByRole("menuitem", { name: words.pin.unpin }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${idea.id}`, body: { pinned: false } }));
  expect(screen.queryByRole("checkbox", { name: words.pinned })).toBeNull();
  expect(screen.queryByText(words.state)).toBeNull();
});

test("Archive on a Note's page shows the banner, and the Notes page then leaves the Note out", async () => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  const idea = testRecord(1, { title: "Ideas", body: null, reminder: null, state: "open", pinned: false });
  const plans = testRecord(2, { title: "Plans", body: null, reminder: null, state: "open", pinned: false });
  serve({ records: { contacts: [], organizations: [], applications: [], interactions: [], notes: [idea, plans] }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
  await openAddress("/notes");
  await screen.findByText("Ideas");
  act(() => {
    window.history.pushState(null, "", `/notes/${idea.id}`);
    fireEvent.popState(window);
  });
  fireEvent.click(await screen.findByRole("button", { name: copy.common.moreActions }));
  fireEvent.click(await screen.findByRole("menuitem", { name: copy.records.archiving.archive(copy.terms.note) }));
  expect(await screen.findByRole("button", { name: copy.common.restore })).toBeDefined();

  act(() => {
    window.history.back();
  });
  await screen.findByRole("heading", { level: 1, name: copy.terms.note.title.many });
  const main = screen.getByRole("main");
  await within(main).findByText("Plans");
  expect(within(main).queryByText("Ideas")).toBeNull();
});

test("Export .md in a Note's menu downloads the body as markdown with mentions as @Name", async () => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  const body: RichTextDoc = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Prep" }] },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Talk to " },
          { type: "mention", attrs: { id: testId(40), type: "organizations", label: "Acme" } },
        ],
      },
      {
        type: "taskList",
        content: [{ type: "taskItem", attrs: { checked: true }, content: [{ type: "paragraph", content: [{ type: "text", text: "Sent CV" }] }] }],
      },
    ],
  };
  const idea = testRecord(1, { title: "Interview: Prep", body, reminder: null, state: "open", pinned: false });
  serve({ records: { contacts: [], organizations: [], applications: [], interactions: [], notes: [idea] }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });

  let downloadedBlob: Blob | null = null;
  let downloadedName = "";
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    downloadedBlob = blob as Blob;
    return "blob:note";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const originalClick = HTMLAnchorElement.prototype.click;
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloadedName = this.download;
    return originalClick.call(this);
  });

  await openAddress(`/notes/${idea.id}`);
  fireEvent.click(await screen.findByRole("button", { name: copy.common.moreActions }));
  fireEvent.click(await screen.findByRole("menuitem", { name: words.exportMarkdown }));

  await waitFor(() => expect(downloadedName).toBe("Interview Prep.md"));
  expect(downloadedBlob).not.toBeNull();
  const text = await (downloadedBlob as unknown as Blob).text();
  expect(text).toContain("# Prep");
  expect(text).toContain("Talk to @Acme");
  expect(text).toContain("- [x] Sent CV");
});
