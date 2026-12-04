import { applicationType, contactType, copy, organizationType, emptyEntityValues, optionLists, type RichTextDoc } from "@nextrole/shared";
import type { Editor } from "@tiptap/core";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../../api/query-client";
import { fakeEntitiesApi, testRecord } from "../../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../../option-lists/fake-api";
import { RichTextEditor } from "./RichTextEditor";

afterEach(() => {
  vi.unstubAllGlobals();
});

function notes(...lines: string[]): RichTextDoc {
  return { type: "doc", content: lines.map((line) => ({ type: "paragraph", content: [{ type: "text", text: line }] })) };
}

function Harness({ initial, onChange }: { initial: RichTextDoc | null; onChange: (doc: RichTextDoc | null) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <RichTextEditor
      label="Notes"
      value={value}
      onChange={(doc) => {
        setValue(doc);
        onChange(doc);
      }}
    />
  );
}

function renderEditor(initial: RichTextDoc | null) {
  const onChange = vi.fn();
  const view = render(<Harness initial={initial} onChange={onChange} />);
  return { onChange, view, textbox: screen.getByRole("textbox", { name: "Notes" }) };
}

function selectAll(textbox: HTMLElement) {
  act(() => textbox.focus());
  fireEvent.keyDown(textbox, { key: "a", ctrlKey: true });
}

test("shows the notes it is given", () => {
  const { textbox } = renderEditor(notes("Met Dana", "Follow up Friday"));

  expect(textbox.textContent).toBe("Met DanaFollow up Friday");
});

test("the toolbar bolds the selection and shows it as pressed", async () => {
  const { textbox, onChange } = renderEditor(notes("Met Dana"));

  selectAll(textbox);
  fireEvent.click(screen.getByRole("button", { name: copy.common.components.richText.bold }));

  expect(onChange).toHaveBeenLastCalledWith({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Met Dana", marks: [{ type: "bold" }] }] }],
  });
  await waitFor(() => expect(screen.getByRole("button", { name: copy.common.components.richText.bold }).getAttribute("aria-pressed")).toBe("true"));
});

test.each([
  [copy.common.components.richText.bulletList, "bulletList"],
  [copy.common.components.richText.numberedList, "orderedList"],
  [copy.common.components.richText.quote, "blockquote"],
])("the toolbar's %s button wraps the paragraph", (name, type) => {
  const { textbox, onChange } = renderEditor(notes("Salary"));

  selectAll(textbox);
  fireEvent.click(screen.getByRole("button", { name }));

  expect(onChange.mock.lastCall?.[0].content[0].type).toBe(type);
});

test("clearing every line reports no notes", () => {
  const { textbox, onChange } = renderEditor(notes("Met Dana"));

  selectAll(textbox);
  fireEvent.keyDown(textbox, { key: "Backspace" });

  expect(onChange).toHaveBeenLastCalledWith(null);
});

test("a new value from outside replaces the content without reporting a change", () => {
  const onChange = vi.fn();
  const { rerender } = render(<RichTextEditor label="Notes" value={notes("Met Dana")} onChange={onChange} />);

  rerender(<RichTextEditor label="Notes" value={notes("Offer in hand")} onChange={onChange} />);

  expect(screen.getByRole("textbox", { name: "Notes" }).textContent).toBe("Offer in hand");
  expect(onChange).not.toHaveBeenCalled();
});

const mentionDoc = (id: string): RichTextDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "mention", attrs: { id, type: "organizations", label: "Old name" } }] }],
});

