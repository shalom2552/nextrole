import { readFileSync } from "node:fs";
import { bulkLimit, copy, type Option, organizationKindsList } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { UsersIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { ApiError } from "../api/client";
import { OptionCell, type OptionSource, OptionSources } from "../entities/fields/cells";
import { holdToPick, useRowSelection } from "../lists/bulk/row-selection";
import { EmptyState } from "./EmptyState";
import { type DataTableColumn, DataTable, type DataTableProps, type TableGroup } from "./DataTable";
import { installTrail } from "./history-trail";

interface Person {
  id: string;
  name: string;
  city: string;
  role: string;
  team: string;
}

const people: Person[] = [
  { id: "p1", name: "Ada", city: "London", role: "Engineer", team: "Core" },
  { id: "p2", name: "Grace", city: "New York", role: "Admiral", team: "Navy" },
];

const columns: DataTableColumn<Person>[] = [
  { id: "name", header: "Name", minWidth: 200, primary: true, cell: (person) => person.name },
  { id: "city", header: "City", minWidth: 100, cell: (person) => person.city },
  { id: "role", header: "Role", minWidth: 100, cell: (person) => person.role },
  { id: "team", header: "Team", minWidth: 100, cell: (person) => person.team },
];

const desktopWidth = window.innerWidth;

afterEach(() => {
  onRetry.mockClear();
  vi.restoreAllMocks();
  window.innerWidth = desktopWidth;
});

const onRetry = vi.fn();

function loaded<T>(data: T) {
  return { data, error: null, failureReason: null, isFetching: false, refetch: onRetry };
}

const oneGroup: TableGroup<Person>[] = [{ key: null, label: null, rows: people }];

function PeopleTable(props: Partial<DataTableProps<Person>>) {
  return (
    <DataTable
      groups={loaded(oneGroup)}
      columns={columns}
      rowId={personId}
      rowLink={personLink}
      errorTitle="Couldn't load people"
      empty={<EmptyState icon={UsersIcon} title="No people yet" description="People you add show up here." />}
      {...props}
    />
  );
}

let start = () => {};

function SelectableTable(props: Partial<DataTableProps<Person>>) {
  const selection = useRowSelection(
    people.map((person) => person.id),
    null,
    personName,
  );
  start = selection.start;
  return <PeopleTable selection={selection} {...props} />;
}

const personName = (person: Person) => person.name;

const hedy: Person = { id: "p9", name: "Hedy", city: "Vienna", role: "Inventor", team: "Lab" };
let showHedy = () => {};

function TableWithLateRow(props: Partial<DataTableProps<Person>>) {
  const [late, setLate] = useState(false);
  showHedy = () => setLate(true);
  return <PeopleTable groups={loaded([{ key: null, label: null, rows: late ? [...people, hedy] : people }])} {...props} />;
}

function renderTable(
  props: Partial<DataTableProps<Person>> = {},
  { selectable = false, Table = selectable ? SelectableTable : PeopleTable }: { selectable?: boolean; Table?: typeof PeopleTable } = {},
) {
  const root = createRootRoute({
    notFoundComponent: () => null,
    component: () => <Table {...props} />,
  });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
  installTrail(router);
  const { container } = render(<RouterProvider router={router} />);
  return Object.assign(router, { container });
}

test("a row per record, a column per column, the primary cell links to the record, and no group header", async () => {
  renderTable();

  const rows = await screen.findAllByRole("row");
  expect(rows).toHaveLength(3);
  expect(screen.queryByRole("rowheader")).toBeNull();
  expect(
    within(rows[0] as HTMLElement)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent),
  ).toEqual(["Name", "City", "Role", "Team"]);
  expect(
    within(rows[2] as HTMLElement)
      .getAllByRole("cell")
      .map((cell) => cell.textContent),
  ).toEqual(["Grace", "New York", "Admiral", "Navy"]);
  expect(
    within(rows[1] as HTMLElement)
      .getByRole("link")
      .getAttribute("href"),
  ).toBe("/people/p1");
  expect(within(rows[1] as HTMLElement).getByRole("link").textContent).toBe("Ada");
  expect(
    within(rows[1] as HTMLElement)
      .getByRole("link")
      .getAttribute("title"),
  ).toBe("Ada");
});

test("columns share the table's width in proportion to their minimums; it scrolls only below their sum", async () => {
  renderTable();

  const table = await screen.findByRole("table");
  expect(table.style.minWidth).toBe("500px");
  expect([...table.querySelectorAll("col")].map((col) => col.style.width)).toEqual(["40%", "20%", "20%", "20%"]);
});

test("a table a little wider than its box fits by narrowing every column a little, not by scrolling a few pixels", async () => {
  const room = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(480);
  renderTable();

  const table = await screen.findByRole("table");
  expect(table.style.minWidth).toBe("");
  room.mockReturnValue(400);
  renderTable();
  await waitFor(() => expect(screen.getAllByRole("table")).toHaveLength(2));
  expect((screen.getAllByRole("table")[1] as HTMLElement).style.minWidth).toBe("500px");
});

test("a cut value shows in full on hover; one that fits gets no tooltip", async () => {
  renderTable();

  const [, city] = within((await screen.findAllByRole("row"))[2] as HTMLElement).getAllByRole("cell");
  const box = (city as HTMLElement).firstElementChild as HTMLElement;
  fireEvent.pointerEnter(box);
  expect(box.title).toBe("");
  Object.defineProperty(box, "scrollWidth", { value: 120, configurable: true });
  Object.defineProperty(box, "clientWidth", { value: 80, configurable: true });
  fireEvent.pointerEnter(box);
  expect(box.title).toBe("New York");
});

