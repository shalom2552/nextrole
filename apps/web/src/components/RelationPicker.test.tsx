import { blockType, blockValues, copy, emptyEntityValues, type Option, optionLists, organizationType, type RecordHit } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, type Mock, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { fakeEntitiesApi, testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { RelationPicker } from "./RelationPicker";

const employer: Option = { id: testId(20), name: "Employer", position: 0, color: testPalette[0]?.id as string, extras: {} };

const thing = organizationType.labels.sentence.one;
const acme = testRecord(1, { name: "Acme", kind: employer.id });
const globex = testRecord(2, { name: "Globex", kind: null });
const initech = testRecord(3, { name: "Initech", kind: null });
const ada = testRecord(4, { name: "Ada" });
const acmeSync = testRecord(5, { ...emptyEntityValues(blockType), name: "Acme sync", ...blockValues({ start: "2026-12-07T09:00:00.000Z", end: "2026-12-07T10:00:00.000Z" }) });

let api: ReturnType<typeof fakeEntitiesApi>;
let onPick: Mock<(hit: RecordHit) => void>;
let onCreate: Mock<(title: string) => void>;

beforeEach(() => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), "organization-kinds": [employer] });
  api = fakeEntitiesApi({ records: { organizations: [acme, globex, initech], contacts: [ada], blocks: [acmeSync] }, fallback: lists.fetch });
  vi.stubGlobal("fetch", api.fetch);
  onPick = vi.fn();
  onCreate = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

let creates = true;
let exclude: string[] = [];
let current: string | undefined;

function Picker() {
  return (
    <RelationPicker
      types={[organizationType]}
      label={`Add ${thing}`}
      exclude={exclude}
      current={current}
      onPick={onPick}
      onCreate={creates ? onCreate : undefined}
      trigger={<button type="button">Add</button>}
    />
  );
}

