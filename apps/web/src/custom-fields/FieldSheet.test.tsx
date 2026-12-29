import { changeToast, copy, type EntityType, entityTypes, type FieldDefinition, type Option, optionLists, taskType } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../api/query-client";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { UndoProvider } from "../undo/undo";
import { fieldPath } from "../option-lists/paths";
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

function Harness({ type }: { type: EntityType }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [builtIn, setBuiltIn] = useState<FieldDefinition | null>(null);
  return (
    <main tabIndex={-1}>
      <FieldRows type={type} onOpen={(field) => ("id" in field ? setOpenId(field.id) : setBuiltIn(field))} />
      <CustomFieldSheet type={type} fieldId={openId} onClose={() => setOpenId(null)} />
      <BuiltInFieldSheet field={builtIn} onClose={() => setBuiltIn(null)} />
    </main>
  );
}

function renderHarness(type: EntityType = organizations, at = "/") {
  const root = createRootRoute({ component: () => <Harness type={type} /> });
  const router = createRouter({ routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: "$" })]), history: createMemoryHistory({ initialEntries: [at] }) });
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

async function openSheet(name: string, type?: EntityType, at?: string) {
  renderHarness(type, at);
  fireEvent.click(await screen.findByRole("button", { name }));
  return screen.findByRole("dialog");
}

const patches = () => api.fetch.mock.calls.filter(([, init]) => init?.method === "PATCH").map(([, init]) => JSON.parse(String(init?.body)));

test("a custom row opens a sheet with name, type and the filled count, with focus off Name so a phone keyboard stays down", async () => {
  const sheet = await openSheet("Salary range");

  expect(within(sheet).getByLabelText(copy.fields.settings.label)).toHaveProperty("value", "Salary range");
  expect(within(sheet).getByRole("combobox", { name: copy.fields.settings.kind }).textContent).toContain(copy.fields.types.text);
  expect(within(sheet).getByText(/\b4\b/)).toBeDefined();
  expect(within(sheet).getByText(copy.fields.sheet.description(organizations.labels))).toBeDefined();
  expect(within(sheet).getByText(copy.fields.settingDescriptions.showInTable)).toBeDefined();
  expect(document.activeElement).not.toBe(within(sheet).getByLabelText(copy.fields.settings.label));
  expect(sheet.contains(document.activeElement)).toBe(true);
});

test("a built-in row opens a read-only sheet with no edit controls", async () => {
  const sheet = await openSheet(copy.records.fields.name);

  expect(within(sheet).getByRole("img", { name: copy.fields.sheet.builtInField })).toBeDefined();
  expect(within(sheet).getByText(copy.fields.sheet.builtInDescription)).toBeDefined();
  expect(within(sheet).getByText(copy.fields.types.text)).toBeDefined();
  expect(within(sheet).queryByRole("textbox")).toBeNull();
  expect(within(sheet).queryByRole("combobox")).toBeNull();
  expect(within(sheet).queryByRole("switch")).toBeNull();
  expect(within(sheet).queryByRole("button", { name: copy.fields.sheet.deleteButton })).toBeNull();
  expect(within(sheet).queryByRole("link")).toBeNull();
});

test("a built-in List field's List row opens its list page", async () => {
  const sheet = await openSheet(copy.terms.kind.title.one);

  const typeRow = within(sheet).getByText(copy.fields.settings.kind).closest("[data-setting-row]") as HTMLElement;
  expect(within(typeRow).getByText(copy.fields.types.list)).toBeDefined();
  expect(
    within(sheet)
      .getByRole("link", { name: new RegExp(copy.terms.organizationKind.title.many) })
      .getAttribute("href"),
  ).toBe("/fields/lists/organization-kinds");
});

test("a rename saves and the row follows", async () => {
  const sheet = await openSheet("Salary range");

  const name = within(sheet).getByLabelText(copy.fields.settings.label);
  fireEvent.change(name, { target: { value: "Pay" } });
  fireEvent.blur(name);

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ label: "Pay" })]));
  expect(await screen.findByRole("button", { name: "Pay", hidden: true })).toBeDefined();
});

