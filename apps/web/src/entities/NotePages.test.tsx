import { copy, optionLists, type RichTextDoc } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import { api, openAddress, panelBeside, resetPage, resetPanelBeside, serve } from "./entity-pages-fixtures";
import { testRecord } from "./fake-api";

const words = copy.records.notes;

async function pickDay() {
  fireEvent.click(screen.getByRole("combobox", { name: words.reminder }));
  const day = await screen.findByLabelText(words.date);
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
  resetPanelBeside();
  resetPage();
});

test("with Details beside the page, a New Note with no custom fields has no Details either side of dating it, so dating it moves nothing; Color ends the header's first row", async () => {
  panelBeside();
  await openAddress("/notes/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });

  expect(screen.queryByRole("region", { name: copy.records.page.detailsTitle })).toBeNull();
  const color = screen.getByRole("combobox", { name: words.color });
  expect(color.closest("[data-slot=record-facts]")).toBeNull();
  expect(color.closest("[data-slot=record-tint]")?.nextElementSibling).toBeNull();

  await pickDay();
  fireEvent.keyDown(screen.getByRole("dialog", { name: words.reminder }), { key: "Escape" });

  expect(screen.queryByRole("region", { name: copy.records.page.detailsTitle })).toBeNull();
  expect(screen.queryByRole("radiogroup", { name: words.state })).toBeNull();
});

test("on a phone a Note with no custom fields shows Details with its Fields link and No fields, as beside the page", async () => {
  const idea = testRecord(1, { title: "Ideas", body: null, reminder: null, state: "open", pinned: false });
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  serve({ records: { contacts: [], organizations: [], applications: [], interactions: [], notes: [idea] }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
  await openAddress(`/notes/${idea.id}`);
  await screen.findByRole("heading", { level: 1, name: "Ideas" });

  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
  expect(within(details).getByRole("link", { name: copy.terms.field.title.many })).toBeDefined();
  expect(within(details).getByText(copy.common.components.record.noFields)).toBeDefined();
});

test("on a phone a New Note with no custom fields shows no Details", async () => {
  await openAddress("/notes/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });
  expect(screen.queryByRole("region", { name: copy.records.page.detailsTitle })).toBeNull();
});

test("Save on New Note sends the title, the day and time, and the text with its @ mention in one write", async () => {
  await openAddress("/notes/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });

  fireEvent.change(screen.getByRole("textbox", { name: words.title }), { target: { value: "Call Acme" } });
  await pickDay();
  const time = screen.getByLabelText(copy.fields.dayTime.timeLabel(words.reminder));
  fireEvent.change(time, { target: { value: "09:30" } });
  fireEvent.keyDown(time, { key: "Enter" });
  fireEvent.keyDown(screen.getByRole("dialog", { name: words.reminder }), { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("combobox", { name: words.reminder })));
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
  fireEvent.pointerDown(more, { button: 0, ctrlKey: false });
  fireEvent.click(await screen.findByRole("menuitem", { name: words.pin.pin }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${idea.id}`, body: { pinned: true } }));
  expect(await screen.findByText(words.pin.done("Ideas"))).toBeDefined();
  fireEvent.pointerDown(screen.getByRole("button", { name: copy.common.moreActions }), { button: 0, ctrlKey: false });
  fireEvent.click(await screen.findByRole("menuitem", { name: words.pin.unpin }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${idea.id}`, body: { pinned: false } }));
  expect(screen.queryByRole("checkbox", { name: words.pinned })).toBeNull();
  expect(screen.queryByText(words.state)).toBeNull();
});
