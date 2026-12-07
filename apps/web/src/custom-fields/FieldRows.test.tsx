import { copy, type EntityType, entityTypes, noteType, optionLists } from "@nextrole/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { UndoProvider } from "../undo/undo";
import { fakeCustomFieldsApi, testCustomField } from "./fake-api";
import { FieldRows, type OpenedField } from "./FieldRows";
import { builtInKindText } from "./kind-labels";

let api: ReturnType<typeof fakeCustomFieldsApi>;
const onOpen = vi.fn<(field: OpenedField) => void>();
const organizations = entityTypes[0];

beforeEach(() => {
  const options = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  api = fakeCustomFieldsApi(
    [
      { ...testCustomField(0, { entityType: "organizations", label: "Salary range", kind: "text" }), filled: 4 },
      testCustomField(1, { entityType: "organizations", label: "Excitement", kind: "number", min: null, max: null, showInTable: true }),
      testCustomField(3, { entityType: "organizations", label: "Work mode", kind: "list", list: "locations", several: false, showInTable: true, showOnCards: true }),
      testCustomField(2, { entityType: "contacts", label: "Birthday", kind: "date", time: false }),
    ],
    options.fetch,
  );
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  onOpen.mockClear();
});

async function renderRows(client = new QueryClient(), type: EntityType = organizations) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <FieldRows type={type} onOpen={onOpen} /> }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={client}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: type === organizations ? "Work mode" : copy.records.notes.title });
}

const move = copy.common.components.sortable.move;
const names = () =>
  screen
    .getAllByRole("listitem")
    .filter((item) => item.tagName === "LI" && !item.hasAttribute("data-sonner-toast"))
    .map(
      (item) =>
        document.getElementById(
          within(item)
            .getByRole("button", { name: new RegExp(`^(?!${move("")})`) })
            .getAttribute("aria-labelledby") ?? "",
        )?.textContent,
    );

test("built-in fields come first, locked, then the custom ones in order, with no header row", async () => {
  await renderRows();

  expect(names()).toEqual([copy.records.fields.name, copy.terms.kind.title.one, copy.terms.location.title.one, copy.terms.notes.title, "Salary range", "Excitement", "Work mode"]);
  expect(screen.getAllByRole("img", { name: copy.fields.sheet.builtInLabel })).toHaveLength(organizations.fields.length);
  expect(screen.getAllByRole("button", { name: new RegExp(`^${move("")}`) })).toHaveLength(3);
  expect(screen.queryByText(copy.terms.value.title.many)).toBeNull();
});

test("a Note's State, Pinned and Color are set by the app, so they are not listed as fields; its Reminder is one field of date, time and repeat", async () => {
  await renderRows(new QueryClient(), noteType);

  const words = copy.records.notes;
  expect(names()).toEqual([words.title, words.body, words.reminder]);
  expect(within(screen.getAllByRole("listitem").at(-1) as HTMLElement).getByText(copy.fields.types.reminder)).toBeDefined();
});

test("a row shows its kind, filled count and a quiet column icon", async () => {
  await renderRows();

  const [salary, excitement, workMode] = screen.getAllByRole("listitem").slice(-3) as HTMLElement[];
  expect(within(salary as HTMLElement).getByText(copy.fields.types.text)).toBeDefined();
  expect(await within(salary as HTMLElement).findByText(copy.fields.sheet.filled(4))).toBeDefined();
  expect(within(salary as HTMLElement).queryByRole("img", { name: copy.fields.rows.shownInTable })).toBeNull();
  expect(within(excitement as HTMLElement).getByRole("img", { name: copy.fields.rows.shownInTable })).toBeDefined();
  expect(within(workMode as HTMLElement).getByText(copy.fields.kindWith(copy.fields.types.list, copy.terms.location.title.many))).toBeDefined();
});

test("a row shows a card icon after the column icon when it is on cards by default: built-in lines by the type, custom fields by Show on Cards", async () => {
  await renderRows();

  const items = screen.getAllByRole("listitem").filter((item) => item.tagName === "LI") as HTMLElement[];
  const onCards = (item: HTMLElement) => within(item).queryByRole("img", { name: copy.fields.rows.shownOnCards }) !== null;
  expect(items.map(onCards)).toEqual([true, true, true, false, false, false, true]);
  const [name, , , , , , workMode] = items;
  for (const item of [name, workMode] as HTMLElement[]) {
    const marks = within(item)
      .getAllByRole("img")
      .map((mark) => mark.getAttribute("aria-label"));
    expect(marks.slice(-2)).toEqual([copy.fields.rows.shownInTable, copy.fields.rows.shownOnCards]);
  }
});

test("built-in rows name their kind, a list with its list", async () => {
  await renderRows();

  const kind = screen.getAllByRole("listitem")[1] as HTMLElement;
  expect(within(kind).getByText(copy.fields.kindWith(copy.fields.types.list, copy.terms.organizationKind.title.many))).toBeDefined();
  expect(within(screen.getAllByRole("listitem")[3] as HTMLElement).getByText(copy.fields.types.richText)).toBeDefined();
});