test("the Show in table switch saves at once, without a toast", async () => {
  const sheet = await openSheet("Salary range");

  fireEvent.click(within(sheet).getByRole("switch", { name: copy.fields.settings.showInTable }));

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ showInTable: true })]));
  expect(screen.queryByRole("button", { name: copy.common.undo })).toBeNull();
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
});

test("the Show on Cards switch sits right under Show in Table and saves at once, without a toast", async () => {
  const sheet = await openSheet("Salary range");

  const inTable = within(sheet).getByRole("switch", { name: copy.fields.settings.showInTable });
  const onCards = within(sheet).getByRole("switch", { name: copy.fields.settings.showOnCards });
  expect(within(sheet).getAllByRole("switch").slice(-2)).toEqual([inTable, onCards]);
  expect(within(sheet).getByText(copy.fields.settingDescriptions.showOnCards)).toBeDefined();
  fireEvent.click(onCards);

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ showOnCards: true })]));
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
  const row = screen.getByRole("button", { name: "Salary range", hidden: true }).closest("li") as HTMLElement;
  expect(await within(row).findByRole("img", { name: copy.fields.rows.shownOnCards, hidden: true })).toBeDefined();
});

test("a date field has a Show on Calendar switch that saves at once, without a toast; other kinds have none", async () => {
  api.definitions = [...api.definitions, testCustomField(3, { entityType: "organizations", label: "Founded", kind: "date", time: false })];
  const sheet = await openSheet("Founded");

  const onCalendar = within(sheet).getByRole("switch", { name: copy.fields.settings.showOnCalendar });
  expect(within(sheet).getByText(copy.fields.settingDescriptions.showOnCalendar)).toBeDefined();
  fireEvent.click(onCalendar);

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ showOnCalendar: true })]));
  await waitFor(() => expect(onCalendar.getAttribute("aria-checked")).toBe("true"));
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
});

test("a field that is not a date has no Show on Calendar switch", async () => {
  const sheet = await openSheet("Salary range");

  expect(within(sheet).getByRole("switch", { name: copy.fields.settings.showOnCards })).toBeDefined();
  expect(within(sheet).queryByRole("switch", { name: copy.fields.settings.showOnCalendar })).toBeNull();
});

test("Show on Cards is left out where the field can never be a card line: the only field a board can be grouped by", async () => {
  vi.stubGlobal("fetch", fakeCustomFieldsApi([testCustomField(0, { entityType: "organizations", label: "Tier", kind: "list", list: "locations", several: false })], options.fetch).fetch);
  const lone = { ...organizations, fields: organizations.fields.filter((field) => field.kind !== "singleOption") };
  const router = createRouter({ routeTree: createRootRoute({ component: () => <CustomFieldSheet type={lone} fieldId={testId(900)} onClose={() => {}} /> }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );

  expect(await screen.findByRole("switch", { name: copy.fields.settings.showInTable })).toBeDefined();
  expect(screen.queryByRole("switch", { name: copy.fields.settings.showOnCards })).toBeNull();
});

test("a field sheet opened before the fields load waits for them, never saying the field was deleted", async () => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.stubGlobal("fetch", async (url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url).includes("/api/custom-fields") && (init?.method ?? "GET") === "GET") await held;
    return api.fetch(String(url), init);
  });
  const router = createRouter({ routeTree: createRootRoute({ component: () => <CustomFieldSheet type={organizations} fieldId={testId(900)} onClose={() => {}} /> }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );

  expect(await screen.findByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  expect(screen.queryByText(copy.fields.sheet.gone)).toBeNull();
  release();
  expect(await screen.findByRole("switch", { name: copy.fields.settings.showInTable })).toBeDefined();
  expect(screen.queryByText(copy.fields.sheet.gone)).toBeNull();
});

test("deleting a field with values does not ask, since Undo brings back the field and its values: it closes the sheet and offers Undo", async () => {
  const sheet = await openSheet("Salary range");

  fireEvent.click(within(sheet).getByRole("button", { name: copy.fields.sheet.deleteButton }));

  expect(screen.queryByRole("alertdialog")).toBeNull();
  const toast = (await screen.findByText(changeToast({ kind: "deleted", thing: copy.terms.field }) as string)).closest("li") as HTMLElement;
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(api.fetch.mock.calls.some(([url]) => /\/api\/changes\/.+\/undo/.test(String(url)))).toBe(true));
});

test("after a delete focus goes to the row that took the deleted one's place, else the one before it", async () => {
  const sheet = await openSheet("Excitement");
  fireEvent.click(within(sheet).getByRole("button", { name: copy.fields.sheet.deleteButton }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Excitement" })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Notes to self" })));

  fireEvent.click(screen.getByRole("button", { name: "Notes to self" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: copy.fields.sheet.deleteButton }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Notes to self" })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Salary range" })));
});

