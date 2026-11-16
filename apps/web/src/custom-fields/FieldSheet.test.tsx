import { entityTypes, type FieldDefinition, optionLists } from "@jobtracker/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../api/query-client";
import { optionsNotLoaded } from "../option-lists/api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { UndoProvider } from "../undo/undo";
import { fakeCustomFieldsApi, testCustomField } from "./fake-api";
import { FieldRows } from "./FieldRows";
import { BuiltInFieldSheet, CustomFieldSheet } from "./FieldSheet";

let api: ReturnType<typeof fakeCustomFieldsApi>;
let options: ReturnType<typeof fakeOptionListsApi>;
const organizations = entityTypes[0];

beforeEach(() => {
  options = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  api = fakeCustomFieldsApi(
    [
      { ...testCustomField(0, { entityType: "organizations", label: "Salary range", kind: "text" }), filled: 4 },
      testCustomField(1, { entityType: "organizations", label: "Excitement", kind: "number", min: null, max: null }),
      testCustomField(2, { entityType: "organizations", label: "Notes to self", kind: "text" }),
    ],
    options.fetch,
  );
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => vi.unstubAllGlobals());

function Harness() {
  const [openId, setOpenId] = useState<string | null>(null);
  const [builtIn, setBuiltIn] = useState<FieldDefinition | null>(null);
  return (
    <>
      <FieldRows type={organizations} onOpen={(field) => ("id" in field ? setOpenId(field.id) : setBuiltIn(field))} />
      <CustomFieldSheet type={organizations} fieldId={openId} onClose={() => setOpenId(null)} />
      <BuiltInFieldSheet field={builtIn} onClose={() => setBuiltIn(null)} />
    </>
  );
}

function renderHarness() {
  const router = createRouter({ routeTree: createRootRoute({ component: Harness }), history: createMemoryHistory() });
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

async function openSheet(name: string) {
  renderHarness();
  fireEvent.click(await screen.findByRole("button", { name }));
  return screen.findByRole("dialog");
}

const patches = () => api.fetch.mock.calls.filter(([, init]) => init?.method === "PATCH").map(([, init]) => JSON.parse(String(init?.body)));

test("a custom row opens a sheet with name, type and the filled count", async () => {
  const sheet = await openSheet("Salary range");

  expect(within(sheet).getByLabelText("Name")).toHaveProperty("value", "Salary range");
  expect(within(sheet).getByRole("combobox", { name: "Type" }).textContent).toContain("Text");
  expect(within(sheet).getByText(/\b4\b/)).toBeDefined();
});

test("opening a field leaves focus off Name, so a phone keyboard stays down", async () => {
  const sheet = await openSheet("Salary range");

  expect(document.activeElement).not.toBe(within(sheet).getByLabelText("Name"));
  expect(sheet.contains(document.activeElement)).toBe(true);
});

test("a built-in row opens a read-only sheet with no edit controls", async () => {
  const sheet = await openSheet("Name");

  expect(within(sheet).getByText(/Built-in/)).toBeDefined();
  expect(within(sheet).getByText("Text")).toBeDefined();
  expect(within(sheet).queryByRole("textbox")).toBeNull();
  expect(within(sheet).queryByRole("combobox")).toBeNull();
  expect(within(sheet).queryByRole("switch")).toBeNull();
  expect(within(sheet).queryByRole("button", { name: "Delete field" })).toBeNull();
  expect(within(sheet).queryByRole("link")).toBeNull();
});

test("a built-in select field's List row opens its list page", async () => {
  const sheet = await openSheet("Kind");

  expect(within(sheet).getByText("Select")).toBeDefined();
  expect(within(sheet).getByRole("link", { name: /Organization kinds/ }).getAttribute("href")).toBe("/fields/lists/organization-kinds");
});

test("a rename saves and the row follows", async () => {
  const sheet = await openSheet("Salary range");

  const name = within(sheet).getByLabelText("Name");
  fireEvent.change(name, { target: { value: "Pay" } });
  fireEvent.blur(name);

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ label: "Pay" })]));
  expect(await screen.findByRole("button", { name: "Pay", hidden: true })).toBeDefined();
});

