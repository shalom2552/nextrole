import { copy, type CustomFieldDefinition, type Option, optionLists } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { fakeOptionListsApi, testId } from "../option-lists/fake-api";
import { FieldSettings } from "./FieldSettings";
import { testCustomField } from "./fake-api";

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json([])),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const show = async (field: CustomFieldDefinition, onSetting = vi.fn(async (_setting?: unknown): Promise<string | null> => null), { inSheet = false } = {}) => {
  const client = new QueryClient();
  const settings = <FieldSettings field={field} onSetting={onSetting} />;
  const component = () => (
    <main>
      <QueryClientProvider client={client}>
        <TooltipProvider>
          {inSheet ? (
            <ResponsiveDialog open onOpenChange={() => {}} title={copy.terms.field.title.one}>
              {settings}
            </ResponsiveDialog>
          ) : (
            settings
          )}
        </TooltipProvider>
      </QueryClientProvider>
    </main>
  );
  render(<RouterProvider router={createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() })} />);
  await screen.findByRole("main", { hidden: inSheet });
  return onSetting;
};

const number = (extra = {}) => testCustomField(1, { entityType: "organizations", label: "Excitement", kind: "number", min: null, max: null, ...extra });

test("a number field's Min saves alone, empty means none, and its box reads its description", async () => {
  const onSetting = await show(number());

  const min = screen.getByLabelText(copy.fields.settings.min);
  const describedBy = min.getAttribute("aria-describedby") ?? "";
  expect(describedBy.split(" ").map((id) => document.getElementById(id)?.textContent)).toContain(copy.fields.settingDescriptions.min);
  fireEvent.change(min, { target: { value: "1" } });
  fireEvent.blur(min);
  await waitFor(() => expect(onSetting).toHaveBeenCalledWith({ min: 1 }));
  cleanup();

  const onClear = await show(number({ min: 2 }));
  const filled = screen.getByLabelText(copy.fields.settings.min);
  expect(filled).toHaveProperty("value", "2");
  fireEvent.change(filled, { target: { value: "" } });
  fireEvent.blur(filled);
  await waitFor(() => expect(onClear).toHaveBeenCalledWith({ min: null }));
});

test("a Min the save refuses shows its message at the field", async () => {
  const onSetting = await show(
    number({ max: 5 }),
    vi.fn(async () => "Refused."),
  );

  const min = screen.getByLabelText(copy.fields.settings.min);
  fireEvent.change(min, { target: { value: "9" } });
  fireEvent.blur(min);

  expect(await screen.findByRole("alert")).toBeDefined();
  expect(onSetting).toHaveBeenCalledWith({ min: 9 });
});

test("a date field's Include time switch saves at once", async () => {
  const onSetting = await show(testCustomField(2, { entityType: "contacts", label: "Birthday", kind: "date", time: false }));

  fireEvent.click(screen.getByRole("switch", { name: copy.fields.settings.time }));

  await waitFor(() => expect(onSetting).toHaveBeenCalledWith({ time: true }));
});

test("a List field's Allow Multiple switch and list save at once, and the list never offers the Palette", async () => {
  const onSetting = await show(testCustomField(3, { entityType: "organizations", label: "Work mode", kind: "list", list: "locations", several: false }));

  fireEvent.click(screen.getByRole("switch", { name: copy.fields.settings.several }));
  await waitFor(() => expect(onSetting).toHaveBeenCalledWith({ several: true }));

  fireEvent.click(screen.getByRole("combobox", { name: copy.fields.settings.list }));
  expect((await screen.findAllByRole("option")).map((option) => option.textContent)).not.toContain(copy.terms.palette.title);
  fireEvent.click(await screen.findByRole("option", { name: copy.terms.role.title.many }));
  await waitFor(() => expect(onSetting).toHaveBeenCalledWith({ list: "roles" }));
});

test("the List picker starts with a New list row that names the list after the field", async () => {
  const onSetting = await show(testCustomField(3, { entityType: "organizations", label: "Work mode", kind: "list", list: "locations", several: false }));

  fireEvent.click(screen.getByRole("combobox", { name: copy.fields.settings.list }));
  fireEvent.click(await screen.findByRole("option", { name: copy.fields.list.newTitle }));

  await waitFor(() => expect(onSetting).toHaveBeenCalledWith({ list: { new: "Work mode" } }));
});