async function finishClosing() {
  await waitFor(() => expect(document.querySelector("[role=dialog][data-state=closed]")).not.toBeNull());
  const sheet = document.querySelector("[role=dialog][data-state=closed]") as HTMLElement;
  const end = Object.assign(new Event("animationend", { bubbles: true }), { animationName: getComputedStyle(sheet).animationName });
  act(() => {
    sheet.dispatchEvent(end);
  });
}

async function deleteWhileSheetCloses(name: string) {
  const sheet = await openSheet(name);
  fireEvent.click(within(sheet).getByRole("button", { name: copy.fields.sheet.deleteButton }));
  await waitFor(() => expect(screen.queryByRole("button", { name, hidden: true })).toBeNull());
  expect(sheet.contains(document.activeElement)).toBe(true);
}

test("on a phone the sheet hands focus back after the delete answered, and focus still goes to the row in the deleted one's place", async () => {
  const width = window.innerWidth;
  window.innerWidth = 412;
  try {
    await deleteWhileSheetCloses("Excitement");
    await finishClosing();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Notes to self" })));
  } finally {
    window.innerWidth = width;
  }
});

test("the wait for the sheet's focus hand-back ends after a second, and with the rows", async () => {
  const width = window.innerWidth;
  window.innerWidth = 412;
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout"] });
  try {
    await deleteWhileSheetCloses("Excitement");
    act(() => vi.advanceTimersByTime(1000));
    await finishClosing();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(document.querySelector("main"));

    cleanup();
    const added = vi.spyOn(document, "addEventListener");
    const removed = vi.spyOn(document, "removeEventListener");
    await deleteWhileSheetCloses("Notes to self");
    const wait = added.mock.calls.find(([type, , options]) => type === "focusin" && typeof options === "object" && options.once)?.[1];
    expect(wait).toBeDefined();
    cleanup();
    expect(removed.mock.calls.some(([type, listener]) => type === "focusin" && listener === wait)).toBe(true);
  } finally {
    vi.useRealTimers();
    window.innerWidth = width;
  }
});

test("a delete that fails says so, though the sheet has closed", async () => {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (init?.method === "DELETE" ? Response.json({ message: copy.common.serverDownError }, { status: 503 }) : api.fetch(url, init)));
  const sheet = await openSheet("Notes to self");

  fireEvent.click(within(sheet).getByRole("button", { name: copy.fields.sheet.deleteButton }));

  expect(await screen.findByText(`${copy.fields.deleteError("Notes to self")} ${copy.common.shortReason.serverDown}`)).toBeDefined();
  expect(screen.queryByRole("dialog")).toBeNull();
});

const changeHeading = new RegExp(`^${copy.fields.sheet.changeTitle("").slice(0, -1)}`);
const salary = { id: "r1", title: "Acme", value: "about 100k" };

const reads = (path: string) => api.fetch.mock.calls.filter(([url]) => url === path).length;
const countReads = () => reads("/api/custom-fields/filled?entityType=organizations");