test("loading on a desktop keeps the column headers over placeholder rows, with no rows and no empty message", async () => {
  renderTable({ groups: { data: undefined, error: null, failureReason: null, isFetching: true, refetch: onRetry } });

  expect(await screen.findByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Name", "City", "Role", "Team"]);
  expect(screen.queryByRole("cell", { name: "Ada" })).toBeNull();
  expect(screen.queryByText("No people yet")).toBeNull();
});

test.each([
  ["stacked", true],
  ["in the table", false],
])("loading %s keeps the lead's room in each placeholder row, so the list does not jump when it loads", async (_, stacked) => {
  const { container } = renderTable(
    { stacked, lead: () => <button type="button">Star</button>, groups: { data: undefined, error: null, failureReason: null, isFetching: true, refetch: onRetry } },
    { selectable: true },
  );

  expect(await screen.findByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  expect(container.querySelectorAll("[role=status] [data-row-lead]")).toHaveLength(3);
  expect(container.querySelector("[role=status] [data-slot=checkbox]")).toBeNull();
});

test("loading stacked draws row-shaped placeholders, each with the checkbox slot when rows can be selected", async () => {
  renderTable({ stacked: true, groups: { data: undefined, error: null, failureReason: null, isFetching: true, refetch: onRetry } }, { selectable: true });

  const status = await screen.findByRole("status", { name: copy.common.loadingLabel });
  const rows = [...status.querySelectorAll("li")];
  expect(rows.length).toBeGreaterThan(1);
  for (const row of rows) {
    expect(row.querySelector("[role=checkbox]")).not.toBeNull();
    expect(row.querySelectorAll("[data-slot=skeleton]")).toHaveLength(2);
  }
});

test("the title column's header and cells are pinned, in groups too; no other cell is", async () => {
  renderTable({ groups: loaded(teams) });

  const table = await screen.findByRole("table");
  const pinned = [...table.querySelectorAll("[data-pinned]")].map((cell) => cell.textContent);
  expect(pinned).toEqual(["Name", "Grace", "Ada", "Grace"]);
  expect([...table.querySelectorAll("[data-pinned]")].every((cell) => cell.matches("th:first-child, td:first-child"))).toBe(true);
});

test("the table says when it is scrolled sideways, so the pinned column draws its edge only then", async () => {
  renderTable();

  const container = (await screen.findByRole("table")).parentElement as HTMLElement;
  const frame = container.parentElement as HTMLElement;
  const scrollTo = (left: number) => {
    Object.defineProperty(container, "scrollLeft", { configurable: true, value: left });
    fireEvent.scroll(container);
  };
  expect(frame.dataset.more).toBeUndefined();
  scrollTo(40);
  expect(frame.dataset.more).toContain("start");
  scrollTo(0);
  expect(frame.dataset.more ?? "").not.toContain("start");
});

test("a click anywhere on a row opens it", async () => {
  const router = renderTable();

  fireEvent.click(await screen.findByRole("cell", { name: "Admiral" }));

  await waitFor(() => expect(router.state.location.pathname).toBe("/people/p2"));
});

test("Ctrl+click or a middle click on a row opens it in a new tab", async () => {
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  const router = renderTable();

  fireEvent.click(await screen.findByRole("cell", { name: "Admiral" }), { ctrlKey: true });
  fireEvent(screen.getByRole("cell", { name: "London" }), new MouseEvent("auxclick", { bubbles: true, button: 1 }));

  expect(open.mock.calls).toEqual([
    ["/people/p2", "_blank", "noopener"],
    ["/people/p1", "_blank", "noopener"],
  ]);
  expect(router.state.location.pathname).toBe("/");
});

test("a button inside a row keeps its own click", async () => {
  const onClick = vi.fn();
  const withButton: DataTableColumn<Person>[] = [
    ...columns.slice(0, 1),
    {
      id: "star",
      header: "Star",
      minWidth: 100,
      cell: () => (
        <button type="button" onClick={onClick}>
          Star
        </button>
      ),
    },
  ];
  const router = renderTable({ columns: withButton });

  const rows = await screen.findAllByRole("row");
  fireEvent.click(within(rows[2] as HTMLElement).getByRole("button", { name: "Star" }));

  expect(onClick).toHaveBeenCalledOnce();
  expect(router.state.location.pathname).toBe("/");
});

test("below md each record is one link: its primary column, then three more", async () => {
  window.innerWidth = 500;
  renderTable();

  const items = await screen.findAllByRole("listitem");
  expect(screen.queryByRole("table")).toBeNull();
  expect(items).toHaveLength(2);
  const grace = items[1] as HTMLElement;
  expect(within(grace).getByRole("link").getAttribute("href")).toBe("/people/p2");
  expect(within(grace).getByRole("link").textContent).toBe("Grace");
  expect(grace.textContent).toBe("GraceNew YorkAdmiralNavy");
});

test("below md a column marked off the stacked row stays a table column but leaves the phone row", async () => {
  window.innerWidth = 500;
  renderTable({ columns: columns.map((column) => (column.id === "role" || column.id === "team" ? { ...column, stacked: false } : column)) });

  const grace = (await screen.findAllByRole("listitem"))[1] as HTMLElement;
  expect(grace.textContent).toBe("GraceNew York");
  expect(grace.querySelector("[data-slot=stacked-fact]")).toBeNull();
});

test("below md a click anywhere on a row opens it", async () => {
  window.innerWidth = 500;
  const router = renderTable();

  fireEvent.click(await screen.findByText("Admiral"));

  await waitFor(() => expect(router.state.location.pathname).toBe("/people/p2"));
});

test.each([
  ["the table", desktopWidth],
  ["the phone list", 500],
])("Back to %s focuses the link of the record that was opened, without scrolling", async (_, width) => {
  window.innerWidth = width;
  const router = renderTable();
  fireEvent.click(await screen.findByText("Admiral"));
  await waitFor(() => expect(router.state.location.pathname).toBe("/people/p2"));
  const focus = vi.spyOn(HTMLElement.prototype, "focus");

  await act(async () => router.history.back());

  await waitFor(() => expect(document.activeElement?.getAttribute("href")).toBe("/people/p2"));
  const onLink = focus.mock.contexts.indexOf(document.activeElement as HTMLElement);
  expect(focus.mock.calls[onLink]).toEqual([{ preventScroll: true }]);
});

test("Back to a list whose opened row shows late focuses that row when it is drawn", async () => {
  const router = renderTable({}, { Table: TableWithLateRow });
  await screen.findByText("Admiral");
  await act(() => router.navigate({ to: "/people/p9" }));
  await act(async () => router.history.back());
  await screen.findByText("Admiral");

  await act(async () => showHedy());

  await screen.findByText("Hedy");
  expect(document.activeElement?.getAttribute("href")).toBe("/people/p9");
});

test("Back leaves alone a focus the user gave before the opened row showed", async () => {
  const router = renderTable({}, { Table: TableWithLateRow });
  await screen.findByText("Admiral");
  await act(() => router.navigate({ to: "/people/p9" }));
  await act(async () => router.history.back());
  const ada = await screen.findByRole("link", { name: "Ada" });

  act(() => ada.focus());
  await act(async () => showHedy());

  await screen.findByText("Hedy");
  expect(document.activeElement).toBe(ada);
});

test("Back from a record the list does not show leaves focus where it was", async () => {
  const router = renderTable();
  await screen.findByText("Admiral");
  await act(() => router.navigate({ to: "/people/p9" }));

  await act(async () => router.history.back());
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

  expect(document.activeElement).toBe(document.body);
});

test("coming to the list forward after a record focuses no row", async () => {
  const router = renderTable();
  await screen.findByText("Admiral");
  await act(() => router.navigate({ to: "/people/p2" }));
  await act(() => router.navigate({ to: "/" }));
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

  expect(document.activeElement).toBe(document.body);
});

test("an error names what failed, keeps the server text as detail and retries", async () => {
  renderTable({ groups: { data: undefined, error: new ApiError("The server is down.", 503), failureReason: null, isFetching: false, refetch: onRetry } });

  expect(await screen.findByText("Couldn't load people")).toBeDefined();
  expect(screen.getByText("The server is down.")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: copy.common.retry }));
  expect(onRetry).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("No people yet")).toBeNull();
});

