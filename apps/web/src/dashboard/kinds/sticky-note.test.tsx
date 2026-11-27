import { copy, optionLists, type RichTextDoc, type StoredDashboard, stickyNoteLimits, type Widget } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { App } from "../../App";
import { createQueryClient } from "../../api/query-client";
import { fakeEntitiesApi } from "../../entities/fake-api";
import { answerEmpty } from "../../notifications/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../../option-lists/fake-api";
import { UndoProvider } from "../../undo/undo";
import { dashboardPath, useDashboard } from "../api";
import { type FakeDashboardApi, fakeDashboardApi } from "../fake-api";
import { shownWidgets, widgetKinds } from "../kinds";
import { WidgetFrame } from "../WidgetFrame";
import stickyNote from "./sticky-note";

const words = copy.dashboard.kinds.stickyNote;
const richText = copy.common.components.richText;
const [gray, red, blue] = testPalette as [(typeof testPalette)[number], (typeof testPalette)[number], (typeof testPalette)[number]];

const paragraphs = (...lines: string[]): RichTextDoc => ({ type: "doc", content: lines.map((line) => (line === "" ? { type: "paragraph" } : { type: "paragraph", content: [{ type: "text", text: line }] })) });
const bolded = (line: string): RichTextDoc => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: line, marks: [{ type: "bold" }] }] }] });

const note = (n: number, options: Record<string, unknown> = {}): Widget => ({ id: testId(n), kind: stickyNote.slug, span: 1, options });

let api: FakeDashboardApi;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

function renderNote(widget: Widget, { refuse, editing = false }: { refuse?: string; editing?: boolean } = {}) {
  api = fakeDashboardApi({ preset: "threeEven", widgets: [widget] });
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url !== dashboardPath) return lists.fetch(url, init);
    if (refuse && init?.method === "PATCH") return Response.json({ message: refuse }, { status: 400 });
    return api.fetch(url, init);
  });
  vi.stubGlobal("fetch", fetch);
  const component = function NoteFromApi() {
    const shown = shownWidgets(useDashboard().data?.widgets ?? [], [stickyNote])[0];
    return shown ? <WidgetFrame shown={shown} editing={editing} /> : null;
  };
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
}

async function editor(title?: string) {
  if (title !== undefined) return screen.findByRole("textbox", { name: title });
  const boxes = await screen.findAllByRole("textbox");
  return boxes.find((box) => box.getAttribute("aria-multiline") === "true") as HTMLElement;
}

function cleanupNote() {
  cleanup();
  vi.unstubAllGlobals();
}

function selectAll(textbox: HTMLElement) {
  act(() => textbox.focus());
  fireEvent.keyDown(textbox, { key: "a", ctrlKey: true });
}

test("Sticky Note is a known kind from its file alone, placed as often as you like, one column wide, opened as it is added", () => {
  expect(widgetKinds).toContain(stickyNote);
  expect(stickyNote.several).toBe(true);
  expect(stickyNote.span).toBe(1);
  expect(stickyNote.opensOnAdd).toBe(true);
});

test("the note shows its text, and an empty one invites writing", async () => {
  renderNote(note(1, { text: paragraphs("Ask about on-call", "Counter at 98k") }));
  expect((await editor()).textContent).toBe("Ask about on-callCounter at 98k");
});

test("an empty note shows the placeholder over an empty line", async () => {
  renderNote(note(1));

  const box = await editor();
  expect(box.querySelector("p")?.getAttribute("data-placeholder")).toBe(words.placeholder);
});

test("formatting saves nothing until the note loses focus, then one options edit holds the text", async () => {
  const widget = note(1, { text: paragraphs("Ask about on-call") });
  renderNote(widget);
  const box = await editor();

  selectAll(box);
  fireEvent.click(screen.getByRole("button", { name: richText.bold }));
  await act(async () => {});
  expect(api.writes).toEqual([]);
  act(() => box.blur());

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", body: { options: { id: widget.id, options: { text: bolded("Ask about on-call") } } } }]));
});

test("a note pressed and left untouched saves nothing", async () => {
  renderNote(note(1));
  const box = await editor();

  act(() => box.focus());
  act(() => box.blur());
  await act(async () => {});

  expect(api.writes).toEqual([]);
});

test("Ctrl+Enter saves the note as it stands, with no line added, and the caret stays in it", async () => {
  const widget = note(1, { text: paragraphs("Ask about on-call") });
  renderNote(widget);
  const box = await editor();

  selectAll(box);
  fireEvent.click(screen.getByRole("button", { name: richText.bold }));
  fireEvent.keyDown(box, { key: "Enter", ctrlKey: true });

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", body: { options: { id: widget.id, options: { text: bolded("Ask about on-call") } } } }]));
  expect(document.activeElement).toBe(box);
});

