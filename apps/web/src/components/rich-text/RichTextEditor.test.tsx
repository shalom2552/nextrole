import { applicationType, blockType, blockValues, contactType, copy, organizationType, emptyEntityValues, optionLists, type RichTextDoc } from "@nextrole/shared";
import type { Editor } from "@tiptap/core";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../../api/query-client";
import { fakeEntitiesApi, testRecord } from "../../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../../option-lists/fake-api";
import { RichTextEditor } from "./RichTextEditor";
import { RichTextView } from "./RichTextView";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function notes(...lines: string[]): RichTextDoc {
  return { type: "doc", content: lines.map((line) => ({ type: "paragraph", content: [{ type: "text", text: line }] })) };
}

function Harness({ initial, onChange, onCommit }: { initial: RichTextDoc | null; onChange: (doc: RichTextDoc | null) => void; onCommit: (doc: RichTextDoc | null) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <RichTextEditor
      label="Notes"
      value={value}
      onChange={(doc) => {
        setValue(doc);
        onChange(doc);
      }}
      onCommit={onCommit}
    />
  );
}

function renderEditor(initial: RichTextDoc | null) {
  const onChange = vi.fn();
  const onCommit = vi.fn();
  const view = render(<Harness initial={initial} onChange={onChange} onCommit={onCommit} />);
  return { onChange, onCommit, view, textbox: screen.getByRole("textbox", { name: "Notes" }) };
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
  [copy.common.components.richText.checklist, "taskList"],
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
  const { rerender } = render(<RichTextEditor label="Notes" value={notes("Met Dana")} onChange={onChange} onCommit={() => {}} />);

  rerender(<RichTextEditor label="Notes" value={notes("Offer in hand")} onChange={onChange} onCommit={() => {}} />);

  expect(screen.getByRole("textbox", { name: "Notes" }).textContent).toBe("Offer in hand");
  expect(onChange).not.toHaveBeenCalled();
});

const mentionDoc = (id: string, gone = false): RichTextDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "mention", attrs: { id, type: "organizations", label: "Acme", gone } }] }],
});