test("a number field's Min saves from the sheet", async () => {
  const sheet = await openSheet("Excitement");

  const min = within(sheet).getByLabelText("Min");
  fireEvent.change(min, { target: { value: "2" } });
  fireEvent.blur(min);

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ min: 2 })]));
});

test("the Show in table switch saves at once", async () => {
  const sheet = await openSheet("Salary range");

  fireEvent.click(within(sheet).getByRole("switch", { name: "Show in table" }));

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ showInTable: true })]));
});

test("deleting a field with values asks first, then closes the sheet and offers Undo", async () => {
  const sheet = await openSheet("Salary range");

  fireEvent.click(within(sheet).getByRole("button", { name: "Delete field" }));
  const confirm = await screen.findByRole("alertdialog", { name: /Salary range/ });
  expect(confirm.textContent).toMatch(/\b4\b/);
  fireEvent.click(within(confirm).getByRole("button", { name: "Delete" }));

  const toast = (await screen.findByText(/^Field “Salary range”.* deleted/)).closest("li") as HTMLElement;
  fireEvent.click(within(toast).getByRole("button", { name: "Undo" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(api.fetch.mock.calls.some(([url]) => /\/api\/changes\/.+\/undo/.test(String(url)))).toBe(true));
});

test("a delete that fails says so, though the sheet has closed", async () => {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    init?.method === "DELETE" ? Response.json({ message: "The app is busy. Try again in a moment." }, { status: 503 }) : api.fetch(url, init),
  );
  const sheet = await openSheet("Notes to self");

  fireEvent.click(within(sheet).getByRole("button", { name: "Delete field" }));

  expect(await screen.findByText("The app is busy. Try again in a moment.")).toBeDefined();
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("an unused field is deleted without asking", async () => {
  const sheet = await openSheet("Notes to self");

  fireEvent.click(within(sheet).getByRole("button", { name: "Delete field" }));

  await screen.findByText(/^Field “Notes to self”.* deleted/);
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

const salary = { id: "r1", title: "Acme", value: "about 100k" };

async function confirmButton(name: string) {
  const button = await screen.findByRole("button", { name });
  await waitFor(() => expect(button).toHaveProperty("disabled", false));
  return button;
}

async function pickType(sheet: HTMLElement, name: string) {
  fireEvent.click(within(sheet).getByRole("combobox", { name: "Type" }));
  fireEvent.click(await screen.findByRole("option", { name }));
}

test("pressing Type lists the types, marks the current one, and a pick that clears values opens the preview that Back leaves", async () => {
  api.losses = (patch) => (patch.kind === "number" ? [salary] : []);
  const sheet = await openSheet("Salary range");

  fireEvent.click(within(sheet).getByRole("combobox", { name: "Type" }));
  expect(await screen.findByRole("option", { name: "Text" })).toHaveProperty("dataset.checked", "true");
  expect(screen.getByRole("option", { name: "Relation" })).toBeDefined();
  expect(screen.queryByRole("button", { name: /change/i })).toBeNull();

  fireEvent.click(screen.getByRole("option", { name: "Number" }));
  expect(await screen.findByRole("heading", { name: "Change type" })).toBeDefined();
  expect(patches()).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(await screen.findByRole("heading", { name: "Salary range" })).toBeDefined();
  expect(within(sheet).getByLabelText("Name")).toBeDefined();
  expect(patches()).toEqual([]);
});

test("a type change previews the values it would clear, saves on confirm and offers Undo", async () => {
  api.losses = (patch) => (patch.kind === "number" ? [salary, { id: "r2", title: "Globex", value: "ask later" }] : []);
  const sheet = await openSheet("Salary range");

  await pickType(sheet, "Number");

  const lost = await screen.findByRole("list", { name: "Values to clear" });
  expect(within(lost).getAllByRole("listitem")).toHaveLength(2);
  expect(within(lost).getByText("Acme")).toBeDefined();
  expect(patches()).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "Change and clear 2" }));
  await waitFor(() =>
    expect(patches()).toEqual([{ kind: "number", lost: [salary, { id: "r2", title: "Globex", value: "ask later" }], timeZone: expect.any(String) }]),
  );
  expect(await screen.findByRole("button", { name: "Undo" })).toBeDefined();
  await waitFor(() => expect(within(screen.getByRole("dialog")).getByRole("combobox", { name: "Type" }).textContent).toContain("Number"));
});

test("a preview that fails offers Retry, and the change can go ahead once it works", async () => {
  api.losses = () => [salary];
  let fail = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    fail && url.endsWith("/preview") ? Response.json({ message: "The server is busy." }, { status: 500 }) : api.fetch(url, init),
  );
  const sheet = await openSheet("Salary range");
  await pickType(sheet, "Number");

  const alert = await screen.findByRole("alert");
  fail = false;
  fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));

  expect(await screen.findByRole("button", { name: "Change and clear 1" })).toHaveProperty("disabled", false);
});