const teams: TableGroup<Person>[] = [
  { key: "army", label: "Army", rows: [] },
  { key: "navy", label: "Navy", rows: [people[1] as Person] },
  { key: null, label: "No team", rows: people },
];

test("on a wide screen each group is a body headed by its label and count, in the order given; an empty group is not drawn", async () => {
  renderTable({ groups: loaded(teams) });

  const table = await screen.findByRole("table");
  const bodies = [...table.querySelectorAll("tbody")];
  expect(bodies.map((body) => [...body.querySelectorAll("tr")].map((row) => row.textContent))).toEqual([
    ["Navy1", "GraceNew YorkAdmiralNavy"],
    ["No team2", "AdaLondonEngineerCore", "GraceNew YorkAdmiralNavy"],
  ]);
  const headers = screen.getAllByRole("rowheader");
  expect(headers).toEqual([screen.getByRole("rowheader", { name: "Navy 1" }), screen.getByRole("rowheader", { name: "No team 2" })]);
  expect(headers.map((header) => header.getAttribute("scope"))).toEqual(["rowgroup", "rowgroup"]);
  expect(headers.map((header) => header.getAttribute("colspan"))).toEqual(["4", "4"]);
  expect(screen.queryByText("Army")).toBeNull();
});

test("a group's header row does not open a record", async () => {
  const router = renderTable({ groups: loaded(teams) });

  fireEvent.click(await screen.findByRole("rowheader", { name: "Navy 1" }));

  expect(router.state.location.pathname).toBe("/");
});

test("below md each group is a band over its own list, named by the band with its count; an empty group is not drawn", async () => {
  window.innerWidth = 500;
  renderTable({ groups: loaded(teams) });

  const lists = await screen.findAllByRole("list");
  expect(
    lists.map((list) =>
      within(list)
        .getAllByRole("listitem")
        .map((item) => item.querySelector("a")?.textContent),
    ),
  ).toEqual([["Grace"], ["Ada", "Grace"]]);
  expect(screen.getByRole("list", { name: "Navy 1" })).toBe(lists[0]);
  expect(screen.getByRole("list", { name: "No team 2" })).toBe(lists[1]);
  expect(screen.queryByText("Army")).toBeNull();
  expect(lists[0]?.previousElementSibling?.textContent).toBe("Navy1");
});

const colored: TableGroup<Person>[] = [
  { key: "navy", label: "Navy", color: "#3b82f6", rows: [people[1] as Person] },
  { key: "core", label: "Core", rows: [people[0] as Person] },
];

test.each([
  ["on a wide screen", desktopWidth],
  ["below md", 500],
])("%s a group with a color shows it as a dot", async (_case, width) => {
  window.innerWidth = width;
  const { container } = renderTable({ groups: loaded(colored) });

  await screen.findAllByText("Navy");
  const dots = [...container.querySelectorAll<HTMLElement>("[style*='--option-color']")];
  expect(dots).toHaveLength(1);
  expect(dots[0]?.style.getPropertyValue("--option-color")).toBe("#3b82f6");
  expect(dots[0]?.getAttribute("aria-hidden")).toBe("true");
});