function renderMention(doc: RichTextDoc) {
  const root = createRootRoute({ component: () => <RichTextEditor label="Notes" value={doc} onChange={() => {}} onCommit={() => {}} /> });
  const record = createRoute({ getParentRoute: () => root, path: "/organizations/$id" });
  const router = createRouter({ routeTree: root.addChildren([record]), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router };
}

test("a mention shows the name the api sent and opens the record", async () => {
  const { router } = renderMention(mentionDoc(testId(1)));

  fireEvent.click(await screen.findByRole("link", { name: "@Acme" }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/organizations/${testId(1)}`));
});

test("a mention in notes being edited is no Tab stop, so Tab leaves the editor", async () => {
  renderMention(mentionDoc(testId(1)));

  expect((await screen.findByRole("link", { name: "@Acme" })).tabIndex).toBe(-1);
});

test("a mention the api marks gone is greyed and not a link", async () => {
  renderMention(mentionDoc(testId(1), true));

  expect((await screen.findByText("@Acme")).hasAttribute("data-gone")).toBe(true);
  expect(screen.queryByRole("link")).toBeNull();
});

function renderMentionable(recordId?: string) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  const block = testRecord(4, { ...emptyEntityValues(blockType), name: "Ada sync", ...blockValues({ start: "2026-12-07T09:00:00.000Z", end: "2026-12-07T10:00:00.000Z" }) });
  const records = { organizations: [testRecord(1, { name: "Acme" }), testRecord(2, { name: "Globex" })], contacts: [testRecord(3, { name: "Ada" })], blocks: [block] };
  const api = fakeEntitiesApi({ records, fallback: lists.fetch });
  return { ...renderNotes(api.fetch, recordId), api };
}

const typedDoc = (text: string): RichTextDoc => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

function LoadableNotes({ recordId, onChange, outside }: { recordId?: string; onChange: (doc: RichTextDoc | null) => void; outside: () => void }) {
  const [value, setValue] = useState<RichTextDoc | null>(null);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only listens for keys that bubble out of the editor.
    <div onKeyDown={outside}>
      <button type="button" onClick={() => setValue(typedDoc("Ask @a"))}>
        Load
      </button>
      <RichTextEditor label="Notes" recordId={recordId} value={value} onChange={onChange} onCommit={() => {}} />
    </div>
  );
}

function renderNotes(fetch: (url: string, init?: RequestInit) => Promise<Response>, recordId?: string) {
  vi.stubGlobal("fetch", fetch);
  const onChange = vi.fn();
  const outside = vi.fn();
  const root = createRootRoute({ component: () => <LoadableNotes recordId={recordId} onChange={onChange} outside={outside} /> });
  const router = createRouter({ routeTree: root, history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { onChange, outside };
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

test("arrow keys keep the highlighted mention row in view", async () => {
  renderMentionable();
  const seen: string[] = [];
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) {
    seen.push(this.textContent ?? "");
  });

  const textbox = await typeInNotes("Met @a");
  await screen.findByRole("option", { name: /Ada/ });
  seen.length = 0;
  fireEvent.keyDown(textbox, { key: "ArrowDown" });
  await waitFor(() => expect(seen.at(-1)).toBe(`Ada${contactType.labels.title.one}`));
});

test("Ctrl+J and Ctrl+K move the mention highlight down and up", async () => {
  renderMentionable();
  const textbox = await typeInNotes("Met @a");
  await screen.findByRole("option", { name: /Ada/ });
  const selected = () => screen.getAllByRole("option").findIndex((row) => row.getAttribute("aria-selected") === "true");
  await waitFor(() => expect(selected()).toBe(0));

  fireEvent.keyDown(textbox, { key: "j", ctrlKey: true });
  await waitFor(() => expect(selected()).toBe(1));
  fireEvent.keyDown(textbox, { key: "k", ctrlKey: true });
  await waitFor(() => expect(selected()).toBe(0));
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

test("@ never lists a Block, even one whose name matches", async () => {
  renderMentionable();

  await typeInNotes("@ada");
  await waitFor(() => expect(screen.getAllByRole("option").map((row) => row.textContent)).toEqual([`Ada${contactType.labels.title.one}`]));
});

test("@ alone lists records by title", async () => {
  renderMentionable();

  await typeInNotes("@");
  await screen.findByRole("option", { name: /Acme/ });
  expect(screen.getAllByRole("option").map((row) => row.textContent)).toEqual([
    `Acme${organizationType.labels.title.one}`,
    `Ada${contactType.labels.title.one}`,
    `Globex${organizationType.labels.title.one}`,
  ]);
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

test("Escape closes the list and leaves the text, and nothing outside the editor hears that Escape", async () => {
  const { onChange, outside } = renderMentionable();

  const textbox = await typeInNotes("@ac");
  await screen.findByRole("option", { name: /Acme/ });
  outside.mockClear();
  fireEvent.keyDown(textbox, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("option")).toBeNull());
  expect(textbox.textContent).toBe("@ac");
  expect(onChange.mock.lastCall?.[0].content[0].content).toEqual([{ type: "text", text: "@ac" }]);
  expect(outside).not.toHaveBeenCalled();
});

test("notes given to the editor that end in @ and a name show no list until something is typed", async () => {
  const { api } = renderMentionable();
  await screen.findByRole("textbox", { name: "Notes" });

  fireEvent.click(screen.getByRole("button", { name: "Load" }));
  await waitFor(() => expect(screen.getByRole("textbox", { name: "Notes" }).textContent).toBe("Ask @a"));
  await act(async () => {});
  expect(screen.queryByRole("option")).toBeNull();
  expect(api.fetch.mock.calls.some(([url]) => String(url).startsWith("/api/search"))).toBe(false);

  await typeInNotes("d");
  expect(await screen.findByRole("option", { name: /Ada/ })).toBeDefined();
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
  const { rerender } = render(<RichTextEditor label="Notes" value={notes("Met Dana")} onChange={() => {}} onCommit={() => {}} />);
  const textbox = screen.getByRole("textbox", { name: "Notes" });
  expect(textbox.getAttribute("aria-invalid")).toBeNull();

  rerender(<RichTextEditor label="Notes" value={notes("Met Dana")} onChange={() => {}} onCommit={() => {}} invalid describedBy="notes-error" />);

  expect(textbox.getAttribute("aria-invalid")).toBe("true");
  expect(textbox.getAttribute("aria-describedby")).toBe("notes-error");
});

test("each paragraph and list item takes its direction from its own text, and the saved doc holds no direction", () => {
  const item = (said: string) => ({ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: said }] }] });
  const doc = {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "שורה" }] },
      { type: "bulletList", content: [item("- פריט"), item("item")] },
    ],
  };
  const { textbox, onChange } = renderEditor(doc);

  expect([...textbox.querySelectorAll("p")].map((line) => line.getAttribute("dir"))).toEqual(["auto", null, null]);
  expect([...textbox.querySelectorAll("li")].map((listItem) => listItem.getAttribute("dir"))).toEqual(["auto", "auto"]);
  expect(JSON.stringify(onChange.mock.calls)).not.toContain("dir");
});

function editorOf(textbox: HTMLElement): Editor {
  return (textbox as HTMLElement & { editor: Editor }).editor;
}

const linked = (href: string): RichTextDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Careers", marks: [{ type: "link", attrs: { href } }] }] }],
});

test("the Heading button steps the paragraph through three heading sizes and back to text", async () => {
  const { textbox, onChange } = renderEditor(notes("Round one"));
  const heading = () => screen.getByRole("button", { name: copy.common.components.richText.heading });
  const shown = () => {
    const block = onChange.mock.lastCall?.[0].content[0];
    return block.type === "heading" ? block.attrs.level : block.type;
  };

  act(() => editorOf(textbox).commands.focus(3));
  const steps = [];
  for (let press = 0; press < 4; press += 1) {
    fireEvent.click(heading());
    steps.push(shown());
    await waitFor(() => expect(heading().getAttribute("aria-pressed")).toBe(String(press < 3)));
  }

  expect(steps).toEqual([1, 2, 3, "paragraph"]);
});

test("a pasted smaller heading shows the Heading button pressed, and the next press makes it text", async () => {
  const { textbox, onChange } = renderEditor({ type: "doc", content: [{ type: "heading", attrs: { level: 5 }, content: [{ type: "text", text: "Round one" }] }] });
  const heading = () => screen.getByRole("button", { name: copy.common.components.richText.heading });

  act(() => editorOf(textbox).commands.focus(3));
  await waitFor(() => expect(heading().getAttribute("aria-pressed")).toBe("true"));
  fireEvent.click(heading());

  expect(onChange.mock.lastCall?.[0].content[0].type).toBe("paragraph");
});

test("the Divider button adds a divider line, and Undo takes it away", () => {
  const { textbox, onChange } = renderEditor(notes("Round one"));
  const blocks = () => onChange.mock.lastCall?.[0].content.map((block: RichTextDoc) => block.type);

  act(() => editorOf(textbox).commands.focus("end"));
  fireEvent.click(screen.getByRole("button", { name: copy.common.components.richText.divider }));
  expect(blocks()).toContain("horizontalRule");

  fireEvent.keyDown(textbox, { key: "z", ctrlKey: true });
  expect(blocks()).not.toContain("horizontalRule");
});

test("a link to an address with no scheme saves as a web address, and an email as a mail link", () => {
  const { textbox, onChange } = renderEditor(notes("Careers"));
  const saved = () => onChange.mock.lastCall?.[0].content[0].content[0].marks[0].attrs.href;

  for (const [typed, href] of [
    ["acme.com/jobs", "https://acme.com/jobs"],
    ["bob@acme.com", "mailto:bob@acme.com"],
    ["mailto:dana@acme.com", "mailto:dana@acme.com"],
  ] as const) {
    act(() => editorOf(textbox).chain().focus().selectAll().setLink({ href: typed }).run());
    expect(saved()).toBe(href);
  }
});

test("a link opens on click while reading, places the cursor while typing, and opens on Ctrl+click while typing", () => {
  const open = vi.fn();
  vi.stubGlobal("open", open);
  const { textbox } = renderEditor(linked("https://acme.com/"));
  const link = within(textbox).getByRole("link", { name: "Careers" });

  fireEvent.mouseDown(link);
  fireEvent.click(link);
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenLastCalledWith("https://acme.com/", "_blank", "noopener,noreferrer");

  act(() => textbox.focus());
  fireEvent.click(link);
  expect(open).toHaveBeenCalledTimes(1);

  fireEvent.mouseDown(link, { ctrlKey: true });
  fireEvent.click(link, { ctrlKey: true });
  expect(open).toHaveBeenCalledTimes(2);
});

test("typing [ ] at the start of a line creates a checkbox item and toggling updates checked", () => {
  const { textbox, onChange, onCommit } = renderEditor(null);
  const editor = editorOf(textbox);

  act(() => {
    editor.commands.focus();
    const { from } = editor.state.selection;
    editor.view.someProp("handleTextInput", (handler) => handler(editor.view, from, from, "[ ] ", () => editor.state.tr.insertText("[ ] ", from, from)));
  });
  act(() => {
    editor.commands.insertContent("Send CV");
  });

  expect(onChange.mock.lastCall?.[0].content[0]).toEqual({
    type: "taskList",
    content: [{ type: "taskItem", attrs: { checked: false }, content: [{ type: "paragraph", content: [{ type: "text", text: "Send CV" }] }] }],
  });

  act(() => {
    editor.commands.blur();
  });
  expect(editor.isFocused).toBe(false);

  const checkbox = within(textbox).getByRole("checkbox");
  fireEvent.click(checkbox);

  expect(onChange.mock.lastCall?.[0].content[0].content[0].attrs.checked).toBe(true);
  expect(onCommit).toHaveBeenCalledTimes(1);
  expect(onCommit.mock.lastCall?.[0].content[0].content[0].attrs.checked).toBe(true);
  expect(editor.isFocused).toBe(false);
});

function pasteEvent(data: Record<string, string>) {
  const event = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
  Object.defineProperty(event, "clipboardData", {
    value: {
      getData: (type: string) => data[type] ?? "",
      types: Object.keys(data),
    },
  });
  return event;
}

test("pasting markdown into the editor turns it into formatting", () => {
  const { textbox, onChange } = renderEditor(null);
  act(() => editorOf(textbox).commands.focus());

  fireEvent(textbox, pasteEvent({ "text/plain": "# Plan\n\n- [ ] Send CV\n- [x] Prep\n\nCall **Dana**" }));

  const doc = onChange.mock.lastCall?.[0];
  expect(doc.content[0]).toEqual({ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Plan" }] });
  expect(doc.content[1].type).toBe("taskList");
  expect(doc.content[1].content[0].attrs.checked).toBe(false);
  expect(doc.content[1].content[1].attrs.checked).toBe(true);
  expect(doc.content[2].content[1]).toEqual({ type: "text", text: "Dana", marks: [{ type: "bold" }] });
});

test("pasting inline markdown inside a sentence keeps it in the same paragraph", () => {
  const { textbox, onChange } = renderEditor(notes("Met  today"));
  act(() => editorOf(textbox).commands.focus(5));

  fireEvent(textbox, pasteEvent({ "text/plain": "**Dana**" }));

  expect(onChange.mock.lastCall?.[0]).toEqual({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Met " },
          { type: "text", text: "Dana", marks: [{ type: "bold" }] },
          { type: "text", text: " today" },
        ],
      },
    ],
  });
});

test("copying gives markdown as plain text, HTML for rich apps, and keeps mentions when pasted into another editor", async () => {
  const sourceDoc: RichTextDoc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Call ", marks: [{ type: "bold" }] },
          { type: "mention", attrs: { id: testId(1), type: "organizations", label: "Acme" } },
        ],
      },
      {
        type: "taskList",
        content: [{ type: "taskItem", attrs: { checked: false }, content: [{ type: "paragraph", content: [{ type: "text", text: "Follow up" }] }] }],
      },
    ],
  };

  const onTargetChange = vi.fn();
  const root = createRootRoute({
    component: () => (
      <div>
        <RichTextEditor label="Source" value={sourceDoc} onChange={() => {}} onCommit={() => {}} />
        <RichTextEditor label="Target" value={null} onChange={onTargetChange} onCommit={() => {}} />
      </div>
    ),
  });
  const router = createRouter({ routeTree: root, history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  const sourceBox = await screen.findByRole("textbox", { name: "Source" });
  const targetBox = await screen.findByRole("textbox", { name: "Target" });
  act(() => editorOf(sourceBox).chain().focus().selectAll().run());

  const copied: Record<string, string> = {};
  const copyEvent = new Event("copy", { bubbles: true, cancelable: true }) as ClipboardEvent;
  Object.defineProperty(copyEvent, "clipboardData", {
    value: {
      clearData: () => {},
      setData: (type: string, value: string) => {
        copied[type] = value;
      },
    },
  });
  fireEvent(sourceBox, copyEvent);

  expect(copied["text/plain"]).toContain("**Call**");
  expect(copied["text/plain"]).toContain("@Acme");
  expect(copied["text/plain"]).toContain("- [ ] Follow up");
  expect(copied["text/html"]).toContain("<strong>");

  act(() => editorOf(targetBox).commands.focus());
  fireEvent(targetBox, pasteEvent(copied));

  expect(onTargetChange.mock.lastCall?.[0].content[0].content[1]).toMatchObject({
    type: "mention",
    attrs: { id: testId(1), type: "organizations", label: "Acme" },
  });
});

test("copying a partial selection across items in a numbered list keeps list markers in markdown", () => {
  const listDoc: RichTextDoc = {
    type: "doc",
    content: [
      {
        type: "orderedList",
        content: [
          { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "First" }] }] },
          { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Second" }] }] },
          { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Third" }] }] },
        ],
      },
    ],
  };
  const { textbox } = renderEditor(listDoc);
  const editor = editorOf(textbox);
  act(() => {
    editor.commands.focus();
    editor.commands.setTextSelection({ from: 3, to: 18 });
  });

  const copied: Record<string, string> = {};
  const copyEvent = new Event("copy", { bubbles: true, cancelable: true }) as ClipboardEvent;
  Object.defineProperty(copyEvent, "clipboardData", {
    value: {
      clearData: () => {},
      setData: (type: string, value: string) => {
        copied[type] = value;
      },
    },
  });
  fireEvent(textbox, copyEvent);

  expect(copied["text/plain"]).toContain("1. First");
  expect(copied["text/plain"]).toContain("2. Second");
});

test("one plain line copies as it reads, a formatted one as markdown", () => {
  const link: RichTextDoc = { type: "text", text: "https://acme.example/a_b", marks: [{ type: "link", attrs: { href: "https://acme.example/a_b" } }] };
  const copied = (doc: RichTextDoc) => {
    const { textbox, view } = renderEditor(doc);
    const editor = editorOf(textbox);
    act(() => editor.chain().focus().selectAll().run());
    const text = editor.view.serializeForClipboard(editor.state.selection.content()).text;
    view.unmount();
    return text;
  };

  expect(copied(notes("AT&T <hr@acme.example> snake_case 5*3"))).toBe("AT&T <hr@acme.example> snake_case 5*3");
  expect(copied({ type: "doc", content: [{ type: "paragraph", content: [link] }] })).toBe("https://acme.example/a_b");
  expect(copied({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Offer", marks: [{ type: "bold" }] }] }] })).toBe("**Offer**");
});

const codeDoc: RichTextDoc = { type: "doc", content: [{ type: "codeBlock", attrs: { language: null }, content: [{ type: "text", text: "let a = 1;" }] }] };

test("markdown pasted into a code block stays code", () => {
  const { textbox, onChange } = renderEditor(codeDoc);
  act(() => editorOf(textbox).commands.focus(11));

  fireEvent(textbox, pasteEvent({ "text/plain": "\n# comment\n- x" }));

  expect(onChange.mock.lastCall?.[0].content[0].content).toEqual([{ type: "text", text: "let a = 1;\n# comment\n- x" }]);
});

test("pasting as plain text keeps the markdown as it was typed", () => {
  const { textbox, onChange } = renderEditor(null);
  act(() => editorOf(textbox).commands.focus());

  fireEvent.keyDown(textbox, { key: "V", keyCode: 86, ctrlKey: true, shiftKey: true });
  fireEvent(textbox, pasteEvent({ "text/plain": "# Plan\n- one" }));

  expect(onChange.mock.lastCall?.[0]).toEqual(notes("# Plan", "- one"));
});

test("markdown of several blocks pasted mid sentence joins the text on both sides", () => {
  const { textbox, onChange } = renderEditor(notes("Hello world"));
  act(() => editorOf(textbox).commands.focus(7));

  fireEvent(textbox, pasteEvent({ "text/plain": "one **bold**\n\ntwo " }));

  const lines = onChange.mock.lastCall?.[0].content.map((block: RichTextDoc) => block.content?.map((part) => part.text).join(""));
  expect(lines).toEqual(["Hello one bold", "two world"]);
});

test("text offered as markdown is read as markdown over its html", () => {
  const { textbox, onChange } = renderEditor(notes("Hello world"));
  act(() => editorOf(textbox).commands.focus(7));

  fireEvent(textbox, pasteEvent({ "text/markdown": "**big** ", "text/plain": "big", "text/html": "<p>big</p>" }));

  expect(onChange.mock.lastCall?.[0].content[0].content[1]).toEqual({ type: "text", text: "big", marks: [{ type: "bold" }] });
});

const openTask = (title: string, ...children: RichTextDoc[]): RichTextDoc => ({
  type: "taskItem",
  attrs: { checked: false },
  content: [{ type: "paragraph", content: [{ type: "text", text: title }] }, ...children],
});

const nestedTasks: RichTextDoc = { type: "doc", content: [{ type: "taskList", content: [openTask("Prepare", { type: "taskList", content: [openTask("Read the ad")] })] }] };

test.each([
  ["editor", () => renderEditor(nestedTasks)],
  ["read-only view", () => render(<RichTextView value={nestedTasks} />)],
])("each checkbox in the %s is named by its own line", (_, show) => {
  show();

  expect(screen.getAllByRole("checkbox").map((box) => box.getAttribute("aria-label"))).toEqual(["Prepare", "Read the ad"]);
});