function renderMention(records: ReturnType<typeof testRecord>[], id: string) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  const api = fakeEntitiesApi({ records: { organizations: records, contacts: [] }, fallback: lists.fetch });
  vi.stubGlobal("fetch", api.fetch);
  const client = createQueryClient();
  const root = createRootRoute({ component: () => <RichTextEditor label="Notes" value={mentionDoc(id)} onChange={() => {}} /> });
  const record = createRoute({ getParentRoute: () => root, path: "/organizations/$id" });
  const router = createRouter({ routeTree: root.addChildren([record]), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { api, client, router };
}

const readsOf = (api: ReturnType<typeof fakeEntitiesApi>) => api.fetch.mock.calls.map(([url]) => url);

test("a mention shows the record's live name and opens the record", async () => {
  const acme = testRecord(1, { name: "Acme" });
  const { api, client, router } = renderMention([acme], acme.id);

  await screen.findByRole("link", { name: "@Acme" });
  api.records.organizations = [testRecord(1, { name: "Acme Corp" })];
  await act(() => client.invalidateQueries());
  expect(await screen.findByRole("link", { name: "@Acme Corp" })).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: "@Acme Corp" }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/organizations/${acme.id}`));
  expect(readsOf(api)).toContain(`/api/entities/organizations/${acme.id}`);
  expect(readsOf(api)).not.toContain("/api/entities/organizations");
});

test("a mention reads only its own record, not its type's whole list, and shows the stored name until it answers", async () => {
  const acme = testRecord(1, { name: "Acme" });
  const { api } = renderMention([acme], acme.id);

  expect((await screen.findByRole("link", { name: "@Old name" })).getAttribute("href")).toBe(`/organizations/${acme.id}`);
  await screen.findByRole("link", { name: "@Acme" });
  expect(readsOf(api).filter((url) => url.startsWith("/api/entities/"))).toEqual([`/api/entities/organizations/${acme.id}`]);
});

test("a mention in notes being edited is no Tab stop, so Tab leaves the editor", async () => {
  const acme = testRecord(1, { name: "Acme" });
  renderMention([acme], acme.id);

  expect((await screen.findByRole("link", { name: "@Acme" })).tabIndex).toBe(-1);
});

test("a mention of a deleted record is greyed and not a link", async () => {
  const { api } = renderMention([testRecord(2, { name: "Other" })], testId(1));

  await waitFor(() => expect(screen.getByText("@Old name").className).toContain("text-muted-foreground"));
  expect(screen.queryByRole("link")).toBeNull();
  expect(readsOf(api)).not.toContain("/api/entities/organizations");
});

test("a mention whose record comes back becomes a link again", async () => {
  const acme = testRecord(1, { name: "Acme" });
  const { api, client } = renderMention([acme], acme.id);

  await screen.findByRole("link", { name: "@Acme" });
  api.records.organizations = [];
  await act(() => client.invalidateQueries());
  await waitFor(() => expect(screen.queryByRole("link")).toBeNull());
  api.records.organizations = [acme];
  await act(() => client.invalidateQueries());
  expect(await screen.findByRole("link", { name: "@Acme" })).toBeTruthy();
});

function renderMentionable(recordId?: string) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  const records = { organizations: [testRecord(1, { name: "Acme" }), testRecord(2, { name: "Globex" })], contacts: [testRecord(3, { name: "Ada" })] };
  const api = fakeEntitiesApi({ records, fallback: lists.fetch });
  return { ...renderNotes(api.fetch, recordId), api };
}

function renderNotes(fetch: (url: string, init?: RequestInit) => Promise<Response>, recordId?: string) {
  vi.stubGlobal("fetch", fetch);
  const onChange = vi.fn();
  const root = createRootRoute({ component: () => <RichTextEditor label="Notes" recordId={recordId} value={null} onChange={onChange} /> });
  const router = createRouter({ routeTree: root, history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { onChange };
}

async function typeInNotes(text: string) {
  const textbox = await screen.findByRole("textbox", { name: "Notes" });
  const editor = (textbox as HTMLElement & { editor: Editor }).editor;
  act(() => {
    editor.commands.focus();
    editor.commands.insertContent(text);
  });
  return textbox;
}

test("typing @ and a name lists matching records and Enter inserts a mention", async () => {
  const { onChange } = renderMentionable();

  const textbox = await typeInNotes("Met @a");
  await screen.findByRole("option", { name: /Ada/ });
  expect(screen.getAllByRole("option").map((row) => row.textContent)).toEqual([`Acme${organizationType.labels.title.one}`, `Ada${contactType.labels.title.one}`]);
  await typeInNotes("c");
  await waitFor(() => expect(screen.getAllByRole("option").map((row) => row.textContent)).toEqual([`Acme${organizationType.labels.title.one}`]));
  fireEvent.keyDown(textbox, { key: "Enter" });

  const mention = onChange.mock.lastCall?.[0].content[0].content[1];
  expect(mention).toMatchObject({ type: "mention", attrs: { id: testId(1), type: "organizations", label: "Acme" } });
  expect(onChange.mock.lastCall?.[0].content[0].content[2]).toEqual({ type: "text", text: " " });
  expect(screen.queryByRole("option")).toBeNull();
});

test("once the name typed changes, Enter picks none of the records found for the old name", async () => {
  const { onChange } = renderMentionable();

  const textbox = await typeInNotes("Met @a");
  await screen.findByRole("option", { name: /Ada/ });
  await typeInNotes("d");
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  fireEvent.keyDown(textbox, { key: "Enter" });

  expect(JSON.stringify(onChange.mock.lastCall?.[0])).not.toContain("mention");
  await waitFor(() => expect(screen.getAllByRole("option").map((row) => row.textContent)).toEqual([`Ada${contactType.labels.title.one}`]));
  fireEvent.keyDown(textbox, { key: "Enter" });
  expect(onChange.mock.lastCall?.[0].content[0].content[1].attrs).toMatchObject({ id: testId(3), label: "Ada" });
});

test("a mention of an Application waits for the Roles list, so it stores the name with its Role", async () => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const engineer = { id: testId(60), name: "Engineer", position: 0, color: testPalette[0]?.id as string, extras: {} };
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), roles: [engineer] });
  const application = testRecord(4, { ...emptyEntityValues(applicationType), organization: testId(1), role: engineer.id });
  const api = fakeEntitiesApi({ records: { organizations: [testRecord(1, { name: "Acme" })], applications: [application] }, fallback: lists.fetch });
  const { onChange } = renderNotes(async (url, init) => {
    if (url === "/api/option-lists/roles") await held;
    return api.fetch(url, init);
  });

  const textbox = await typeInNotes("@acme");
  await waitFor(() => expect(api.fetch.mock.calls.some(([url]) => url.startsWith("/api/search?"))).toBe(true));
  expect(screen.queryByRole("option")).toBeNull();
  act(() => release());
  await screen.findByRole("option", { name: /Engineer/ });
  while (screen.getByRole("option", { name: /Engineer/ }).getAttribute("aria-selected") !== "true") {
    fireEvent.keyDown(textbox, { key: "ArrowDown" });
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  fireEvent.keyDown(textbox, { key: "Enter" });

  expect(onChange.mock.lastCall?.[0].content[0].content[0].attrs).toMatchObject({ id: application.id, label: "Acme · Engineer" });
});

test("a search that fails says so in the list instead of showing nothing", async () => {
  renderMentionable();
  vi.stubGlobal("fetch", async () => Response.json({ message: "The server is busy." }, { status: 500 }));

  await typeInNotes("@a");

  expect((await screen.findByRole("alert")).textContent).toBe(`${copy.common.components.relationPicker.searchError}The server is busy.`);
});

test("@ alone lists records by title", async () => {
  renderMentionable();

  await typeInNotes("@");
  await screen.findByRole("option", { name: /Acme/ });
  expect(screen.getAllByRole("option").map((row) => row.textContent)).toEqual([`Acme${organizationType.labels.title.one}`, `Ada${contactType.labels.title.one}`, `Globex${organizationType.labels.title.one}`]);
});

test.each(["Tab", "Enter"])("Down moves the highlight and %s picks the second row", async (key) => {
  const { onChange } = renderMentionable();

  const textbox = await typeInNotes("@a");
  await screen.findByRole("option", { name: /Ada/ });
  fireEvent.keyDown(textbox, { key: "ArrowDown" });
  await waitFor(() => expect(screen.getAllByRole("option")[1]?.getAttribute("aria-selected")).toBe("true"));
  fireEvent.keyDown(textbox, { key });

  expect(onChange.mock.lastCall?.[0].content[0].content[0].attrs).toMatchObject({ id: testId(3), label: "Ada" });
});

test("Escape closes the list and leaves the text", async () => {
  const { onChange } = renderMentionable();

  const textbox = await typeInNotes("@ac");
  await screen.findByRole("option", { name: /Acme/ });
  fireEvent.keyDown(textbox, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("option")).toBeNull());
  expect(textbox.textContent).toBe("@ac");
  expect(onChange.mock.lastCall?.[0].content[0].content).toEqual([{ type: "text", text: "@ac" }]);
});

test("the record the notes belong to is not listed", async () => {
  renderMentionable(testId(1));

  await typeInNotes("@a");
  await screen.findByRole("option", { name: /Ada/ });
  expect(screen.queryByRole("option", { name: /Acme/ })).toBeNull();
});

test("deleting back from a query with no matches lists matches again", async () => {
  const { api } = renderMentionable();

  const textbox = await typeInNotes("@acz");
  const editor = (textbox as HTMLElement & { editor: Editor }).editor;
  const answer = await vi.waitFor(() => {
    const at = api.fetch.mock.calls.findIndex(([url]) => url.startsWith("/api/search?q=acz&"));
    if (at < 0) throw new Error("no search for the query yet");
    return api.fetch.mock.results[at]?.value;
  });
  await act(() => answer);
  expect(screen.queryByRole("option")).toBeNull();
  act(() => {
    const end = editor.state.selection.from;
    editor.commands.deleteRange({ from: end - 1, to: end });
  });

  expect(await screen.findByRole("option", { name: /Acme/ })).toBeTruthy();
});

test("the text area is marked invalid, and points at its error, as soon as the field says so", () => {
  const { rerender } = render(<RichTextEditor label="Notes" value={notes("Met Dana")} onChange={() => {}} />);
  const textbox = screen.getByRole("textbox", { name: "Notes" });
  expect(textbox.getAttribute("aria-invalid")).toBeNull();

  rerender(<RichTextEditor label="Notes" value={notes("Met Dana")} onChange={() => {}} invalid describedBy="notes-error" />);

  expect(textbox.getAttribute("aria-invalid")).toBe("true");
  expect(textbox.getAttribute("aria-describedby")).toBe("notes-error");
});

test("each paragraph and list item takes its direction from its own text, and the saved doc holds no direction", () => {
  const item = (said: string) => ({ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: said }] }] });
  const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "שורה" }] }, { type: "bulletList", content: [item("- פריט"), item("item")] }] };
  const { textbox, onChange } = renderEditor(doc);

  expect([...textbox.querySelectorAll("p")].map((line) => line.getAttribute("dir"))).toEqual(["auto", null, null]);
  expect([...textbox.querySelectorAll("li")].map((listItem) => listItem.getAttribute("dir"))).toEqual(["auto", "auto"]);
  expect(JSON.stringify(onChange.mock.calls)).not.toContain("dir");
});