test("typing a name no list has in the List picker offers a new list by that name", async () => {
  const onSetting = await show(testCustomField(3, { entityType: "organizations", label: "Work mode", kind: "list", list: "locations", several: false }));

  fireEvent.click(screen.getByRole("combobox", { name: copy.fields.settings.list }));
  const search = await screen.findByPlaceholderText(copy.optionLists.picker.searchOrCreate);
  fireEvent.change(search, { target: { value: "Perks" } });

  expect(screen.queryByRole("option", { name: copy.fields.list.newTitle })).toBeNull();
  fireEvent.click(await screen.findByRole("option", { name: copy.fields.list.create("Perks") }));

  await waitFor(() => expect(onSetting).toHaveBeenCalledWith({ list: { new: "Perks" } }));
});

test("on a phone in a sheet the List picker opens as the sheet's next view, as every picker there does", async () => {
  const width = window.innerWidth;
  window.innerWidth = 500;
  try {
    await show(testCustomField(3, { entityType: "organizations", label: "Work mode", kind: "list", list: "locations", several: false }), undefined, { inSheet: true });
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    fireEvent.click(screen.getByRole("combobox", { name: copy.fields.settings.list }));

    const view = await screen.findByRole("dialog", { name: copy.fields.settings.list });
    expect(within(view).getByRole("button", { name: copy.common.back })).toBeDefined();
    expect(within(view).getByRole("option", { name: copy.fields.list.newTitle })).toBeDefined();
  } finally {
    window.innerWidth = width;
  }
});

test("a text field has no settings", async () => {
  await show(testCustomField(0, { entityType: "organizations", label: "Salary range", kind: "text" }));

  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.queryByLabelText(copy.fields.settings.min)).toBeNull();
});

const steps: Option[] = ["Planned", "Done"].map((name, position) => ({ id: testId(70 + position), name, position, color: "", extras: {} }));
const [, finished] = steps as [Option, Option];

const progress = (extra = {}) => testCustomField(4, { entityType: "tasks", label: "Progress", kind: "list", list: "locations", several: false, ...extra });

const serveSteps = () => vi.stubGlobal("fetch", fakeOptionListsApi(optionLists, { locations: structuredClone(steps) }).fetch);

test("a one-pick list field on Tasks has Marks Done, with None and the list's options; a pick saves it and None clears it", async () => {
  serveSteps();
  const onSetting = await show(progress({ done: finished.id }));

  const marks = screen.getByRole("combobox", { name: copy.fields.settings.done });
  await waitFor(() => expect(marks.textContent).toBe("Done"));
  const describedBy = marks.getAttribute("aria-describedby") ?? "";
  expect(describedBy.split(" ").map((id) => document.getElementById(id)?.textContent)).toContain(copy.fields.settingDescriptions.done);

  fireEvent.click(marks);
  expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual([copy.common.none, "Planned", "Done"]);
  fireEvent.click(screen.getByRole("option", { name: "Planned" }));
  await waitFor(() => expect(onSetting).toHaveBeenCalledWith({ done: steps[0]?.id }));

  fireEvent.click(marks);
  fireEvent.click(await screen.findByRole("option", { name: copy.common.none }));
  await waitFor(() => expect(onSetting).toHaveBeenCalledWith({ done: null }));
});

test("Marks Done shows None when its option was deleted from the list", async () => {
  serveSteps();
  await show(progress({ done: testId(79) }));

  const marks = screen.getByRole("combobox", { name: copy.fields.settings.done });
  await waitFor(() => expect(marks.textContent).toBe(copy.common.none));
});

test("Marks Done is left out with Allow Multiple on, and off Tasks", async () => {
  serveSteps();
  await show(progress({ several: true }));
  expect(screen.getByRole("switch", { name: copy.fields.settings.several })).toBeDefined();
  expect(screen.queryByRole("combobox", { name: copy.fields.settings.done })).toBeNull();
  cleanup();

  await show(progress({ entityType: "organizations" }));
  expect(screen.getByRole("switch", { name: copy.fields.settings.several })).toBeDefined();
  expect(screen.queryByRole("combobox", { name: copy.fields.settings.done })).toBeNull();
});