test("a rename reads the fields again but not their filled counts, and a type change reads the counts too", async () => {
  const sheet = await openSheet("Salary range");
  await within(sheet).findByText(copy.fields.sheet.filled(4));
  const before = countReads();

  const name = within(sheet).getByLabelText(copy.fields.settings.label);
  fireEvent.change(name, { target: { value: "Pay" } });
  fireEvent.blur(name);
  await waitFor(() => expect(reads("/api/custom-fields?entityType=organizations")).toBe(2));
  expect(countReads()).toBe(before);

  await pickType(sheet, copy.fields.types.longText);
  await waitFor(() => expect(countReads()).toBe(before + 1));
});

async function confirmButton(name: string) {
  const button = await screen.findByRole("button", { name });
  await waitFor(() => expect(button).toHaveProperty("disabled", false));
  return button;
}

async function pickType(sheet: HTMLElement, name: string) {
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.kind }));
  fireEvent.click(await screen.findByRole("option", { name }));
}

test("pressing Type lists the types, marks the current one, and a pick that clears values opens the preview; Back leaves it, Cancel puts focus back on Type", async () => {
  api.losses = (patch) => (patch.kind === "number" ? [salary] : []);
  const sheet = await openSheet("Salary range");
  const type = within(sheet).getByRole("combobox", { name: copy.fields.settings.kind });

  fireEvent.click(type);
  expect(await screen.findByRole("option", { name: copy.fields.types.text })).toHaveProperty("ariaChecked", "true");
  expect(screen.getByRole("option", { name: copy.fields.types.relation })).toBeDefined();
  expect(screen.queryByRole("button", { name: new RegExp(`${copy.fields.convert.changeTypeLabel}|${copy.fields.convert.changeAndClear}`, "i") })).toBeNull();

  fireEvent.click(screen.getByRole("option", { name: copy.fields.types.number }));
  expect(await screen.findByRole("heading", { name: changeHeading })).toBeDefined();
  expect(patches()).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));
  expect(await screen.findByRole("heading", { name: "Salary range" })).toBeDefined();
  expect(within(sheet).getByLabelText(copy.fields.settings.label)).toBeDefined();

  await pickType(sheet, copy.fields.types.number);
  expect(await screen.findByRole("heading", { name: changeHeading })).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: copy.common.cancel }));
  await waitFor(() => expect(document.activeElement).toBe(within(sheet).getByRole("combobox", { name: copy.fields.settings.kind })));
  expect(patches()).toEqual([]);
});

test("a type change previews the values it would clear, saves on confirm and offers Undo", async () => {
  api.losses = (patch) => (patch.kind === "number" ? [salary, { id: "r2", title: "Globex", value: "ask later" }] : []);
  const sheet = await openSheet("Salary range");

  await pickType(sheet, copy.fields.types.number);

  const lost = await screen.findByRole("list", { name: copy.fields.convert.clearedLabel });
  expect(within(lost).getAllByRole("listitem")).toHaveLength(2);
  expect(within(lost).getByText("Acme")).toBeDefined();
  expect(screen.getByText(copy.fields.convert.clearedTitle(2))).toBeDefined();
  expect(patches()).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: copy.fields.convert.changeAndClear }));
  await waitFor(() => expect(patches()).toEqual([{ kind: "number", lost: [salary, { id: "r2", title: "Globex", value: "ask later" }], timeZone: expect.any(String) }]));
  expect(await screen.findByRole("button", { name: copy.common.undo })).toBeDefined();
  await waitFor(() => expect(within(screen.getByRole("dialog")).getByRole("combobox", { name: copy.fields.settings.kind }).textContent).toContain(copy.fields.types.number));
});

test("a preview that fails offers Retry, and the change can go ahead once it works", async () => {
  api.losses = () => [salary];
  let fail = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (fail && url.endsWith("/preview") ? Response.json({ message: "The server is busy." }, { status: 500 }) : api.fetch(url, init)));
  const sheet = await openSheet("Salary range");
  await pickType(sheet, copy.fields.types.number);

  const alert = await screen.findByRole("alert");
  fail = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));

  expect(await screen.findByRole("button", { name: copy.fields.convert.changeAndClear })).toHaveProperty("disabled", false);
});