test("an ungrouped list draws no band below md", async () => {
  window.innerWidth = 500;
  renderTable();

  const list = await screen.findByRole("list");
  expect(list.getAttribute("aria-labelledby")).toBeNull();
  expect(list.previousElementSibling).toBeNull();
});

test("no rows on a desktop keeps the header row above the empty message", async () => {
  renderTable({ groups: loaded([{ key: null, label: null, rows: [] }]) });

  expect(await screen.findByText("No people yet")).toBeDefined();
  expect(screen.getAllByRole("row")).toHaveLength(1);
  expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Name", "City", "Role", "Team"]);
});

test("no rows on a phone shows only the empty message", async () => {
  window.innerWidth = 400;
  renderTable({ groups: loaded([{ key: null, label: null, rows: [] }]) });

  expect(await screen.findByText("No people yet")).toBeDefined();
  expect(screen.queryByRole("list")).toBeNull();
});

test("a sortable header is a button that sorts by it and says how the list is sorted; other headers stay plain", async () => {
  const onSort = vi.fn();
  const sortable = columns.map((column) => (column.id === "role" ? column : { ...column, sortable: true }));
  renderTable({ columns: sortable, sort: { field: "name", direction: "desc" }, onSort });

  const name = await screen.findByRole("columnheader", { name: "Name" });
  expect(name.getAttribute("aria-sort")).toBe("descending");
  expect(screen.getByRole("columnheader", { name: "City" }).getAttribute("aria-sort")).toBeNull();
  const role = screen.getByRole("columnheader", { name: "Role" });
  expect(within(role).queryByRole("button")).toBeNull();
  expect(role.getAttribute("aria-sort")).toBeNull();

  fireEvent.click(within(name).getByRole("button", { name: "Name" }));
  fireEvent.click(screen.getByRole("button", { name: "City" }));
  expect(onSort.mock.calls).toEqual([["name"], ["city"]]);
});

test("headers stay plain without onSort", async () => {
  renderTable({ columns: columns.map((column) => ({ ...column, sortable: true })), sort: { field: "name", direction: "asc" } });

  await screen.findByRole("table");
  expect(screen.queryAllByRole("button")).toEqual([]);
});

const grouped: TableGroup<Person>[] = [{ key: "core", label: "Core", rows: [people[0] as Person] }];

test("the grouped field's column is left out of the table, the band names it", async () => {
  renderTable({ groups: loaded(grouped), groupedBy: "team" });

  expect((await screen.findAllByRole("columnheader")).map((cell) => cell.textContent)).toEqual(["Name", "City", "Role"]);
  expect(
    within(screen.getAllByRole("row")[2] as HTMLElement)
      .getAllByRole("cell")
      .map((cell) => cell.textContent),
  ).toEqual(["Ada", "London", "Engineer"]);
});

test("the grouped field's value is left out of a stacked row", async () => {
  window.innerWidth = 400;
  const flagged = columns.map((column) => (column.id === "team" ? { ...column, fact: true } : column));
  renderTable({ groups: loaded(grouped), columns: flagged, groupedBy: "team" });

  const row = (await screen.findAllByRole("listitem"))[0] as HTMLElement;
  expect(row.textContent).toBe("AdaLondon");
});

test("a stacked row's side values share one capped column that each line fills, and an empty one leaves its line empty", async () => {
  window.innerWidth = 400;
  renderTable({ columns: columns.map((column) => (column.id === "team" ? { ...column, cell: () => <>{""}</> } : column)) });

  const row = (await screen.findAllByRole("listitem"))[0] as HTMLElement;
  const lines = [...row.querySelectorAll("[data-slot=stacked-fact]")];
  expect(lines.map((line) => line.textContent)).toEqual(["Engineer", ""]);
  expect(lines[1]?.matches(":empty")).toBe(true);
  const side = lines[0]?.parentElement;
  expect(side?.className).toContain("max-w-stacked-fact");
  expect(lines.some((line) => /max-w|ml-auto/.test(line.className))).toBe(false);
});

const box = (name: string) => screen.getByRole("checkbox", { name });

test("each row's box is named after its record, and Select all picks every row, reading as mixed when some are picked", async () => {
  renderTable({}, { selectable: true });

  const all = await screen.findByRole("checkbox", { name: copy.lists.bulk.selectAll });
  expect(within(screen.getAllByRole("row")[0] as HTMLElement).getByRole("checkbox")).toBe(all);
  expect(screen.getByRole("columnheader", { name: "Name" })).toBeDefined();
  expect(all.getAttribute("aria-checked")).toBe("false");
  fireEvent.click(box(copy.common.components.selectRow("Ada")));
  expect(box(copy.common.components.selectRow("Ada")).getAttribute("aria-checked")).toBe("true");
  expect(all.getAttribute("aria-checked")).toBe("mixed");
  expect(screen.getAllByRole("row")[1]?.getAttribute("data-state")).toBe("selected");

  fireEvent.click(all);
  expect(box(copy.common.components.selectRow("Grace")).getAttribute("aria-checked")).toBe("true");
  expect(all.getAttribute("aria-checked")).toBe("true");
  fireEvent.click(all);
  expect(box(copy.common.components.selectRow("Ada")).getAttribute("aria-checked")).toBe("false");
  expect(box(copy.common.components.selectRow("Grace")).getAttribute("aria-checked")).toBe("false");
});