test("an automatic field's kind reads with one colon at most, a list one naming its list", () => {
  const computed = entityTypes.flatMap((type) => type.fields.filter((field) => field.computed));
  expect(computed.length).toBeGreaterThan(1);
  for (const field of computed) expect(builtInKindText(field).split(":").length).toBeLessThanOrEqual(2);
  const waiting = computed.find((field) => field.kind === "fixedOption");
  expect(builtInKindText(waiting as (typeof computed)[number])).toContain(copy.optionLists.fixed.waitingStates.title);
});

test("clicking a row opens its field", async () => {
  await renderRows();

  fireEvent.click(screen.getByRole("button", { name: "Excitement" }));
  fireEvent.click(screen.getByRole("button", { name: copy.records.fields.name }));

  expect(onOpen.mock.calls.map(([field]) => field.label)).toEqual(["Excitement", copy.records.fields.name]);
});

async function dragSalaryDown() {
  const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const index = this.tagName === "LI" ? [...(this.parentElement?.children ?? [])].indexOf(this) : 0;
    return { x: 0, y: index * 40, top: index * 40, bottom: index * 40 + 40, left: 0, right: 200, width: 200, height: 40, toJSON: () => ({}) };
  });
  const handle = screen.getByRole("button", { name: move("Salary range") });
  handle.focus();
  const press = async (code: string) => {
    fireEvent.keyDown(handle, { code });
    await new Promise((resolve) => setTimeout(resolve, 20));
  };
  await press("Space");
  await press("ArrowDown");
  await press("Space");
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith("/api/custom-fields/order", expect.objectContaining({ method: "PUT" })));
  rect.mockRestore();
}

test("dragging a custom row's handle reorders the type's custom fields", async () => {
  await renderRows();
  await dragSalaryDown();

  const sent = api.fetch.mock.calls.find(([url]) => url === "/api/custom-fields/order")?.[1];
  expect(JSON.parse(String(sent?.body)).ids).toEqual([testId(901), testId(900), testId(903)]);
  await waitFor(() => expect(names().slice(-3)).toEqual(["Excitement", "Salary range", "Work mode"]));
});

const countReads = () => api.fetch.mock.calls.filter(([url]) => url === "/api/custom-fields/filled?entityType=organizations").length;

test("the filled counts come from their own read: a row has no count until it answers, then shows it", async () => {
  let answer: (() => void) | undefined;
  const fetch = api.fetch.getMockImplementation();
  api.fetch.mockImplementation(async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/custom-fields/filled")) await new Promise<void>((resolve) => (answer = resolve));
    return fetch?.(url, init) as Promise<Response>;
  });
  await renderRows();

  const salary = screen.getAllByRole("listitem").at(-3) as HTMLElement;
  expect(within(salary).queryByText(copy.fields.sheet.filled(4))).toBeNull();
  await waitFor(() => expect(answer).toBeDefined());
  answer?.();
  expect(await within(salary).findByText(copy.fields.sheet.filled(4))).toBeDefined();
});

const definitionReads = () => api.fetch.mock.calls.filter(([url]) => url === "/api/custom-fields?entityType=organizations").length;

test("a reorder reads the fields again but not their filled counts, which it cannot change", async () => {
  await renderRows();
  await waitFor(() => expect(countReads()).toBe(1));
  await dragSalaryDown();
  await waitFor(() => expect(definitionReads()).toBe(2));
  expect(countReads()).toBe(1);
});

test("when the filled counts fail to load, the rows stay and the card says so under them, with Retry", async () => {
  const fetch = api.fetch.getMockImplementation();
  let fail = true;
  api.fetch.mockImplementation(async (url: string, init?: RequestInit) =>
    url.startsWith("/api/custom-fields/filled") && fail ? Response.json({ message: "Nope." }, { status: 400 }) : (fetch?.(url, init) as Promise<Response>),
  );
  await renderRows(new QueryClient({ defaultOptions: { queries: { retry: false } } }));

  const alert = await screen.findByRole("alert");
  expect(screen.getByRole("button", { name: "Salary range" })).toBeDefined();
  fail = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await screen.findByText(copy.fields.sheet.filled(4))).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a reorder the api refuses snaps back to the saved order and says why", async () => {
  await renderRows();
  const fetch = api.fetch.getMockImplementation();
  api.fetch.mockImplementation(async (url: string, init?: RequestInit) =>
    url === "/api/custom-fields/order" ? Response.json({ message: "Fields changed elsewhere. Reload the page." }, { status: 409 }) : (fetch?.(url, init) as Promise<Response>),
  );

  await dragSalaryDown();

  expect(await screen.findByRole("alert")).toBeDefined();
  expect(names().slice(-3)).toEqual(["Salary range", "Excitement", "Work mode"]);
});

test("a failed load shows the message with Retry and keeps the built-in rows", async () => {
  api.fetch.mockImplementationOnce(async () => Response.json({ message: "Down." }, { status: 500 }));
  const router = createRouter({ routeTree: createRootRoute({ component: () => <FieldRows type={organizations} onOpen={onOpen} /> }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );

  expect((await screen.findByRole("alert")).textContent).toContain(copy.common.retry);
  expect(screen.getByRole("button", { name: copy.records.fields.name })).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: copy.common.retry }));
  expect(await screen.findByRole("button", { name: "Work mode" })).toBeDefined();
});