test("a type change that loses nothing saves at once, names the new type and offers Undo", async () => {
  const sheet = await openSheet("Salary range");

  await pickType(sheet, "Long text");

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ kind: "longText" })]));
  await screen.findByText(/^“Salary range” .*Long text/);
  expect(await screen.findByRole("button", { name: "Undo" })).toBeDefined();
  expect(screen.queryByRole("heading", { name: "Change type" })).toBeNull();
});

test("a plain switch saves without a toast", async () => {
  const sheet = await openSheet("Salary range");

  fireEvent.click(within(sheet).getByRole("switch", { name: "Show in table" }));

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ showInTable: true })]));
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
});

test("a Min above Max shows the refusal under Min", async () => {
  api.refuse = { status: 400, message: "Max can't be below Min." };
  const sheet = await openSheet("Excitement");

  const min = within(sheet).getByLabelText("Min");
  fireEvent.change(min, { target: { value: "20" } });
  fireEvent.blur(min);

  const alert = await within(sheet).findByRole("alert");
  expect(min.closest("[data-slot=inline-field]")?.contains(alert)).toBe(true);
});

test("a change to Select defaults to a new list named after the field and says the values become options", async () => {
  const sheet = await openSheet("Salary range");

  await pickType(sheet, "Select");

  expect(screen.getByRole("combobox", { name: "List" }).textContent).toBe("New list (Salary range)");
  expect(await screen.findByText("Its values become options.")).toBeDefined();
  fireEvent.click(await confirmButton("Change type"));
  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ kind: "list", list: { new: "Salary range" }, several: false })]));
});

test("the new list's name is editable, and picking an existing list makes no new list", async () => {
  const sheet = await openSheet("Salary range");
  await pickType(sheet, "Select");

  fireEvent.change(await screen.findByLabelText("List name"), { target: { value: "Pay bands" } });
  expect(screen.getByRole("combobox", { name: "List" }).textContent).toBe("New list (Pay bands)");

  fireEvent.click(screen.getByRole("combobox", { name: "List" }));
  fireEvent.click(await screen.findByRole("option", { name: "Locations" }));
  expect(screen.queryByLabelText("List name")).toBeNull();
  expect(screen.queryByText("Its values become options.")).toBeNull();
  fireEvent.click(await confirmButton("Change type"));
  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ kind: "list", list: "locations" })]));
});

const workMode = () => testCustomField(3, { entityType: "organizations", label: "Work mode", kind: "list", list: "locations", several: false });

test("pressing List offers a New list row that names the list after the field", async () => {
  api.definitions = [...api.definitions, workMode()];
  const sheet = await openSheet("Work mode");

  fireEvent.click(within(sheet).getByRole("combobox", { name: "List" }));
  fireEvent.click(await screen.findByRole("option", { name: "New list" }));

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ list: { new: "Work mode" } })]));
});