const follows = (from: Element, to: Element) => (from.compareDocumentPosition(to) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

test("in the table a row's box rests in the gutter before its lead, which sits at the content edge, and a press on the lead keeps its own click: it opens nothing and picks nothing", async () => {
  const onLead = vi.fn();
  const lead = (person: Person) => (
    <button type="button" onClick={() => onLead(person.id)}>
      {`Star ${person.name}`}
    </button>
  );
  const router = renderTable({ lead }, { selectable: true });

  const star = await screen.findByRole("button", { name: "Star Grace" });
  const grace = box(copy.common.components.selectRow("Grace"));
  expect(follows(grace, star)).toBe(true);
  expect(grace.closest("[data-select-gutter]")).not.toBeNull();
  expect(follows(star, screen.getByRole("link", { name: "Grace" }))).toBe(true);
  expect(star.tabIndex).toBe(0);

  fireEvent.click(box(copy.common.components.selectRow("Ada")));
  fireEvent.click(star);
  expect(onLead).toHaveBeenCalledExactlyOnceWith("p2");
  expect(grace.getAttribute("aria-checked")).toBe("false");
  expect(router.state.location.pathname).toBe("/");
  fireEvent.click(grace);
  expect(grace.getAttribute("aria-checked")).toBe("true");
});

test("in a stacked row with a lead only the lead shows at rest; once picking starts the box takes the lead's place and a tap picks the row", async () => {
  window.innerWidth = 400;
  const router = renderTable({ lead: (person) => <button type="button">{`Star ${person.name}`}</button> }, { selectable: true });

  await screen.findByRole("button", { name: "Star Grace" });
  expect(screen.queryByRole("checkbox", { name: copy.common.components.selectRow("Grace") })).toBeNull();

  act(() => start());

  const grace = box(copy.common.components.selectRow("Grace"));
  expect(screen.queryByRole("button", { name: "Star Grace" })).toBeNull();
  expect(grace.closest("[data-slot=stacked-row]")?.querySelector("[data-row-lead]")).toBeNull();
  expect(router.container.querySelector("[data-slot=table-frame]")?.hasAttribute("data-picking")).toBe(true);
  fireEvent.click(screen.getByRole("link", { name: "Grace" }));
  expect(grace.getAttribute("aria-checked")).toBe("true");
  expect(router.state.location.pathname).toBe("/");
});

test("the title header keeps the lead's room, so it lines up with the titles under it", async () => {
  renderTable({ lead: () => <button type="button">Star</button> });

  const head = await screen.findByRole("columnheader", { name: "Name" });
  expect(head.querySelector("[data-row-lead]")?.getAttribute("aria-hidden")).toBe("true");
  expect(screen.getAllByRole("row")[1]?.querySelector("[data-row-lead]")).not.toBeNull();
});

test.each([
  ["a desktop", undefined],
  ["a phone", 400],
])("on %s the bar comes in the page right after Select all, ahead of the rows, so Tab reaches it next", async (_, width) => {
  if (width) window.innerWidth = width;
  renderTable({ bar: <button type="button">Act</button> }, { selectable: true });

  const bar = await screen.findByRole("button", { name: "Act" });
  act(() => start());
  const first = box(copy.common.components.selectRow("Ada"));
  expect(follows(bar, first)).toBe(true);
  const all = screen.queryByRole("checkbox", { name: copy.lists.bulk.selectAll });
  if (!width) expect(all && follows(all, bar)).toBe(true);
});

test("a box click picks its row and does not open it", async () => {
  const router = renderTable({}, { selectable: true });

  fireEvent.click(await screen.findByRole("checkbox", { name: copy.common.components.selectRow("Grace") }));

  expect(box(copy.common.components.selectRow("Grace")).getAttribute("aria-checked")).toBe("true");
  expect(router.state.location.pathname).toBe("/");
});

const touch = { pointerType: "touch", isPrimary: true, button: 0 };

function holdOn(target: Element) {
  fireEvent.pointerDown(target, { ...touch, clientX: 10, clientY: 10 });
  act(() => vi.advanceTimersByTime(holdToPick));
  fireEvent.pointerUp(target, touch);
  fireEvent.click(target);
}

const pickedState = (name: string) => screen.queryByRole("checkbox", { name: copy.common.components.selectRow(name) })?.getAttribute("aria-checked") ?? "none";

test.each([
  ["a phone", 400, undefined],
  ["a phone, rows with a lead", 400, () => <button type="button">Star</button>],
  ["a wide touch screen", undefined, undefined],
])("on %s no row rests with a box; a hold picks a row and starts picking, a tap then picks or unpicks a row instead of opening it, and unpicking the last ends it", async (_, width, lead) => {
  if (width) window.innerWidth = width;
  else touchOnly();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    const router = renderTable({ lead }, { selectable: true });
    const grace = await vi.waitFor(() => screen.getByRole("link", { name: "Grace" }));
    expect(screen.queryByRole("checkbox")).toBeNull();

    holdOn(grace);
    expect(pickedState("Grace")).toBe("true");
    expect(pickedState("Ada")).toBe("false");
    fireEvent.click(screen.getByRole("link", { name: "Ada" }));
    expect(pickedState("Ada")).toBe("true");
    fireEvent.click(screen.getByRole("link", { name: "Ada" }));
    fireEvent.click(screen.getByRole("link", { name: "Grace" }));
    expect(router.state.location.pathname).toBe("/");
    expect(screen.queryByRole("checkbox")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

const cityEdit: NonNullable<DataTableProps<Person>["cellEdit"]> = {
  mode: (_, columnId) => (columnId === "city" ? "inline" : false),
  label: (person) => `Edit City for ${person.name}`,
  onToggle: () => {},
  renderInline: () => <input aria-label="City" />,
  renderPopover: () => null,
};

test("on a wide touch screen a hold on an editable cell picks its row, a tap on one then picks too, and with nothing picked a tap edits", async () => {
  touchOnly();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    renderTable({ cellEdit: cityEdit }, { selectable: true });
    const cellOf = (name: string) => screen.getByRole("button", { name: `Edit City for ${name}` });
    await vi.waitFor(() => cellOf("Grace"));

    holdOn(cellOf("Grace"));
    expect(pickedState("Grace")).toBe("true");
    fireEvent.click(cellOf("Ada"));
    expect(pickedState("Ada")).toBe("true");
    expect(screen.queryByRole("textbox", { name: "City" })).toBeNull();

    fireEvent.click(cellOf("Ada"));
    fireEvent.click(cellOf("Grace"));
    fireEvent.click(cellOf("Grace"));
    expect(screen.getByRole("textbox", { name: "City" })).toBeDefined();
  } finally {
    vi.useRealTimers();
  }
});

function TickedTable(props: Partial<DataTableProps<Person>>) {
  const [done, setDone] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setDone(true)}>
        Tick Ada
      </button>
      <PeopleTable {...props} done={(person) => done && person.id === "p1"} />
    </>
  );
}

test("a row done by a tick is struck while the other rows keep their links, and with them focus", async () => {
  renderTable({}, { Table: TickedTable });
  const grace = await screen.findByRole("link", { name: "Grace" });
  act(() => grace.focus());

  fireEvent.click(screen.getByRole("button", { name: "Tick Ada" }));

  expect(screen.getByRole("link", { name: "Ada" }).className).toContain("line-through");
  expect(document.activeElement).toBe(grace);
});

function touchOnly() {
  const real = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query) => (query === "(any-hover: hover)" ? { ...real(query), matches: false } : real(query)));
}