function renderPicker(options: { creates?: boolean; exclude?: string[]; current?: string } = {}) {
  creates = options.creates ?? true;
  exclude = options.exclude ?? [];
  current = options.current;
  const router = createRouter({ routeTree: createRootRoute({ component: Picker }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

async function open() {
  fireEvent.click(await screen.findByRole("button", { name: "Add" }));
  return screen.findByRole("listbox");
}

function search(text: string) {
  fireEvent.change(screen.getByPlaceholderText(copy.common.components.relationPicker.searchOrCreate), { target: { value: text } });
}

test("lists records of the given types by title, with the type's icon and a subtitle, and no type word where the picker has one type", async () => {
  renderPicker();
  const list = await open();

  const acmeRow = await within(list).findByRole("option", { name: /Acme/ });
  expect(acmeRow.querySelector("svg.lucide-building2, svg.lucide-building-2")).not.toBeNull();
  expect(await within(acmeRow).findByText("Employer")).toBeDefined();
  expect(within(within(list).getByRole("option", { name: /Globex/ })).queryByText(organizationType.labels.title.one)).toBeNull();
  expect(within(list).queryByRole("option", { name: /Ada/ })).toBeNull();
});

test("a Block whose name matches is never listed", async () => {
  renderPicker();
  const list = await open();

  search("acme");
  await waitFor(() =>
    expect(
      within(list)
        .getAllByRole("option")
        .map((row) => row.querySelector("[title]")?.getAttribute("title")),
    ).toEqual(["Acme"]),
  );
});

test("typing asks the server and shows only its matches", async () => {
  renderPicker();
  const list = await open();
  await within(list).findByRole("option", { name: /Acme/ });

  search("glob");

  await waitFor(() => expect(within(list).queryByRole("option", { name: /Acme/ })).toBeNull());
  expect(within(list).getByRole("option", { name: /Globex/ })).toBeDefined();
  expect(api.fetch).toHaveBeenCalledWith("/api/search?q=glob&types=organizations&limit=20&offset=0", expect.anything());
});

test("a new title is offered as a Create row last, which hands the title over", async () => {
  renderPicker();
  await open();

  search("Glob");
  const create = await screen.findByRole("option", { name: copy.common.components.relationPicker.create(organizationType.labels.title.one, "Glob") });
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
  expect(screen.queryByRole("option", { name: copy.common.components.relationPicker.create(organizationType.labels.title.one, "globex") })).toBeNull();
});

test("excluded records are not listed, and their exact title is not offered for creation", async () => {
  renderPicker({ exclude: [acme.id] });
  const list = await open();
  await within(list).findByRole("option", { name: /Globex/ });
  expect(within(list).queryByRole("option", { name: /Acme/ })).toBeNull();

  search("acme");

  expect(await screen.findByText(copy.common.noMatches)).toBeDefined();
  expect(screen.queryByRole("option", { name: copy.common.components.relationPicker.create(organizationType.labels.title.one, "acme") })).toBeNull();
});

test("a single picker opens on the current record, checked", async () => {
  renderPicker({ current: globex.id });
  const list = await open();
  const row = await within(list).findByRole("option", { name: /Globex/ });

  await waitFor(() => expect(row.getAttribute("aria-selected")).toBe("true"));
  expect(row.getAttribute("aria-checked")).toBe("true");
  expect(within(list).getByRole("option", { name: /Acme/ }).getAttribute("aria-checked")).toBe("false");
});

test("without onCreate there is no Create row", async () => {
  renderPicker({ creates: false });
  await open();

  fireEvent.change(screen.getByPlaceholderText(copy.common.search), { target: { value: "zzz" } });

  expect(await screen.findByText(copy.common.noMatches)).toBeDefined();
  expect(screen.queryByRole("option", { name: copy.common.components.relationPicker.create(organizationType.labels.title.one, "zzz") })).toBeNull();
});

test("Enter picks the highlighted record and closes the picker", async () => {
  renderPicker();
  const list = await open();
  await within(list).findByRole("option", { name: /Acme/ });

  fireEvent.keyDown(screen.getByPlaceholderText(copy.common.components.relationPicker.searchOrCreate), { key: "Enter" });

  expect(onPick).toHaveBeenCalledWith({ type: "organizations", record: acme, named: true });
  expect(screen.queryByRole("listbox")).toBeNull();
});

test("arrow keys move the highlight", async () => {
  renderPicker();
  const list = await open();
  await within(list).findByRole("option", { name: /Initech/ });
  const input = screen.getByPlaceholderText(copy.common.components.relationPicker.searchOrCreate);

  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "ArrowUp" });
  fireEvent.keyDown(input, { key: "Enter" });

  expect(onPick).toHaveBeenCalledWith({ type: "organizations", record: globex, named: true });
});

function searchAnswers(answer: () => Promise<Response>) {
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (url.startsWith("/api/search") ? answer() : api.fetch(url, init)));
}

test("while a search loads, it says so and offers no Create and no No matches", async () => {
  searchAnswers(() => new Promise(() => {}));
  renderPicker();
  const list = await open();

  search("Acme");

  expect(await within(list).findByText(copy.common.components.relationPicker.searching)).toBeDefined();
  expect(within(list).queryByRole("option", { name: copy.common.components.relationPicker.create(organizationType.labels.title.one, "Acme") })).toBeNull();
  expect(within(list).queryByText(copy.common.noMatches)).toBeNull();
});

test("once the text changes, records found for the old text stay unhighlighted and Enter picks none of them", async () => {
  renderPicker();
  const list = await open();
  search("acm");
  await waitFor(() =>
    expect(
      within(list)
        .getAllByRole("option")
        .map((row) => row.textContent?.startsWith("Acme")),
    ).toEqual([true, false]),
  );
  const input = screen.getByPlaceholderText(copy.common.components.relationPicker.searchOrCreate);

  search("acmex");
  fireEvent.keyDown(input, { key: "Enter" });

  expect(within(list).getByRole("option", { name: /Acme/ }).getAttribute("aria-selected")).toBe("false");
  expect(within(list).getByText(copy.common.components.relationPicker.searching)).toBeDefined();
  expect(onPick).not.toHaveBeenCalled();
  expect(await within(list).findByRole("option", { name: copy.common.components.relationPicker.create(organizationType.labels.title.one, "acmex") })).toBeDefined();
  expect(within(list).queryByRole("option", { name: /^Acme/ })).toBeNull();
});

test("a failed search says why and offers Retry, never Create; Retry searches again", async () => {
  let fail = true;
  searchAnswers(async () => {
    if (fail) return Response.json({ message: copy.common.unexpectedError }, { status: 500 });
    return api.fetch("/api/search?q=Acme&types=organizations");
  });
  renderPicker();
  const list = await open();
  search("Acme");

  expect(await screen.findByRole("alert")).toBeDefined();
  expect(within(list).queryByRole("alert")).toBeNull();
  expect(within(list).queryByRole("option", { name: copy.common.components.relationPicker.create(organizationType.labels.title.one, "Acme") })).toBeNull();
  expect(within(list).queryByText(copy.common.noMatches)).toBeNull();

  fail = false;
  fireEvent.click(within(list).getByRole("option", { name: copy.common.retry }));
  expect(await within(list).findByRole("option", { name: /Acme/ })).toBeDefined();
});