test("Edit list pushes the list editor inside the sheet, and Back returns to the field", async () => {
  api.definitions = [...api.definitions, workMode()];
  const sheet = await openSheet("Work mode");

  fireEvent.click(within(sheet).getByRole("combobox", { name: "List" }));
  fireEvent.click(await screen.findByRole("button", { name: "Edit list" }));

  expect(await screen.findByRole("heading", { name: "Locations" })).toBeDefined();
  expect(screen.queryByRole("link", { name: "Edit list" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(await screen.findByRole("heading", { name: "Work mode" })).toBeDefined();
});

test("a user list shows its name, not its id, in the type text and the undo toast", async () => {
  const sources = { id: testId(500), title: "Sources" };
  options.userLists.push(sources);
  api.definitions = [...api.definitions, { ...workMode(), filled: 2 } as typeof api.definitions[number]];
  api.losses = (patch) => (patch.list === sources.id ? [salary] : []);
  const sheet = await openSheet("Work mode");

  fireEvent.click(within(sheet).getByRole("combobox", { name: "List" }));
  fireEvent.click(await screen.findByRole("option", { name: "Sources" }));
  fireEvent.click(await confirmButton("Change and clear 1"));

  await screen.findByText(/^“Work mode”: List .*“Sources”/);
  expect((await screen.findAllByText("Select: Sources")).length).toBeGreaterThan(0);
});

test("when the user's lists fail to load, a field on one says so in its row and List, which offers Retry", async () => {
  const sources = { id: testId(500), title: "Sources" };
  options.userLists.push(sources);
  api.definitions = [...api.definitions, { ...workMode(), list: sources.id, filled: 2 } as typeof api.definitions[number]];
  let fail = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    fail && url === "/api/option-lists" ? Response.json({ message: "Something went wrong. Try again." }, { status: 500 }) : api.fetch(url, init),
  );
  const sheet = await openSheet("Work mode");

  expect(await screen.findAllByText(`Select: ${optionsNotLoaded}`)).not.toHaveLength(0);
  const list = within(sheet).getByRole("combobox", { name: "List" });
  expect(list.textContent).toBe(optionsNotLoaded);
  fireEvent.click(list);
  expect(await screen.findByRole("alert")).toBeDefined();

  fail = false;
  fireEvent.click(await screen.findByRole("option", { name: "Retry" }));
  expect(await screen.findByRole("option", { name: "Sources" })).toBeDefined();
});

test("a refused type change that clears nothing shows the server's message at Type", async () => {
  api.refuse = { status: 409, message: "The field changed since the page was loaded. Reload and try again." };
  const sheet = await openSheet("Salary range");
  await pickType(sheet, "Long text");

  expect((await within(sheet).findAllByRole("alert")).map((alert) => alert.textContent)).toContain(api.refuse.message);
  expect(screen.queryByRole("heading", { name: "Change type" })).toBeNull();
});

test("a refused save shows the server's message and keeps the view", async () => {
  api.refuse = { status: 409, message: "The field changed since the page was loaded. Reload and try again." };
  api.losses = () => [salary];
  const sheet = await openSheet("Salary range");
  await pickType(sheet, "Long text");

  fireEvent.click(await confirmButton("Change and clear 1"));

  expect((await screen.findAllByRole("alert")).map((alert) => alert.textContent)).toContain(api.refuse.message);
  expect(screen.getByRole("heading", { name: "Change type" })).toBeDefined();
});

const excitementFilled = (filled: number) => {
  api.definitions = api.definitions.map((field) => (field.label === "Excitement" ? { ...field, filled } : field));
};
const minFive = (patch: Record<string, unknown>) => (patch.min === 5 ? [{ id: "r3", title: "Initech", value: "2" }] : []);

test("Cancel in the outcomes view of a type change puts focus back on Type", async () => {
  api.losses = (patch) => (patch.kind === "number" ? [salary] : []);
  const sheet = await openSheet("Salary range");
  const type = within(sheet).getByRole("combobox", { name: "Type" });

  fireEvent.click(type);
  fireEvent.click(await screen.findByRole("option", { name: "Number" }));
  expect(await screen.findByRole("heading", { name: "Change type" })).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  await waitFor(() => expect(document.activeElement).toBe(type));
});

test("a setting that would clear values goes through the outcomes view, and Cancel saves nothing", async () => {
  api.losses = minFive;
  excitementFilled(3);
  const sheet = await openSheet("Excitement");

  const min = within(sheet).getByLabelText("Min");
  fireEvent.change(min, { target: { value: "5" } });
  fireEvent.blur(min);

  expect(await screen.findByRole("heading", { name: "Change Excitement" })).toBeDefined();
  expect(await screen.findByRole("list", { name: "Values to clear" })).toBeDefined();
  expect(patches()).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(await screen.findByLabelText("Min")).toHaveProperty("value", "");
  expect(patches()).toEqual([]);
});

test("a setting is previewed even when the cached count says nothing is filled", async () => {
  api.losses = minFive;
  const sheet = await openSheet("Excitement");

  const min = within(sheet).getByLabelText("Min");
  fireEvent.change(min, { target: { value: "5" } });
  fireEvent.blur(min);

  expect(await screen.findByRole("heading", { name: "Change Excitement" })).toBeDefined();
  expect(patches()).toEqual([]);
});

test("confirming a setting that clears values saves it and offers Undo", async () => {
  api.losses = minFive;
  excitementFilled(3);
  const sheet = await openSheet("Excitement");

  const min = within(sheet).getByLabelText("Min");
  fireEvent.change(min, { target: { value: "5" } });
  fireEvent.blur(min);
  fireEvent.click(await screen.findByRole("button", { name: "Change and clear 1" }));

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ min: 5 })]));
  expect(await screen.findByRole("button", { name: "Undo" })).toBeDefined();
  expect(await screen.findByLabelText("Min")).toHaveProperty("value", "5");
});

