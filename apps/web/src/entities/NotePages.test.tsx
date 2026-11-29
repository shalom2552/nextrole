import { copy, optionLists, type RichTextDoc } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import { api, openAddress, panelBeside, resetPage, resetPanelBeside, serve } from "./entity-pages-fixtures";
import { testRecord } from "./fake-api";

const words = copy.records.notes;

function pickDay() {
  fireEvent.click(screen.getByRole("button", { name: copy.records.page.addFact(words.reminder) }));
  const day = screen.getByLabelText(words.reminder);
  fireEvent.focus(day);
  fireEvent.change(day, { target: { value: "2026-12-03" } });
  fireEvent.blur(day);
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

test("with Details beside the page, New Note keeps Details in place before it has a date, so dating it moves nothing; Repeat shows once dated, State never", async () => {
  panelBeside();
  await openAddress("/notes/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });

  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
  expect(within(details).queryByRole("radiogroup", { name: words.repeat })).toBeNull();

  pickDay();

  expect(screen.getByRole("region", { name: copy.records.page.detailsTitle })).toBe(details);
  expect(within(details).getByRole("radiogroup", { name: words.repeat })).toBeDefined();
  expect(screen.queryByRole("radiogroup", { name: words.state })).toBeNull();
});

test("Save on New Note sends the title, the day and time, and the text with its @ mention in one write", async () => {
  await openAddress("/notes/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });

  fireEvent.change(screen.getByRole("textbox", { name: words.title }), { target: { value: "Call Acme" } });
  pickDay();
  const time = screen.getByLabelText(copy.fields.dayTime.timeLabel(words.reminder));
  act(() => time.focus());
  fireEvent.change(time, { target: { value: "09:30" } });
  fireEvent.blur(time);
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
  expect(sent).toMatchObject({ title: "Call Acme", reminder: { at: new Date(2026, 11, 3, 9, 30).toISOString(), timed: true } });
  expect(sent.body.content?.[0]?.content?.[1]).toMatchObject({ type: "mention", attrs: { id: testId(40), type: "organizations", label: "Acme" } });
});

test("a Note's page has Pin and Unpin in its actions menu, each one write with an Undo toast, and no Pin field", async () => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  const idea = testRecord(1, { title: "Ideas", body: null, reminder: null, repeat: "never", state: "open", pinned: false });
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
  expect(screen.queryByText(words.repeatDay)).toBeNull();
});