test("a type change that loses nothing saves at once, names the new type and offers Undo", async () => {
  const sheet = await openSheet("Salary range");

  await pickType(sheet, copy.fields.types.longText);

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ kind: "longText" })]));
  await screen.findByText(changeToast({ kind: "changed", thing: copy.terms.field }) as string);
  expect(await screen.findByRole("button", { name: copy.common.undo })).toBeDefined();
  expect(screen.queryByRole("heading", { name: changeHeading })).toBeNull();
});

test("a Min above Max shows the refusal under Min", async () => {
  api.refuse = { status: 400, message: "Max can't be below Min." };
  const sheet = await openSheet("Excitement");

  const min = within(sheet).getByLabelText(copy.fields.settings.min);
  fireEvent.change(min, { target: { value: "20" } });
  fireEvent.blur(min);

  const alert = await within(sheet).findByRole("alert");
  expect(min.closest("[data-setting-row]")?.contains(alert)).toBe(true);
});

test("a change to Select defaults to a new list named after the field and says the values become options", async () => {
  const sheet = await openSheet("Salary range");

  await pickType(sheet, copy.fields.types.list);

  expect(screen.getByRole("combobox", { name: copy.fields.settings.list }).textContent).toBe(copy.fields.list.newTitle);
  expect((screen.getByLabelText(copy.fields.list.nameLabel) as HTMLTextAreaElement).value).toBe("Salary range");
  expect(await screen.findByText(copy.fields.convert.becomeOptions)).toBeDefined();
  fireEvent.click(await confirmButton(copy.fields.convert.changeTypeLabel));
  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ kind: "list", list: { new: "Salary range" }, several: false })]));
});

test("a change to Select while the filled counts fail says so with Retry, not that nothing will be lost", async () => {
  const fetch = api.fetch.getMockImplementation();
  let fail = true;
  api.fetch.mockImplementation(async (url: string, init?: RequestInit) =>
    url.startsWith("/api/custom-fields/filled") && fail ? Response.json({ message: "Nope." }, { status: 400 }) : (fetch?.(url, init) as Promise<Response>),
  );
  const sheet = await openSheet("Salary range");

  await pickType(sheet, copy.fields.types.list);

  const view = await screen.findByRole("heading", { name: changeHeading });
  const body = view.closest("[role=dialog]") as HTMLElement;
  const alert = await within(body).findByRole("alert");
  expect(within(body).queryByText(copy.fields.convert.nothingLost)).toBeNull();
  fail = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await within(body).findByText(copy.fields.convert.becomeOptions)).toBeDefined();
});

test("the new list's name is editable, and picking an existing list makes no new list", async () => {
  const sheet = await openSheet("Salary range");
  await pickType(sheet, copy.fields.types.list);

  fireEvent.change(await screen.findByLabelText(copy.fields.list.nameLabel), { target: { value: "Pay bands" } });
  expect((screen.getByLabelText(copy.fields.list.nameLabel) as HTMLTextAreaElement).value).toBe("Pay bands");

  fireEvent.click(screen.getByRole("combobox", { name: copy.fields.settings.list }));
  fireEvent.click(await screen.findByRole("option", { name: copy.terms.location.title.many }));
  expect(screen.queryByLabelText(copy.fields.list.nameLabel)).toBeNull();
  expect(screen.queryByText(copy.fields.convert.becomeOptions)).toBeNull();
  fireEvent.click(await confirmButton(copy.fields.convert.changeTypeLabel));
  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ kind: "list", list: "locations" })]));
});

const workMode = () => testCustomField(3, { entityType: "organizations", label: "Work mode", kind: "list", list: "locations", several: false });