const frameOf = (router: { container: HTMLElement }) => router.container.querySelector("[data-slot=table-frame]");

test.each([
  ["with a row lead", () => <button type="button">Star</button>],
  ["with none", undefined],
])("on a desktop %s every box rests in the gutter, out of sight until its row is hovered or focused or something is picked, so no title moves", async (_, lead) => {
  const router = renderTable({ lead }, { selectable: true });
  const link = await screen.findByRole("link", { name: "Grace" });
  const titleCell = link.closest("td") as HTMLElement;
  expect(within(titleCell).getByRole("checkbox").closest("[data-select-gutter]")).not.toBeNull();
  expect(screen.getByRole("checkbox", { name: copy.lists.bulk.selectAll }).closest("[data-select-gutter]")).not.toBeNull();
  expect(frameOf(router)?.hasAttribute("data-quiet-boxes")).toBe(true);
  expect(frameOf(router)?.hasAttribute("data-picking")).toBe(false);

  fireEvent.click(box(copy.common.components.selectRow("Grace")));
  expect(frameOf(router)?.hasAttribute("data-picking")).toBe(true);
  cleanup();

  renderTable({ lead });
  await screen.findByRole("link", { name: "Grace" });
  expect(document.querySelector("[data-quiet-boxes]")).toBeNull();
});

test("the rule that hides a resting box leaves it in sight on a hovered or focused row and while picking", () => {
  const css = readFileSync(`${import.meta.dirname}/../index.css`, "utf8");
  expect(css).toContain('[data-quiet-boxes]:not([data-picking]) :is(tr, li):not(:hover, :has(:focus-visible)) :is([data-select="row"], [data-select="all"]) {\n  opacity: 0;');
});

test.each([
  ["a stacked row", 400],
  ["the table", undefined],
])("a touch hold on %s picks it, and the tap that ends the hold neither opens nor unpicks it", async (_, width) => {
  if (width) window.innerWidth = width;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    const router = renderTable({}, { selectable: true });
    const grace = await vi.waitFor(() => screen.getByRole("link", { name: "Grace" }));

    fireEvent.pointerDown(grace, { ...touch, clientX: 10, clientY: 10 });
    act(() => vi.advanceTimersByTime(holdToPick));
    fireEvent.pointerUp(grace, touch);
    fireEvent.click(grace);

    expect(box(copy.common.components.selectRow("Grace")).getAttribute("aria-checked")).toBe("true");
    expect(router.state.location.pathname).toBe("/");
  } finally {
    vi.useRealTimers();
  }
});