test("a setting that clears nothing saves without the view or an Undo toast", async () => {
  excitementFilled(3);
  const sheet = await openSheet("Excitement");

  const max = within(sheet).getByLabelText("Max");
  fireEvent.change(max, { target: { value: "10" } });
  fireEvent.blur(max);

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ max: 10 })]));
  expect(screen.queryByRole("heading", { name: "Change Excitement" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
});

test("a Relation field shows what it links to, and changing it previews the links it clears", async () => {
  api.definitions = [...api.definitions, testCustomField(3, { entityType: "organizations", label: "Referrer", kind: "relation", target: "contacts", several: false })];
  api.losses = (patch) => (patch.target === "organizations" ? [{ id: "r1", title: "Acme", value: "Ada" }] : []);
  const sheet = await openSheet("Referrer");

  expect(within(sheet).getByRole("combobox", { name: "Links to" }).textContent).toBe("Contacts");
  expect(within(sheet).getByRole("switch", { name: "Allow multiple" })).toBeDefined();

  fireEvent.click(within(sheet).getByRole("combobox", { name: "Links to" }));
  fireEvent.click(await screen.findByRole("option", { name: "Organizations" }));

  expect(await screen.findByRole("list", { name: "Values to clear" })).toBeDefined();
  expect(patches()).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Change and clear 1" }));
  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ target: "organizations" })]));
  expect(await screen.findByText(/^“Referrer”: Links to .*Organizations/)).toBeDefined();
});

test("picking Relation as the type asks what it links to before saving", async () => {
  const sheet = await openSheet("Salary range");

  await pickType(sheet, "Relation");

  expect(await screen.findByRole("heading", { name: "Change type" })).toBeDefined();
  expect(screen.getByRole("combobox", { name: "Links to" }).textContent).toBe("Contacts");
  expect(patches()).toEqual([]);
  fireEvent.click(await screen.findByRole("button", { name: "Change type" }));
  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ kind: "relation", target: "contacts", several: false })]));
});
