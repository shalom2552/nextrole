import { entityTypes, maxCustomFieldLabelLength, optionLists } from "@nextrole/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { fakeOptionListsApi, testPalette } from "../option-lists/fake-api";
import { UndoProvider } from "../undo/undo";
import { fakeCustomFieldsApi, testCustomField } from "./fake-api";
import { FieldRows } from "./FieldRows";
import { CustomFieldSheet } from "./FieldSheet";

let api: ReturnType<typeof fakeCustomFieldsApi>;
const organizations = entityTypes[0];

beforeEach(() => {
  const options = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  api = fakeCustomFieldsApi([testCustomField(0, { entityType: "organizations", label: "Salary range", kind: "text" })], options.fetch);
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => vi.unstubAllGlobals());

function Harness() {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <>
      <FieldRows type={organizations} onOpen={(field) => "id" in field && setOpenId(field.id)} />
      <CustomFieldSheet type={organizations} fieldId={openId} onClose={() => setOpenId(null)} />
    </>
  );
}

async function openNewSheet() {
  const router = createRouter({ routeTree: createRootRoute({ component: Harness }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "New field" }));
  return screen.findByRole("dialog", { name: "New field" });
}

const posts = () => api.fetch.mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(String(init?.body)));

test("New field opens a sheet asking name and kind, Text picked", async () => {
  const sheet = await openNewSheet();

  expect(document.activeElement).toBe(within(sheet).getByLabelText("Name"));
  const type = within(sheet).getByRole("combobox", { name: "Type" });
  expect(type.textContent).toContain("Text");
  fireEvent.click(type);
  const options = await screen.findAllByRole("option");
  expect(options.some((option) => option.getAttribute("data-checked") === "true" && option.textContent === "Text")).toBe(true);
  expect(screen.getByRole("option", { name: "Relation" })).toBeDefined();
  const names = options.map((option) => option.textContent);
  expect(names.indexOf("Salary")).toBe(names.indexOf("Number") + 1);
});

test("a name is required and capped", async () => {
  const sheet = await openNewSheet();

  fireEvent.click(within(sheet).getByRole("button", { name: "Create field" }));
  expect(await within(sheet).findByRole("alert")).toBeDefined();
  expect(within(sheet).getByLabelText("Name").getAttribute("aria-invalid")).toBe("true");
  expect(posts()).toEqual([]);
  expect(within(sheet).getByLabelText("Name").getAttribute("maxlength")).toBe(String(maxCustomFieldLabelLength));
});

test("picking a kind creates that kind", async () => {
  const sheet = await openNewSheet();

  fireEvent.change(within(sheet).getByLabelText("Name"), { target: { value: "Headcount" } });
  fireEvent.click(within(sheet).getByRole("combobox", { name: "Type" }));
  fireEvent.click(await screen.findByRole("option", { name: "Number" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Create field" }));

  await waitFor(() => expect(posts()).toEqual([expect.objectContaining({ label: "Headcount", kind: "number" })]));
});

test("Salary is a type to pick", async () => {
  const sheet = await openNewSheet();

  fireEvent.change(within(sheet).getByLabelText("Name"), { target: { value: "Pay" } });
  fireEvent.click(within(sheet).getByRole("combobox", { name: "Type" }));
  fireEvent.click(await screen.findByRole("option", { name: "Salary" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Create field" }));

  await waitFor(() => expect(posts()).toEqual([expect.objectContaining({ label: "Pay", kind: "salary" })]));
});

test("a Select field defaults to a new list named after the field, made on save", async () => {
  const sheet = await openNewSheet();

  fireEvent.change(within(sheet).getByLabelText("Name"), { target: { value: "Stage" } });
  fireEvent.click(within(sheet).getByRole("combobox", { name: "Type" }));
  fireEvent.click(await screen.findByRole("option", { name: "Select" }));

  expect(within(sheet).getByRole("combobox", { name: "List" }).textContent).toBe("New list");
  expect((within(sheet).getByLabelText("List name") as HTMLTextAreaElement).value).toBe("Stage");
  expect(posts()).toEqual([]);
  fireEvent.change(within(sheet).getByLabelText("List name"), { target: { value: "Pipeline steps" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Create field" }));

  await waitFor(() => expect(posts()).toEqual([expect.objectContaining({ label: "Stage", kind: "list", list: { new: "Pipeline steps" } })]));
});

test("choosing an existing list instead makes no new list", async () => {
  const sheet = await openNewSheet();

  fireEvent.change(within(sheet).getByLabelText("Name"), { target: { value: "Stage" } });
  fireEvent.click(within(sheet).getByRole("combobox", { name: "Type" }));
  fireEvent.click(await screen.findByRole("option", { name: "Select" }));
  fireEvent.click(within(sheet).getByRole("combobox", { name: "List" }));
  fireEvent.click(await screen.findByRole("option", { name: "Locations" }));
  expect(within(sheet).queryByLabelText("List name")).toBeNull();
  fireEvent.click(within(sheet).getByRole("button", { name: "Create field" }));

  await waitFor(() => expect(posts()).toEqual([expect.objectContaining({ label: "Stage", kind: "list", list: "locations" })]));
});

test("a Select field can allow multiple from the start", async () => {
  const sheet = await openNewSheet();

  expect(within(sheet).queryByRole("switch", { name: "Allow multiple" })).toBeNull();
  fireEvent.change(within(sheet).getByLabelText("Name"), { target: { value: "Where" } });
  fireEvent.click(within(sheet).getByRole("combobox", { name: "Type" }));
  fireEvent.click(await screen.findByRole("option", { name: "Select" }));
  fireEvent.click(within(sheet).getByRole("combobox", { name: "List" }));
  fireEvent.click(await screen.findByRole("option", { name: "Locations" }));
  fireEvent.click(within(sheet).getByRole("switch", { name: "Allow multiple" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Create field" }));

  await waitFor(() => expect(posts()).toEqual([expect.objectContaining({ kind: "list", list: "locations", several: true })]));
});

test("creating closes the sheet and opens the new field's sheet", async () => {
  const sheet = await openNewSheet();

  fireEvent.change(within(sheet).getByLabelText("Name"), { target: { value: "Source" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Create field" }));

  const field = await screen.findByRole("dialog", { name: "Source" });
  expect(within(field).getByLabelText("Name")).toHaveProperty("value", "Source");
  expect(screen.queryByRole("dialog", { name: "New field" })).toBeNull();
});

test("a Relation field asks what it links to and creates with that target", async () => {
  const sheet = await openNewSheet();

  fireEvent.change(within(sheet).getByLabelText("Name"), { target: { value: "Referrer" } });
  fireEvent.click(within(sheet).getByRole("combobox", { name: "Type" }));
  fireEvent.click(await screen.findByRole("option", { name: "Relation" }));
  expect(within(sheet).getByRole("combobox", { name: "Links to" }).textContent).toBe("Contacts");
  fireEvent.click(within(sheet).getByRole("combobox", { name: "Links to" }));
  expect(await screen.findByRole("option", { name: "Organizations" })).toBeDefined();
  fireEvent.click(screen.getByRole("option", { name: "Contacts" }));
  fireEvent.click(within(sheet).getByRole("switch", { name: "Allow multiple" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Create field" }));

  await waitFor(() => expect(posts()).toEqual([expect.objectContaining({ label: "Referrer", kind: "relation", target: "contacts", several: true })]));
});