test("a touch hold picks nothing when it moves, when it is let go early, or with a mouse", async () => {
  window.innerWidth = 400;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    renderTable({ lead: () => <button type="button">Star</button> }, { selectable: true });
    const grace = await vi.waitFor(() => screen.getByRole("link", { name: "Grace" }));

    fireEvent.pointerDown(grace, { ...touch, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(grace, { ...touch, clientX: 10, clientY: 40 });
    act(() => vi.advanceTimersByTime(holdToPick));
    fireEvent.pointerDown(grace, { ...touch, clientX: 10, clientY: 10 });
    act(() => vi.advanceTimersByTime(holdToPick / 2));
    fireEvent.pointerUp(grace, touch);
    act(() => vi.advanceTimersByTime(holdToPick));
    fireEvent.pointerDown(grace, { pointerType: "mouse", isPrimary: true, button: 0 });
    act(() => vi.advanceTimersByTime(holdToPick));
    expect(pickedState("Grace")).not.toBe("true");
  } finally {
    vi.useRealTimers();
  }
});

test("on a phone a row opens on a tap while nothing is picked", async () => {
  window.innerWidth = 400;
  const router = renderTable({}, { selectable: true });

  fireEvent.click(await screen.findByText("Admiral"));

  await waitFor(() => expect(router.state.location.pathname).toBe("/people/p2"));
});

const drawn: string[] = [];
const teamOption = (id: string, name: string): Option => ({ id, name, position: 0, color: "", extras: {} });
const teamField = { key: "team", label: "Team", kind: "singleOption", list: "organization-kinds" } as const;
const countedColumns: DataTableColumn<Person>[] = [
  {
    id: "name",
    header: "Name",
    minWidth: 200,
    primary: true,
    cell: (person) => {
      drawn.push(person.id);
      return person.name;
    },
  },
  ...columns.filter((column) => column.id !== "name" && column.id !== "team"),
  { id: "team", header: "Team", minWidth: 100, cell: (person, plain) => <OptionCell field={teamField} value={person.team} plain={plain} /> },
];

interface Shown {
  groups: TableGroup<Person>[];
  columns: DataTableColumn<Person>[];
  groupedBy: string | null;
  teams: Option[];
}

let show: (change: Partial<Shown>) => void = () => {};

const personId = (person: Person) => person.id;
const personLink = (person: Person) => `/people/${person.id}`;

function ChangingTable({ initial }: { initial: Shown }) {
  const [shown, setShown] = useState(initial);
  show = (change) => setShown((current) => ({ ...current, ...change }));
  const sourceOf = useMemo(
    () => (): OptionSource => ({ definition: organizationKindsList, options: { data: shown.teams, error: null, failureReason: null, isFetching: false }, hexOf: () => undefined }),
    [shown.teams],
  );
  return (
    <OptionSources.Provider value={sourceOf}>
      <SelectableTable groups={loaded(shown.groups)} columns={shown.columns} groupedBy={shown.groupedBy} rowId={personId} rowLink={personLink} />
    </OptionSources.Provider>
  );
}

function renderChanging(initial: Partial<Shown> = {}) {
  const teams = [teamOption("Core", "Core"), teamOption("Navy", "Navy")];
  const root = createRootRoute({ component: () => <ChangingTable initial={{ groups: oneGroup, columns: countedColumns, groupedBy: null, teams, ...initial }} /> });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(<RouterProvider router={router} />);
}

const rowTexts = () =>
  screen.getAllByRole("row").flatMap((row) =>
    within(row).queryAllByRole("cell").length
      ? [
          within(row)
            .getAllByRole("cell")
            .map((cell) => cell.textContent),
        ]
      : [],
  );

test.each([
  ["a wide screen", desktopWidth],
  ["a phone", 400],
])("on %s, picking a row redraws that row alone; a changed record redraws its row; a renamed option shows in its rows", async (_, width) => {
  window.innerWidth = width;
  renderChanging();
  await screen.findByRole("link", { name: "Ada" });
  act(() => start());
  await screen.findByRole("checkbox", { name: "Select Ada" });
  drawn.length = 0;

  fireEvent.click(box("Select Grace"));
  expect(drawn).toContain("p2");
  expect(drawn).not.toContain("p1");

  drawn.length = 0;
  act(() => show({ groups: [{ key: null, label: null, rows: [{ ...(people[0] as Person), city: "Paris" }, people[1] as Person] }] }));
  expect(drawn).toContain("p1");
  expect(drawn).not.toContain("p2");
  expect(screen.getByText("Paris")).toBeDefined();

  act(() => show({ teams: [teamOption("Core", "Core team"), teamOption("Navy", "Navy")] }));
  expect(screen.getByText("Core team")).toBeDefined();
});

test("a hidden column or a new grouping redraws every row's cells at once, while the records stay the same", async () => {
  const byTeam: TableGroup<Person>[] = [
    { key: "Core", label: "Core", rows: [people[0] as Person] },
    { key: "Navy", label: "Navy", rows: [people[1] as Person] },
  ];
  renderChanging({ groups: byTeam, groupedBy: "team" });
  await screen.findByRole("checkbox", { name: "Select Ada" });
  expect(rowTexts()).toEqual([
    ["Ada", "London", "Engineer"],
    ["Grace", "New York", "Admiral"],
  ]);

  act(() => show({ columns: countedColumns.filter((column) => column.id !== "city") }));
  expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Name", "Role"]);
  expect(rowTexts()).toEqual([
    ["Ada", "Engineer"],
    ["Grace", "Admiral"],
  ]);

  act(() => show({ groupedBy: "role" }));
  expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Name", "Team"]);
  expect(rowTexts()).toEqual([
    ["Ada", "Core"],
    ["Grace", "Navy"],
  ]);
});

const crowd: Person[] = Array.from({ length: 1000 }, (_, index) => ({ id: `c${index}`, name: `Person ${index}`, city: "Lyon", role: "Clerk", team: "Ops" }));
const crowdIds = crowd.map((person) => person.id);

function CrowdTable() {
  const selection = useRowSelection(crowdIds, null, personName);
  return (
    <>
      <output>{selection.ids.length}</output>
      <PeopleTable groups={loaded([{ key: null, label: null, rows: crowd }])} selection={selection} rowId={personId} rowLink={personLink} />
    </>
  );
}

function renderCrowd() {
  const root = createRootRoute({ component: CrowdTable });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(<RouterProvider router={router} />);
}

const picked = () => Number(screen.getByRole("status").textContent);

function scrollRows(top: number) {
  const box = document.querySelector<HTMLElement>("[data-slot=table-container]") as HTMLElement;
  act(() => {
    box.scrollTop = top;
    fireEvent.scroll(box);
  });
}

test("a long list draws only the rows near the screen, and tells assistive tech the whole count", async () => {
  renderCrowd();

  await screen.findByRole("checkbox", { name: "Select Person 0" });
  const rows = document.querySelectorAll("tbody tr[data-row]");
  expect(rows.length).toBeGreaterThan(10);
  expect(rows.length).toBeLessThan(100);
  expect(screen.queryByText("Person 999")).toBeNull();
  expect(screen.getByRole("table").getAttribute("aria-rowcount")).toBe("1001");
  expect(rows[1]?.getAttribute("aria-rowindex")).toBe("3");

  scrollRows(999 * 40);
  expect(screen.getByText("Person 999").closest("tr")?.getAttribute("aria-rowindex")).toBe("1001");
  expect(screen.queryByText("Person 0")).toBeNull();
});

test("below md a long list draws only the rows near the screen, each saying its place in the whole list", async () => {
  window.innerWidth = 400;
  renderCrowd();

  const items = await screen.findAllByRole("listitem");
  expect(items.length).toBeLessThan(100);
  expect(items[0]?.getAttribute("aria-setsize")).toBe("1000");
  expect(items[1]?.getAttribute("aria-posinset")).toBe("2");
});

test("below md a list that starts down the page leaves no gap above its first row", async () => {
  window.innerWidth = 400;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 200 } as DOMRect);
  renderCrowd();

  const first = (await screen.findAllByRole("listitem"))[0];
  expect(first?.previousElementSibling).toBeNull();
  expect(first?.parentElement?.previousElementSibling).toBeNull();
});