test("Edit list pushes the list editor inside the sheet, and Back returns to the field", async () => {
  api.definitions = [...api.definitions, workMode()];
  const sheet = await openSheet("Work mode");

  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.list }));
  fireEvent.click(await screen.findByRole("button", { name: copy.fields.list.editFooter }));

  expect(await screen.findByRole("heading", { name: copy.terms.location.title.many })).toBeDefined();
  expect(screen.queryByRole("link", { name: copy.fields.list.editFooter })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));
  expect(await screen.findByRole("heading", { name: "Work mode" })).toBeDefined();
});

test("a user list shows its name, not its id, in the type text and the undo toast", async () => {
  const sources = { id: testId(500), title: "Sources", colored: false };
  options.userLists.push(sources);
  api.definitions = [...api.definitions, { ...workMode(), filled: 2 } as (typeof api.definitions)[number]];
  api.losses = (patch) => (patch.list === sources.id ? [salary] : []);
  const sheet = await openSheet("Work mode");

  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.list }));
  fireEvent.click(await screen.findByRole("option", { name: "Sources" }));
  fireEvent.click(await confirmButton(copy.fields.convert.changeAndClear));

  await screen.findByText(changeToast({ kind: "changed", thing: copy.terms.field }) as string);
  expect((await screen.findAllByText(copy.fields.kindWith(copy.fields.types.list, "Sources"))).length).toBeGreaterThan(0);
});

test("when the user's lists fail to load, a field on one says so in its row and List, which offers Retry", async () => {
  const sources = { id: testId(500), title: "Sources", colored: false };
  options.userLists.push(sources);
  api.definitions = [...api.definitions, { ...workMode(), list: sources.id, filled: 2 } as (typeof api.definitions)[number]];
  let fail = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    fail && url === "/api/option-lists" ? Response.json({ message: copy.common.unexpectedError }, { status: 500 }) : api.fetch(url, init),
  );
  const sheet = await openSheet("Work mode");

  expect(await screen.findAllByText(copy.fields.kindWith(copy.fields.types.list, copy.optionLists.picker.notLoaded))).not.toHaveLength(0);
  const list = within(sheet).getByRole("combobox", { name: copy.fields.settings.list });
  expect(list.textContent).toBe(copy.optionLists.picker.notLoaded);
  fireEvent.click(list);
  expect(await screen.findByRole("alert")).toBeDefined();

  fail = false;
  fireEvent.click(await screen.findByRole("option", { name: copy.common.retry }));
  expect(await screen.findByRole("option", { name: "Sources" })).toBeDefined();
});

test("a refused type change that clears nothing shows the server's message at Type", async () => {
  api.refuse = { status: 409, message: "The field changed since the page was loaded. Reload and try again." };
  const sheet = await openSheet("Salary range");
  await pickType(sheet, copy.fields.types.longText);

  expect((await within(sheet).findAllByRole("alert")).map((alert) => alert.textContent)).toContain(api.refuse.message);
  expect(screen.queryByRole("heading", { name: changeHeading })).toBeNull();
});

test("a refused save says what failed, then the server's message, and keeps the view", async () => {
  api.refuse = { status: 409, message: "The field changed since the page was loaded. Reload and try again." };
  api.losses = () => [salary];
  const sheet = await openSheet("Salary range");
  await pickType(sheet, copy.fields.types.longText);

  fireEvent.click(await confirmButton(copy.fields.convert.changeAndClear));

  expect((await screen.findAllByRole("alert")).map((alert) => alert.textContent)).toContain(`${copy.fields.convert.saveError("Salary range")} ${api.refuse.message}`);
  expect(screen.getByRole("heading", { name: changeHeading })).toBeDefined();
});

const excitementFilled = (filled: number) => {
  api.definitions = api.definitions.map((field) => (field.label === "Excitement" ? { ...field, filled } : field));
};
const minFive = (patch: Record<string, unknown>) => (patch.min === 5 ? [{ id: "r3", title: "Initech", value: "2" }] : []);

