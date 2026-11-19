import { copy, entityTypes, maxCustomFieldLabelLength, optionLists } from "@nextrole/shared";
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
  fireEvent.click(await screen.findByRole("button", { name: copy.fields.newField.title }));
  return screen.findByRole("dialog", { name: copy.fields.newField.title });
}

const posts = () => api.fetch.mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(String(init?.body)));

test("New field opens a sheet asking name and kind, Text picked", async () => {
  const sheet = await openNewSheet();

  expect(within(sheet).getByText(copy.fields.newField.description)).toBeDefined();
  expect(document.activeElement).toBe(within(sheet).getByLabelText(copy.fields.settings.label));
  const type = within(sheet).getByRole("combobox", { name: copy.fields.settings.kind });
  expect(type.textContent).toContain(copy.fields.types.text);
  fireEvent.click(type);
  const options = await screen.findAllByRole("option");
  expect(options.some((option) => option.getAttribute("data-checked") === "true" && option.textContent === copy.fields.types.text)).toBe(true);
  expect(screen.getByRole("option", { name: copy.fields.types.relation })).toBeDefined();
  const names = options.map((option) => option.textContent);
  expect(names.indexOf(copy.fields.types.salary)).toBe(names.indexOf(copy.fields.types.number) + 1);
});

test("a name is required and capped", async () => {
  const sheet = await openNewSheet();

  fireEvent.click(within(sheet).getByRole("button", { name: copy.fields.newField.create }));
  expect(await within(sheet).findByRole("alert")).toBeDefined();
  expect(within(sheet).getByLabelText(copy.fields.settings.label).getAttribute("aria-invalid")).toBe("true");
  expect(posts()).toEqual([]);
  expect(within(sheet).getByLabelText(copy.fields.settings.label).getAttribute("maxlength")).toBe(String(maxCustomFieldLabelLength));
});

test("picking a kind creates that kind", async () => {
  const sheet = await openNewSheet();

  fireEvent.change(within(sheet).getByLabelText(copy.fields.settings.label), { target: { value: "Headcount" } });
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.kind }));
  fireEvent.click(await screen.findByRole("option", { name: copy.fields.types.number }));
  fireEvent.click(within(sheet).getByRole("button", { name: copy.fields.newField.create }));

  await waitFor(() => expect(posts()).toEqual([expect.objectContaining({ label: "Headcount", kind: "number" })]));
});

test("Salary is a type to pick", async () => {
  const sheet = await openNewSheet();

  fireEvent.change(within(sheet).getByLabelText(copy.fields.settings.label), { target: { value: "Pay" } });
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.kind }));
  fireEvent.click(await screen.findByRole("option", { name: copy.fields.types.salary }));
  fireEvent.click(within(sheet).getByRole("button", { name: copy.fields.newField.create }));

  await waitFor(() => expect(posts()).toEqual([expect.objectContaining({ label: "Pay", kind: "salary" })]));
});

test("a Select field defaults to a new list named after the field, made on save", async () => {
  const sheet = await openNewSheet();

  fireEvent.change(within(sheet).getByLabelText(copy.fields.settings.label), { target: { value: "Stage" } });
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.kind }));
  fireEvent.click(await screen.findByRole("option", { name: copy.fields.types.list }));

  expect(within(sheet).getByRole("combobox", { name: copy.fields.settings.list }).textContent).toBe(copy.fields.list.newTitle);
  expect((within(sheet).getByLabelText(copy.fields.list.nameLabel) as HTMLTextAreaElement).value).toBe("Stage");
  expect(posts()).toEqual([]);
  fireEvent.change(within(sheet).getByLabelText(copy.fields.list.nameLabel), { target: { value: "Pipeline steps" } });
  fireEvent.click(within(sheet).getByRole("button", { name: copy.fields.newField.create }));

  await waitFor(() => expect(posts()).toEqual([expect.objectContaining({ label: "Stage", kind: "list", list: { new: "Pipeline steps" } })]));
});

test("choosing an existing list instead makes no new list", async () => {
  const sheet = await openNewSheet();

  fireEvent.change(within(sheet).getByLabelText(copy.fields.settings.label), { target: { value: "Stage" } });
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.kind }));
  fireEvent.click(await screen.findByRole("option", { name: copy.fields.types.list }));
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.list }));
  fireEvent.click(await screen.findByRole("option", { name: copy.terms.location.title.many }));
  expect(within(sheet).queryByLabelText(copy.fields.list.nameLabel)).toBeNull();
  fireEvent.click(within(sheet).getByRole("button", { name: copy.fields.newField.create }));

  await waitFor(() => expect(posts()).toEqual([expect.objectContaining({ label: "Stage", kind: "list", list: "locations" })]));
});

test("a Select field can allow multiple from the start", async () => {
  const sheet = await openNewSheet();

  expect(within(sheet).queryByRole("switch", { name: copy.fields.settings.several })).toBeNull();
  fireEvent.change(within(sheet).getByLabelText(copy.fields.settings.label), { target: { value: "Where" } });
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.kind }));
  fireEvent.click(await screen.findByRole("option", { name: copy.fields.types.list }));
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.list }));
  fireEvent.click(await screen.findByRole("option", { name: copy.terms.location.title.many }));
  fireEvent.click(within(sheet).getByRole("switch", { name: copy.fields.settings.several }));
  fireEvent.click(within(sheet).getByRole("button", { name: copy.fields.newField.create }));

  await waitFor(() => expect(posts()).toEqual([expect.objectContaining({ kind: "list", list: "locations", several: true })]));
});

test("creating closes the sheet and opens the new field's sheet", async () => {
  const sheet = await openNewSheet();

  fireEvent.change(within(sheet).getByLabelText(copy.fields.settings.label), { target: { value: "Source" } });
  fireEvent.click(within(sheet).getByRole("button", { name: copy.fields.newField.create }));

  const field = await screen.findByRole("dialog", { name: "Source" });
  expect(within(field).getByLabelText(copy.fields.settings.label)).toHaveProperty("value", "Source");
  expect(screen.queryByRole("dialog", { name: copy.fields.newField.title })).toBeNull();
});

test("a Relation field asks what it links to and creates with that target", async () => {
  const sheet = await openNewSheet();

  fireEvent.change(within(sheet).getByLabelText(copy.fields.settings.label), { target: { value: "Referrer" } });
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.kind }));
  fireEvent.click(await screen.findByRole("option", { name: copy.fields.types.relation }));
  expect(within(sheet).getByRole("combobox", { name: copy.fields.settings.target }).textContent).toBe(copy.terms.contact.title.many);
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.target }));
  expect(await screen.findByRole("option", { name: copy.terms.organization.title.many })).toBeDefined();
  fireEvent.click(screen.getByRole("option", { name: copy.terms.contact.title.many }));
  fireEvent.click(within(sheet).getByRole("switch", { name: copy.fields.settings.several }));
  fireEvent.click(within(sheet).getByRole("button", { name: copy.fields.newField.create }));

  await waitFor(() => expect(posts()).toEqual([expect.objectContaining({ label: "Referrer", kind: "relation", target: "contacts", several: true })]));
});
