import { defineOptionList, type Option, paletteList } from "@jobtracker/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { UndoProvider } from "../undo/undo";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";
import { OptionPicker } from "./OptionPicker";

const workModes = defineOptionList({
  slug: "work-modes",
  title: "Work modes",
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
  return <OptionPicker definition={workModes} label="Work mode" value={value} onChange={setValue} />;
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
  fireEvent.change(screen.getByPlaceholderText("Search work modes"), { target: { value: "Hybrid" } });
  fireEvent.click(await screen.findByRole("option", { name: 'Create "Hybrid"' }));

  expect(await screen.findByText('Added Work mode "Hybrid"')).toBeDefined();
  expect(api.lists["work-modes"]?.map((option) => option.name)).toEqual(["Remote", "Office", "Hybrid"]);
  expect((await screen.findByRole("combobox", { name: "Work mode" })).textContent).toContain("Hybrid");
});

test("an existing name, in any case, is not offered for creation", async () => {
  renderInApp(SinglePicker);

  await open("Work mode");
  fireEvent.change(screen.getByPlaceholderText("Search work modes"), { target: { value: "remote" } });

  expect(await screen.findByRole("option", { name: "Remote" })).toBeDefined();
  expect(screen.queryByRole("option", { name: /^Create/ })).toBeNull();
  expect(screen.queryByRole("option", { name: "Office" })).toBeNull();
});

test("search matches option names, not their ids", async () => {
  renderInApp(SinglePicker);

  await open("Work mode");
  fireEvent.change(screen.getByPlaceholderText("Search work modes"), { target: { value: "a1b2" } });

  expect(screen.queryByRole("option", { name: "Remote" })).toBeNull();
  expect(screen.queryByRole("option", { name: "Office" })).toBeNull();
  expect(await screen.findByRole("option", { name: 'Create "a1b2"' })).toBeDefined();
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

test("Edit list opens the list's editor in a dialog; Save closes it", async () => {
  renderInApp(SinglePicker);

  await open("Work mode");
  fireEvent.click(await screen.findByRole("option", { name: "Edit Work modes..." }));
  const panel = await screen.findByRole("dialog", { name: "Work modes" });
  fireEvent.click(await within(panel).findByRole("button", { name: "Color of Office" }));
  fireEvent.click(await screen.findByRole("option", { name: "Blue" }));
  fireEvent.click(within(panel).getByRole("button", { name: "Save" }));

  expect(await screen.findByText("Edited Work modes")).toBeDefined();
  expect(api.saves[0]?.body.options[1]).toEqual({ id: testId(11), name: "Office", color: testPalette[2]?.id, extras: {} });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Work modes" })).toBeNull());
});

test("closing the editor's dialog with unsaved edits asks first", async () => {
  renderInApp(SinglePicker);

  await open("Work mode");
  fireEvent.click(await screen.findByRole("option", { name: "Edit Work modes..." }));
  const panel = await screen.findByRole("dialog", { name: "Work modes" });
  fireEvent.change((await within(panel).findAllByRole("textbox", { name: "Name" }))[0] as HTMLElement, {
    target: { value: "Remote first" },
  });
  fireEvent.keyDown(panel, { key: "Escape" });

  const confirm = await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
  fireEvent.click(within(confirm).getByRole("button", { name: "Keep editing" }));
  expect(screen.getByRole("dialog", { name: "Work modes" })).toBeDefined();
});