test("a setting that would clear values goes through the outcomes view even when the cached count says nothing is filled: Cancel saves nothing, confirming saves it and offers Undo", async () => {
  api.losses = minFive;
  const sheet = await openSheet("Excitement");

  const min = within(sheet).getByLabelText(copy.fields.settings.min);
  fireEvent.change(min, { target: { value: "5" } });
  fireEvent.blur(min);

  expect(await screen.findByRole("heading", { name: copy.fields.sheet.changeTitle("Excitement") })).toBeDefined();
  expect(await screen.findByRole("list", { name: copy.fields.convert.clearedLabel })).toBeDefined();
  expect(patches()).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: copy.common.cancel }));
  const again = await screen.findByLabelText(copy.fields.settings.min);
  expect(again).toHaveProperty("value", "");
  expect(patches()).toEqual([]);

  fireEvent.change(again, { target: { value: "5" } });
  fireEvent.blur(again);
  fireEvent.click(await screen.findByRole("button", { name: copy.fields.convert.changeAndClear }));

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ min: 5 })]));
  expect(await screen.findByRole("button", { name: copy.common.undo })).toBeDefined();
  expect(await screen.findByLabelText(copy.fields.settings.min)).toHaveProperty("value", "5");
});

test("a setting that clears nothing saves without the view or an Undo toast", async () => {
  excitementFilled(3);
  const sheet = await openSheet("Excitement");

  const max = within(sheet).getByLabelText(copy.fields.settings.max);
  fireEvent.change(max, { target: { value: "10" } });
  fireEvent.blur(max);

  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ max: 10 })]));
  expect(screen.queryByRole("heading", { name: copy.fields.sheet.changeTitle("Excitement") })).toBeNull();
  expect(screen.queryByRole("button", { name: copy.common.undo })).toBeNull();
});

test("a Records field shows what it links to, and changing it previews the links it clears", async () => {
  api.definitions = [...api.definitions, testCustomField(3, { entityType: "organizations", label: "Referrer", kind: "relation", target: "contacts", several: false })];
  api.losses = (patch) => (patch.target === "organizations" ? [{ id: "r1", title: "Acme", value: "Ada" }] : []);
  const sheet = await openSheet("Referrer");

  expect(within(sheet).getByRole("combobox", { name: copy.fields.settings.target }).textContent).toBe(copy.terms.contact.title.many);
  expect(within(sheet).getByRole("switch", { name: copy.fields.settings.several })).toBeDefined();

  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.target }));
  fireEvent.click(await screen.findByRole("option", { name: copy.terms.organization.title.many }));

  expect(await screen.findByRole("list", { name: copy.fields.convert.clearedLabel })).toBeDefined();
  expect(patches()).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: copy.fields.convert.changeAndClear }));
  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ target: "organizations" })]));
  expect(await screen.findByText(changeToast({ kind: "changed", thing: copy.terms.field }) as string)).toBeDefined();
});

test("picking Records as the type asks what it links to before saving", async () => {
  const sheet = await openSheet("Salary range");

  await pickType(sheet, copy.fields.types.relation);

  expect(await screen.findByRole("heading", { name: changeHeading })).toBeDefined();
  expect(screen.getByRole("combobox", { name: copy.fields.settings.target }).textContent).toBe(copy.terms.contact.title.many);
  expect(patches()).toEqual([]);
  fireEvent.click(await screen.findByRole("button", { name: copy.fields.convert.changeTypeLabel }));
  await waitFor(() => expect(patches()).toEqual([expect.objectContaining({ kind: "relation", target: "contacts", several: false })]));
});