test("Escape saves what was typed and leaves the note, with one options edit", async () => {
  const widget = note(1, { text: paragraphs("Ask about on-call") });
  renderNote(widget);
  const box = await editor();

  selectAll(box);
  fireEvent.click(screen.getByRole("button", { name: richText.bold }));
  fireEvent.keyDown(box, { key: "Escape" });

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", body: { options: { id: widget.id, options: { text: bolded("Ask about on-call") } } } }]));
  expect(document.activeElement).not.toBe(box);
  expect(box.querySelector("strong")?.textContent).toBe("Ask about on-call");
});

test("a note near the limit shows a count, and one past it is marked, refused at the field and never sent", async () => {
  renderNote(note(1, { text: paragraphs("a".repeat(stickyNoteLimits.text - 100)) }));
  const box = await editor();

  expect(screen.getByText(words.count(stickyNoteLimits.text - 100, stickyNoteLimits.text))).toBeDefined();
  expect(box.closest("[data-slot=sticky-note]")?.hasAttribute("data-over")).toBe(false);

  cleanupNote();
  renderNote(note(2, { text: paragraphs("a".repeat(stickyNoteLimits.text + 16)) }));
  const over = await editor();
  expect(screen.getByText(words.count(stickyNoteLimits.text + 16, stickyNoteLimits.text)).className).toContain("text-destructive");
  expect(over.closest("[data-slot=sticky-note]")?.hasAttribute("data-over")).toBe(true);
  expect(over.getAttribute("aria-invalid")).toBe("true");

  selectAll(over);
  fireEvent.click(screen.getByRole("button", { name: richText.bold }));
  act(() => over.blur());

  expect((await screen.findByRole("alert")).textContent).toBe(copy.server.tooLongError(words.options.text, stickyNoteLimits.text));
  expect(api.writes).toEqual([]);
});

test("the note's spelling is marked only while it has focus", async () => {
  renderNote(note(1, { text: paragraphs("Ask about on-call") }));
  const box = await editor();

  expect(box.getAttribute("spellcheck")).toBe("false");
  act(() => box.focus());
  await waitFor(() => expect(box.getAttribute("spellcheck")).toBe("true"));
  act(() => box.blur());
  await waitFor(() => expect(box.getAttribute("spellcheck")).toBe("false"));
});

test("a refused save shows why under the note and keeps the change", async () => {
  renderNote(note(1, { text: paragraphs("Ask about on-call") }), { refuse: "Note can be at most 2,000 characters." });
  const box = await editor();

  selectAll(box);
  fireEvent.click(screen.getByRole("button", { name: richText.bold }));
  act(() => box.blur());

  expect((await screen.findByRole("alert")).textContent).toBe("Note can be at most 2,000 characters.");
  expect(box.querySelector("strong")?.textContent).toBe("Ask about on-call");
  expect(box.getAttribute("aria-invalid")).toBe("true");
});

test("the title is typed in place in the header, saved by Enter with the caret kept there, and names the note once saved", async () => {
  const widget = note(1);
  renderNote(widget);
  const title = await screen.findByRole("textbox", { name: words.titleLabel(words.title) });

  expect((title as HTMLInputElement).value).toBe("");
  expect(title.getAttribute("placeholder")).toBe(words.title);
  act(() => title.focus());
  fireEvent.change(title, { target: { value: "Scratchpad" } });
  fireEvent.keyDown(title, { key: "Enter" });

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", body: { options: { id: widget.id, options: { title: "Scratchpad" } } } }]));
  const region = await screen.findByRole("region", { name: "Scratchpad" });
  expect(within(region).getByRole("textbox", { name: words.titleLabel("Scratchpad") })).toBe(document.activeElement);
});

test("an untitled note is named by its first line of text, and a blank one by the kind", async () => {
  renderNote(note(1, { text: paragraphs("", "Call Dana back", "Then rest") }));

  const region = await screen.findByRole("region", { name: "Call Dana back" });
  expect(within(region).getByRole("textbox", { name: "Call Dana back" })).toBeDefined();
  expect(within(region).getByRole("textbox", { name: words.titleLabel("Call Dana back") }).getAttribute("placeholder")).toBe("Call Dana back");
});

test("a titled note is named by its title: the region, the note's text box and the title box", async () => {
  renderNote(note(1, { title: "Scratchpad" }));

  const region = await screen.findByRole("region", { name: "Scratchpad" });
  expect(within(region).getByRole("textbox", { name: "Scratchpad" })).toBeDefined();
  expect((within(region).getByRole("textbox", { name: words.titleLabel("Scratchpad") }) as HTMLTextAreaElement).value).toBe("Scratchpad");
});

test("in edit mode the title is plain text and the note can't be typed in", async () => {
  renderNote(note(1, { title: "Scratchpad" }), { editing: true });

  const region = await screen.findByRole("region", { name: "Scratchpad" });
  expect(within(region).queryByRole("textbox", { name: words.titleLabel("Scratchpad") })).toBeNull();
  expect(within(region).getByRole("heading", { name: "Scratchpad" })).toBeDefined();
  expect((await editor("Scratchpad")).closest("[inert]")).not.toBeNull();
});