test("Select all picks rows that are not drawn; the focused row stays drawn while scrolled away", async () => {
  renderCrowd();

  fireEvent.click(await screen.findByRole("checkbox", { name: copy.lists.bulk.selectAll }));
  expect(picked()).toBe(bulkLimit);
  fireEvent.click(screen.getByRole("checkbox", { name: copy.lists.bulk.selectAll }));
  expect(picked()).toBe(0);

  const first = box("Select Person 0");
  act(() => first.focus());
  fireEvent.click(first);
  scrollRows(900 * 40);
  expect(screen.queryByText("Person 450")).toBeNull();
  expect(document.activeElement).toBe(box("Select Person 0"));
});

test("scrolling the table draws new rows without reading the head's height again", async () => {
  renderCrowd();
  await screen.findByRole("checkbox", { name: "Select Person 0" });
  const reads = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get");
  const headReads = () => reads.mock.contexts.filter((element) => (element as HTMLElement).tagName === "THEAD").length;

  for (const step of [1, 2, 3]) scrollRows(step * 300 * 40);
  expect(screen.getByText("Person 900")).toBeDefined();
  expect(headReads()).toBe(0);
});

test("below md scrolling the list draws new rows without measuring where the list starts again", async () => {
  window.innerWidth = 400;
  renderCrowd();
  await screen.findAllByRole("listitem");
  const reads = vi.spyOn(Element.prototype, "getBoundingClientRect");
  const listTopReads = () => reads.mock.contexts.filter((element) => (element as Element).querySelector?.(":scope > ul") !== null).length;

  for (const step of [1, 2, 3]) {
    act(() => {
      Object.defineProperty(window, "scrollY", { value: step * 300 * 72, configurable: true });
      fireEvent.scroll(window);
    });
  }
  expect(listTopReads()).toBe(0);
  expect(screen.queryByText("Person 0")).toBeNull();
});

test("an addRow sits at aria-rowindex 2, increments aria-rowcount, and shifts data rows down by one", async () => {
  renderTable({ addRow: <input aria-label="Add person" /> });

  const table = await screen.findByRole("table");
  expect(table.getAttribute("aria-rowcount")).toBe("4");
  const rows = within(table).getAllByRole("row");
  expect(rows.map((row) => row.getAttribute("aria-rowindex"))).toEqual(["1", "2", "3", "4"]);
  expect(within(rows[1] as HTMLElement).getByRole("textbox", { name: "Add person" })).toBeDefined();
});

const waiting = { data: undefined, error: null, failureReason: null, isFetching: true, refetch: onRetry };
const failed = { ...waiting, error: new ApiError("The database is down.", 500), isFetching: false };

let answer: (groups: DataTableProps<Person>["groups"]) => void = () => {};

function AddingTable(props: Partial<DataTableProps<Person>>) {
  const [groups, setGroups] = useState<DataTableProps<Person>["groups"]>(waiting);
  answer = (next) => act(() => setGroups(next));
  return <PeopleTable addRow={<input aria-label="Add person" />} {...props} groups={groups} />;
}

async function typeInAddRow() {
  const input = (await screen.findByRole("textbox", { name: "Add person" })) as HTMLInputElement;
  act(() => input.focus());
  fireEvent.change(input, { target: { value: "Edsger" } });
  input.setSelectionRange(2, 2);
  return () => {
    expect(screen.getByRole("textbox", { name: "Add person" })).toBe(input);
    expect(document.activeElement).toBe(input);
    expect([input.value, input.selectionStart]).toEqual(["Edsger", 2]);
  };
}

test.each([
  ["a desktop", desktopWidth],
  ["a phone", 400],
])("on %s the add row is there while the rows load, on a load error and over the rows, and keeps its text and focus", async (_, width) => {
  window.innerWidth = width;
  renderTable({}, { Table: AddingTable });

  const stays = await typeInAddRow();
  expect(screen.getByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  answer(failed);
  expect(screen.getByRole("alert")).toBeDefined();
  stays();
  answer(loaded(oneGroup));
  expect(screen.getByText("Ada")).toBeDefined();
  stays();
  answer(loaded([]));
  expect(screen.getByText("No people yet")).toBeDefined();
  stays();
});

test("the add row keeps its text and focus when the table turns into phone rows and back", async () => {
  renderTable({}, { Table: AddingTable });
  const stays = await typeInAddRow();

  for (const [width, role] of [
    [400, "list"],
    [desktopWidth, "table"],
  ] as const) {
    window.innerWidth = width;
    answer(loaded(oneGroup));
    expect(screen.getByRole(role)).toBeDefined();
    stays();
  }
});
