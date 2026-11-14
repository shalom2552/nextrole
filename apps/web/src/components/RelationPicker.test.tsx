import { type Option, optionLists, organizationType } from "@jobtracker/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, type Mock, test, vi } from "vitest";
import { fakeEntitiesApi, testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import type { RecordHit } from "../search/api";
import { RelationPicker } from "./RelationPicker";

const employer: Option = { id: testId(20), name: "Employer", position: 0, color: testPalette[0]?.id as string, extras: {} };

const acme = testRecord(1, { name: "Acme", kind: employer.id });
const globex = testRecord(2, { name: "Globex", kind: null });
const initech = testRecord(3, { name: "Initech", kind: null });
const ada = testRecord(4, { name: "Ada" });

let api: ReturnType<typeof fakeEntitiesApi>;
let onPick: Mock<(hit: RecordHit) => void>;
let onCreate: Mock<(title: string) => void>;

beforeEach(() => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), "organization-kinds": [employer] });
  api = fakeEntitiesApi({ records: { organizations: [acme, globex, initech], contacts: [ada] }, fallback: lists.fetch });
  vi.stubGlobal("fetch", api.fetch);
  onPick = vi.fn();
  onCreate = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

let creates = true;
let exclude: string[] = [];

function Picker() {
  return (
    <RelationPicker
      types={[organizationType]}
      label="Add organization"
      exclude={exclude}
      onPick={onPick}
      onCreate={creates ? onCreate : undefined}
      trigger={<button type="button">Add</button>}
    />
  );
}

function renderPicker(options: { creates?: boolean; exclude?: string[] } = {}) {
  creates = options.creates ?? true;
  exclude = options.exclude ?? [];
  const router = createRouter({ routeTree: createRootRoute({ component: Picker }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

async function open() {
  fireEvent.click(await screen.findByRole("button", { name: "Add" }));
  return screen.findByRole("listbox");
}

function search(text: string) {
  fireEvent.change(screen.getByPlaceholderText("Search or create organization"), { target: { value: text } });
}

test("lists records of the given types by title, with the type's icon and a subtitle", async () => {
  renderPicker();
  const list = await open();

  const acmeRow = await within(list).findByRole("option", { name: /Acme/ });
  expect(acmeRow.querySelector("svg.lucide-building2, svg.lucide-building-2")).not.toBeNull();
  expect(await within(acmeRow).findByText("Employer")).toBeDefined();
  expect(within(within(list).getByRole("option", { name: /Globex/ })).getByText("Organization")).toBeDefined();
  expect(within(list).queryByRole("option", { name: /Ada/ })).toBeNull();
});

test("typing asks the server and shows only its matches", async () => {
  renderPicker();
  const list = await open();
  await within(list).findByRole("option", { name: /Acme/ });

  search("glob");

  await waitFor(() => expect(within(list).queryByRole("option", { name: /Acme/ })).toBeNull());
  expect(within(list).getByRole("option", { name: /Globex/ })).toBeDefined();
  expect(api.fetch).toHaveBeenCalledWith("/api/search?q=glob&types=organizations", expect.anything());
});

test("a new title is offered as a Create row last, which hands the title over", async () => {
  renderPicker();
  await open();

  search("Glob");
  const create = await screen.findByRole("option", { name: "Create organization “Glob”" });
  const options = screen.getAllByRole("option");
  expect(options.at(-1)).toBe(create);
  fireEvent.click(create);

  expect(onCreate).toHaveBeenCalledWith("Glob");
  expect(screen.queryByRole("listbox")).toBeNull();
});

test("an existing title, in any case, is not offered for creation", async () => {
  renderPicker();
  await open();

  search("globex");

  await waitFor(() => expect(screen.queryByRole("option", { name: /Acme/ })).toBeNull());
  expect(screen.getByRole("option", { name: /Globex/ })).toBeDefined();
  expect(screen.queryByRole("option", { name: /^Create/ })).toBeNull();
});

test("excluded records are not listed, and their exact title is not offered for creation", async () => {
  renderPicker({ exclude: [acme.id] });
  const list = await open();
  await within(list).findByRole("option", { name: /Globex/ });
  expect(within(list).queryByRole("option", { name: /Acme/ })).toBeNull();

  search("acme");

  expect(await screen.findByText("No matches")).toBeDefined();
  expect(screen.queryByRole("option", { name: /^Create/ })).toBeNull();
});

test("without onCreate there is no Create row", async () => {
  renderPicker({ creates: false });
  await open();

  fireEvent.change(screen.getByPlaceholderText("Search"), { target: { value: "zzz" } });

  expect(await screen.findByText("No matches")).toBeDefined();
  expect(screen.queryByRole("option", { name: /^Create/ })).toBeNull();
});

test("Enter picks the highlighted record and closes the picker", async () => {
  renderPicker();
  const list = await open();
  await within(list).findByRole("option", { name: /Acme/ });

  fireEvent.keyDown(screen.getByPlaceholderText("Search or create organization"), { key: "Enter" });

  expect(onPick).toHaveBeenCalledWith({ type: "organizations", record: acme });
  expect(screen.queryByRole("listbox")).toBeNull();
});

test("arrow keys move the highlight", async () => {
  renderPicker();
  const list = await open();
  await within(list).findByRole("option", { name: /Initech/ });
  const input = screen.getByPlaceholderText("Search or create organization");

  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "ArrowUp" });
  fireEvent.keyDown(input, { key: "Enter" });

  expect(onPick).toHaveBeenCalledWith({ type: "organizations", record: globex });
});