async function openColors() {
  fireEvent.click(await screen.findByRole("button", { name: copy.dashboard.settings(words.title) }));
  const menu = await screen.findByRole("dialog", { name: copy.dashboard.settings(words.title) });
  return within(await within(menu).findByRole("radiogroup", { name: copy.optionLists.colors.pickerLabel })).getAllByRole("radio");
}

const checked = (swatches: HTMLElement[]) => swatches.filter((swatch) => swatch.getAttribute("aria-checked") === "true").map((swatch) => swatch.getAttribute("aria-label"));

test("the gear holds swatches: Default, then every Palette color by name, the current one checked, and Edit Colors", async () => {
  renderNote(note(1));

  const swatches = await openColors();
  expect(swatches.map((swatch) => swatch.getAttribute("aria-label"))).toEqual([words.defaultColor, gray.name, red.name, blue.name]);
  expect(swatches.map((swatch) => swatch.getAttribute("title"))).toEqual([words.defaultColor, gray.name, red.name, blue.name]);
  expect(checked(swatches)).toEqual([words.defaultColor]);
  expect(swatches[0]?.querySelector("[data-slot=no-color]")).not.toBeNull();
  expect(swatches[2]?.querySelector("[data-slot=color-dot]")).not.toBeNull();
  expect(screen.getByRole("button", { name: words.editColors })).toBeDefined();
});

test("picking a color sends one options edit, closes the menu and tints the note", async () => {
  const widget = note(1);
  renderNote(widget);

  const swatches = await openColors();
  fireEvent.click(swatches[2] as HTMLElement);

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", body: { options: { id: widget.id, options: { color: red.id } } } }]));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(screen.getByRole("region", { name: words.title }).style.getPropertyValue("--option-color")).toBe(red.color));
});

test("a note with a color is tinted with it, and Default is plain", async () => {
  renderNote(note(1, { color: blue.id }));

  const region = (await screen.findByRole("region", { name: words.title })) as HTMLElement;
  await waitFor(() => expect(region.style.getPropertyValue("--option-color")).toBe(blue.color));
  expect(region.dataset.tint).toBe("");
});

test("a color gone from the Palette reads as Default", async () => {
  renderNote(note(1, { color: testId(99) }));

  expect(checked(await openColors())).toEqual([words.defaultColor]);
  expect(screen.getByRole("region", { name: words.title }).hasAttribute("data-tint")).toBe(false);
});

test("picking the color already saved sends nothing", async () => {
  renderNote(note(1, { color: red.id }));

  const swatches = await openColors();
  expect(checked(swatches)).toEqual([red.name]);
  fireEvent.click(swatches[2] as HTMLElement);
  await act(async () => {});

  expect(api.writes).toEqual([]);
});

async function openDashboard(dashboard: StoredDashboard) {
  const entities = fakeEntitiesApi({ records: {}, fallback: answerEmpty, dashboard });
  vi.stubGlobal("fetch", entities.fetch);
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard });
  return entities;
}

test("two untitled notes are told apart by a number, so no two controls share a name", async () => {
  await openDashboard({ preset: "threeEven", widgets: [note(1), note(2)] });

  const second = await screen.findByRole("region", { name: copy.dashboard.nth(words.title, 2) });
  expect(within(second).getByRole("textbox", { name: copy.dashboard.nth(words.title, 2) })).toBeDefined();
  const first = screen.getByRole("region", { name: words.title });
  const controls = [first, second].flatMap((region) => [...within(region).getAllByRole("textbox"), ...within(region).getAllByRole("button")]);
  const names = controls.filter((one) => !one.closest("[role=toolbar]")).map((one) => one.getAttribute("aria-label"));
  expect(names).toHaveLength(6);
  expect(new Set(names).size).toBe(names.length);
});

test("a note added from the gallery leaves edit mode and puts the caret in it", async () => {
  const entities = await openDashboard({ preset: "threeEven", widgets: [note(1, { title: "Scratchpad" })] });
  fireEvent.click(await screen.findByRole("button", { name: copy.dashboard.edit.editDashboard }));
  fireEvent.click(await screen.findByRole("button", { name: copy.dashboard.edit.addWidget }));
  fireEvent.click(within(await screen.findByRole("dialog", { name: copy.dashboard.edit.addWidget })).getByRole("button", { name: words.title }));

  expect(await screen.findByRole("button", { name: copy.dashboard.edit.editDashboard })).toBeDefined();
  const added = await screen.findByRole("textbox", { name: words.title });
  await waitFor(() => expect(document.activeElement).toBe(added));
  expect(added.closest("[inert]")).toBeNull();
  expect(entities.dashboard.writes).toEqual([{ method: "PATCH", body: { add: { kind: stickyNote.slug, span: 1, options: {} } } }]);
});