test("Edit list from a field shows what uses the list, with no Delete; a built-in list shows its lock mark there too", async () => {
  const sources = { id: testId(500), title: "Sources", colored: false };
  options.userLists.push(sources);
  api.definitions = [
    ...api.definitions,
    testCustomField(3, { entityType: "organizations", label: "Work mode", kind: "list", list: sources.id, several: false }),
    testCustomField(4, { entityType: "organizations", label: "Base", kind: "list", list: "locations", several: false }),
  ];
  const sheet = await openSheet("Work mode");

  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.list }));
  fireEvent.click(await screen.findByRole("button", { name: copy.fields.list.editFooter }));

  const usedBy = await screen.findByRole("button", { name: new RegExp(`^${copy.optionLists.sheet.usedByTitle}`) });
  fireEvent.click(usedBy);
  expect(await screen.findByRole("link", { name: /Work mode/ })).toBeDefined();
  expect(screen.queryByRole("button", { name: copy.optionLists.sheet.deleteButton })).toBeNull();
  expect(screen.queryByRole("img", { name: copy.optionLists.sheet.builtInLabel })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));
  fireEvent.click(await screen.findByRole("button", { name: copy.common.close }));
  cleanup();

  const base = await openSheet("Base");
  fireEvent.click(within(base).getByRole("combobox", { name: copy.fields.settings.list }));
  fireEvent.click(await screen.findByRole("button", { name: copy.fields.list.editFooter }));
  expect(await screen.findByRole("heading", { name: copy.terms.location.title.many })).toBeDefined();
  expect(screen.getByRole("img", { name: copy.optionLists.sheet.builtInLabel })).toBeDefined();
});

test("setting Marks Done on one Tasks field says the one that had it no longer marks done, and reads every Tasks field again, so that one shows None", async () => {
  const steps: Option[] = ["Planned", "Done"].map((name, position) => ({ id: testId(70 + position), name, position, color: "", extras: {} }));
  options.lists.locations = steps;
  const [toDo, finished] = steps as [Option, Option];
  api.definitions = [
    testCustomField(5, { entityType: "tasks", label: "Progress", kind: "list", list: "locations", several: false, done: finished.id }),
    testCustomField(6, { entityType: "tasks", label: "Stage two", kind: "list", list: "locations", several: false }),
  ];
  const sheet = await openSheet("Stage two", taskType);
  const before = reads("/api/custom-fields?entityType=tasks");

  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.done }));
  fireEvent.click(await screen.findByRole("option", { name: toDo.name }));

  await waitFor(() => expect(patches()).toEqual([{ done: toDo.id, timeZone: expect.any(String) }]));
  expect(await screen.findByText(copy.fields.doneTakenFrom("Progress"))).toBeDefined();
  await waitFor(() => expect(reads("/api/custom-fields?entityType=tasks")).toBe(before + 1));
  fireEvent.click(within(sheet).getByRole("button", { name: copy.common.close }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Progress" }));
  const other = await screen.findByRole("dialog");
  await waitFor(() => expect(within(other).getByRole("combobox", { name: copy.fields.settings.done }).textContent).toBe(copy.common.none));
});

test("Used By leaves the field the sheet came from as plain text, so pressing it adds no step back to the same sheet", async () => {
  const sources = { id: testId(500), title: "Sources", colored: false };
  options.userLists.push(sources);
  const workMode = testCustomField(3, { entityType: "organizations", label: "Work mode", kind: "list", list: sources.id, several: false });
  api.definitions = [...api.definitions, workMode, testCustomField(4, { entityType: "organizations", label: "Lead source", kind: "list", list: sources.id, several: false })];
  const sheet = await openSheet("Work mode", organizations, fieldPath(organizations.slug, workMode.id));

  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.list }));
  fireEvent.click(await screen.findByRole("button", { name: copy.fields.list.editFooter }));
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${copy.optionLists.sheet.usedByTitle}`) }));

  expect(await screen.findByRole("link", { name: /Lead source/ })).toBeDefined();
  expect(screen.queryByRole("link", { name: /Work mode/ })).toBeNull();
  expect(screen.getAllByText("Work mode").length).toBeGreaterThan(0);
});

test("Marks Done on a field whose list is empty offers to add an option and to edit the list", async () => {
  options.lists.locations = [];
  api.definitions = [testCustomField(6, { entityType: "tasks", label: "Stage two", kind: "list", list: "locations", several: false })];
  const sheet = await openSheet("Stage two", taskType);

  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.fields.settings.done }));

  expect(await screen.findByPlaceholderText(copy.optionLists.picker.searchOrCreate)).toBeDefined();
  expect(screen.getByRole("button", { name: copy.optionLists.picker.editList })).toBeDefined();
});
