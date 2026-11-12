import { defineOptionList, type Option, paletteList } from "@jobtracker/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { UndoProvider } from "../undo/undo";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";
import { OptionPicker } from "./OptionPicker";

const workModes = defineOptionList({
  slug: "work-modes",
  title: "Work modes",
  hint: "",
  labels: { singular: "Work mode", plural: "Work modes" },
  color: "palette",
  extras: {},
});

const modes: Option[] = [
  { id: testId(10), name: "Remote", position: 0, color: testPalette[0]?.id as string, extras: {} },
  { id: testId(11), name: "Office", position: 1, color: testPalette[1]?.id as string, extras: {} },
];

let api: ReturnType<typeof fakeOptionListsApi>;

beforeEach(() => {
  api = fakeOptionListsApi([paletteList, workModes], {
    palette: structuredClone(testPalette),
    "work-modes": structuredClone(modes),
  });
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function SinglePicker() {
  const [value, setValue] = useState<string | null>(null);
  return <OptionPicker definition={workModes} label="Work mode" editList value={value} onChange={setValue} />;
}

function SearchOnlyPicker() {
  const [value, setValue] = useState<string | null>(null);
  return <OptionPicker definition={workModes} label="Work mode" create={false} value={value} onChange={setValue} />;
}

function MultiPicker() {
  const [value, setValue] = useState<string[]>([]);
  return <OptionPicker definition={workModes} label="Work modes" multiple value={value} onChange={setValue} />;
}

function renderInApp(picker: () => React.ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: picker }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
}

async function open(name: string) {
  fireEvent.click(await screen.findByRole("combobox", { name }));
  return screen.findByRole("listbox");
}

test("choosing an option selects it and closes the picker", async () => {
  renderInApp(SinglePicker);

  const list = await open("Work mode");
  fireEvent.click(await within(list).findByRole("option", { name: "Office" }));

  expect(screen.queryByRole("listbox")).toBeNull();
  expect(screen.getByRole("combobox", { name: "Work mode" }).textContent).toContain("Office");
});

test("a name not in the list can be created on the spot and is selected", async () => {
  renderInApp(SinglePicker);

  await open("Work mode");
  fireEvent.change(screen.getByPlaceholderText("Search or create work mode"), { target: { value: "Hybrid" } });
  fireEvent.click(await screen.findByRole("option", { name: "Create work mode “Hybrid”" }));

  expect(await screen.findByText('Added Work mode "Hybrid"')).toBeDefined();
  expect(api.lists["work-modes"]?.map((option) => option.name)).toEqual(["Remote", "Office", "Hybrid"]);
  expect((await screen.findByRole("combobox", { name: "Work mode" })).textContent).toContain("Hybrid");
});

test("an existing name, in any case, is not offered for creation", async () => {
  renderInApp(SinglePicker);

  await open("Work mode");
  fireEvent.change(screen.getByPlaceholderText("Search or create work mode"), { target: { value: "remote" } });

  expect(await screen.findByRole("option", { name: "Remote" })).toBeDefined();
  expect(screen.queryByRole("option", { name: /^Create/ })).toBeNull();
  expect(screen.queryByRole("option", { name: "Office" })).toBeNull();
});

test("search matches option names, not their ids", async () => {
  renderInApp(SinglePicker);

  await open("Work mode");
  fireEvent.change(screen.getByPlaceholderText("Search or create work mode"), { target: { value: "a1b2" } });

  expect(screen.queryByRole("option", { name: "Remote" })).toBeNull();
  expect(screen.queryByRole("option", { name: "Office" })).toBeNull();
  expect(await screen.findByRole("option", { name: "Create work mode “a1b2”" })).toBeDefined();
});

test("a multi option picker toggles options and stays open", async () => {
  renderInApp(MultiPicker);

  const list = await open("Work modes");
  fireEvent.click(await within(list).findByRole("option", { name: "Remote" }));
  fireEvent.click(within(list).getByRole("option", { name: "Office" }));
  const picker = screen.getByRole("combobox", { name: "Work modes" });
  expect(picker.textContent).toContain("Remote");
  expect(picker.textContent).toContain("Office");

  fireEvent.click(within(list).getByRole("option", { name: "Remote" }));
  expect(picker.textContent).not.toContain("Remote");
});

test("Edit list opens the list's editor in a dialog, where a color picked saves at once", async () => {
  renderInApp(SinglePicker);

  await open("Work mode");
  fireEvent.click(await screen.findByRole("button", { name: "Edit Work modes" }));
  const panel = await screen.findByRole("dialog", { name: "Work modes" });
  expect(within(panel).queryByRole("button", { name: "Save" })).toBeNull();
  fireEvent.click(await within(panel).findByRole("button", { name: "Color of Office" }));
  fireEvent.click(await screen.findByRole("option", { name: "Blue" }));

  expect(await screen.findByText("Edited Work modes")).toBeDefined();
  expect(api.saves[0]?.body.options[1]).toEqual({ id: testId(11), name: "Office", color: testPalette[2]?.id, extras: {} });
  expect(screen.getByRole("dialog", { name: "Work modes" })).toBe(panel);
});

test("the Edit list row stays under the options while a search hides them all", async () => {
  renderInApp(SinglePicker);

  await open("Work mode");
  fireEvent.change(screen.getByPlaceholderText("Search or create work mode"), { target: { value: "zzz" } });

  expect(screen.queryByRole("option", { name: "Office" })).toBeNull();
  expect(screen.getByRole("button", { name: "Edit Work modes" })).toBeDefined();
});

test("Escape in a name being typed puts it back and keeps the editor's dialog open", async () => {
  renderInApp(SinglePicker);

  await open("Work mode");
  fireEvent.click(await screen.findByRole("button", { name: "Edit Work modes" }));
  const panel = await screen.findByRole("dialog", { name: "Work modes" });
  const name = (await within(panel).findAllByRole("textbox", { name: "Name" }))[0] as HTMLInputElement;
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Remote first" } });
  fireEvent.keyDown(name, { key: "Escape" });

  expect(name.value).toBe("Remote");
  expect(screen.getByRole("dialog", { name: "Work modes" })).toBe(panel);
  expect(api.saves).toEqual([]);
});

test("the menu opens on its search, then the options by name, the chosen ones checked", async () => {
  renderInApp(MultiPicker);

  const list = await open("Work modes");
  fireEvent.click(await within(list).findByRole("option", { name: "Office" }));
  const search = screen.getByPlaceholderText("Search or create work mode");
  const menu = search.closest("[data-slot=option-picker]") as HTMLElement;
  const options = within(menu).getAllByRole("option");

  expect(search.compareDocumentPosition(options[0] as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(options.map((option) => [option.textContent, option.getAttribute("data-checked")])).toEqual([
    ["Remote", "false"],
    ["Office", "true"],
  ]);
  expect(screen.getByRole("combobox", { name: "Work modes" }).textContent).toBe("Office");
});

test("each use chooses its modes: without create a name not found reads No matches, without editList no edit button", async () => {
  renderInApp(SearchOnlyPicker);

  await open("Work mode");
  fireEvent.change(screen.getByPlaceholderText("Search work modes"), { target: { value: "Hybrid" } });

  expect(await screen.findByText("No matches")).toBeDefined();
  expect(screen.queryByRole("option", { name: /^Create/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "Edit Work modes" })).toBeNull();
});
