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

test("with Details beside the page, New Note keeps Details in place before it has a date, so dating it moves nothing; Repeat and State show once dated", async () => {
  panelBeside();
  await openAddress("/notes/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });

  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
  expect(within(details).queryByRole("radiogroup", { name: words.repeat })).toBeNull();
  expect(within(details).queryByRole("radiogroup", { name: words.state })).toBeNull();

  pickDay();

  expect(screen.getByRole("region", { name: copy.records.page.detailsTitle })).toBe(details);
  expect(within(details).getByRole("radiogroup", { name: words.repeat })).toBeDefined();
  expect(within(details).getByRole("radiogroup", { name: words.state })).toBeDefined();
});

test("State hides while a Reminder repeats", async () => {
  panelBeside();
  await openAddress("/notes/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });
  pickDay();

  fireEvent.click(screen.getByRole("radio", { name: copy.optionLists.fixed.repeats.weekly }));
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
