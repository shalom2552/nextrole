import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { UsersIcon } from "lucide-react";
import { afterEach, expect, test, vi } from "vitest";
import { ApiError } from "../api/client";
import { EmptyState } from "./EmptyState";
import { type DataTableColumn, DataTable, type DataTableProps } from "./DataTable";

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
  window.innerWidth = desktopWidth;
});

const onRetry = vi.fn();

function loaded(rows: Person[]) {
  return { data: rows, error: null, isFetching: false, refetch: onRetry };
}

function renderTable(props: Partial<DataTableProps<Person>> = {}) {
  const root = createRootRoute({
    notFoundComponent: () => null,
    component: () => (
      <DataTable
        query={loaded(people)}
        columns={columns}
        rowId={(person) => person.id}
        rowLink={(person) => `/people/${person.id}`}
        errorTitle="Couldn't load people"
        empty={<EmptyState icon={UsersIcon} title="No people yet" description="People you add show up here." />}
        {...props}
      />
    ),
  });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(<RouterProvider router={router} />);
  return router;
}

test("a row per record, a column per column, the primary cell links to the record", async () => {
  renderTable();

  const rows = await screen.findAllByRole("row");
  expect(within(rows[0] as HTMLElement).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
    "Name",
    "City",
    "Role",
    "Team",
  ]);
  expect(within(rows[2] as HTMLElement).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
    "Grace",
    "New York",
    "Admiral",
    "Navy",
  ]);
  expect(within(rows[1] as HTMLElement).getByRole("link").getAttribute("href")).toBe("/people/p1");
  expect(within(rows[1] as HTMLElement).getByRole("link").textContent).toBe("Ada");
});

test("columns share the table's width in proportion to their minimums; it scrolls only below their sum", async () => {
  renderTable();

  const table = await screen.findByRole("table");
  expect(table.style.minWidth).toBe("500px");
  expect([...table.querySelectorAll("col")].map((col) => col.style.width)).toEqual(["40%", "20%", "20%", "20%"]);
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
  open.mockRestore();
});

test("a button inside a row keeps its own click", async () => {
  const onClick = vi.fn();
  const withButton: DataTableColumn<Person>[] = [
    ...columns.slice(0, 1),
    { id: "star", header: "Star", minWidth: 100, cell: () => <button type="button" onClick={onClick}>Star</button> },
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

test("below md a click anywhere on a row opens it", async () => {
  window.innerWidth = 500;
  const router = renderTable();

  fireEvent.click(await screen.findByText("Admiral"));

  await waitFor(() => expect(router.state.location.pathname).toBe("/people/p2"));
});

test("no rows shows the empty message", async () => {
  renderTable({ query: loaded([]) });

  expect(await screen.findByText("No people yet")).toBeDefined();
  expect(screen.queryByRole("table")).toBeNull();
});

test("loading shows a placeholder and no rows", async () => {
  renderTable({ query: { data: undefined, error: null, isFetching: true, refetch: onRetry } });

  expect(await screen.findByRole("status", { name: "Loading" })).toBeDefined();
  expect(screen.queryByText("No people yet")).toBeNull();
});

test("an error names what failed, keeps the server text as detail and retries", async () => {
  renderTable({ query: { data: undefined, error: new ApiError("The server is down.", 503), isFetching: false, refetch: onRetry } });

  expect(await screen.findByText("Couldn't load people")).toBeDefined();
  expect(screen.getByText("The server is down.")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("No people yet")).toBeNull();
});
