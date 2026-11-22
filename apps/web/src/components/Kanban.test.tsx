import { copy } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { InboxIcon } from "lucide-react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApiError } from "../api/client";
import { EmptyState } from "./EmptyState";
import { Kanban, type KanbanColumn, type KanbanProps } from "./Kanban";

interface Task {
  id: string;
  name: string;
}

const tasks: Task[] = [
  { id: "t1", name: "Paint the fence" },
  { id: "t2", name: "Fix the gate" },
  { id: "t3", name: "Mow the lawn" },
];

const onRetry = vi.fn();

function loaded<T>(data: T) {
  return { data, error: null, isFetching: false, refetch: onRetry };
}

const board: KanbanColumn<Task>[] = [
  { key: "todo", label: "Todo", color: "#ff0000", rows: [tasks[0] as Task, tasks[1] as Task], droppable: true },
  { key: "doing", label: "Doing", rows: [tasks[2] as Task], droppable: true },
  { key: "done", label: "Done", rows: [], droppable: true },
  { key: null, label: "No status", rows: [], droppable: true },
];

const taskId = (task: Task) => task.id;
const taskLink = (task: Task) => `/tasks/${task.id}`;
const taskName = (task: Task) => task.name;

function renderBoard(props: Partial<KanbanProps<Task>> = {}) {
  const onMove = vi.fn();
  const root = createRootRoute({
    notFoundComponent: () => null,
    component: () => (
      <Kanban
        columns={loaded(board)}
        rowId={taskId}
        rowLink={taskLink}
        rowName={taskName}
        card={taskName}
        onMove={onMove}
        errorTitle="Couldn't load tasks"
        {...props}
      />
    ),
  });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(<RouterProvider router={router} />);
  return Object.assign(router, { onMove });
}

const columnHeight = 600;
let restoreHeight: () => void = () => {};

beforeEach(() => {
  const clientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.hasAttribute("data-kanban-column-scroller") ? columnHeight : (clientHeight?.get?.call(this) ?? 0);
    },
  });
  restoreHeight = () => {
    if (clientHeight) Object.defineProperty(HTMLElement.prototype, "clientHeight", clientHeight);
  };
});

afterEach(() => {
  restoreHeight();
  onRetry.mockClear();
});

function box(x: number, y: number, width: number, height: number): DOMRect {
  return { x, y, left: x, top: y, right: x + width, bottom: y + height, width, height, toJSON: () => ({}) };
}

function placeBoard() {
  return vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const column = this.closest("[data-slot=kanban-column]");
    const x = column ? [...document.querySelectorAll("[data-slot=kanban-column]")].indexOf(column) * 300 : 0;
    if (this.matches("[data-slot=kanban-column]")) return box(x, 0, 288, columnHeight);
    if (this.matches("[data-slot=kanban-card]")) {
      const index = Number(this.closest("[data-index]")?.getAttribute("data-index") ?? 0);
      return box(x + 6, 40 + index * 80, 276, 70);
    }
    const overlay = this.closest<HTMLElement>("[style*='position: fixed']")?.style;
    if (overlay) return box(Number.parseFloat(overlay.left), Number.parseFloat(overlay.top), Number.parseFloat(overlay.width), Number.parseFloat(overlay.height));
    return box(0, 0, 0, 0);
  });
}

async function drag(name: string, keys: readonly string[]) {
  const card = await screen.findByRole("link", { name });
  const placed = placeBoard();
  card.focus();
  const said: string[] = [];
  for (const code of keys) {
    fireEvent.keyDown(document.activeElement ?? card, { code });
    await new Promise((resolve) => setTimeout(resolve, 20));
    said.push(document.querySelector("[id^='DndLiveRegion']")?.textContent ?? "");
  }
  placed.mockRestore();
  return said;
}

test("a column per column given, in order, each named by its label and count, empty ones too; each card links to its record", async () => {
  renderBoard();

  const lists = await screen.findAllByRole("list");
  expect(lists.map((list) => list.getAttribute("aria-labelledby")?.split(" ").map((id) => document.getElementById(id)?.textContent))).toEqual([
    ["Todo", "2"],
    ["Doing", "1"],
    ["Done", "0"],
    ["No status", "0"],
  ]);
  const todo = lists[0] as HTMLElement;
  expect(within(todo).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
    ["Paint the fence", "/tasks/t1"],
    ["Fix the gate", "/tasks/t2"],
  ]);
});

test("a click on a card opens its record", async () => {
  const router = renderBoard();

  fireEvent.click(await screen.findByRole("link", { name: "Mow the lawn" }));

  await waitFor(() => expect(router.state.location.pathname).toBe("/tasks/t3"));
});

test("Space, Right, Space moves a card to the next column", async () => {
  const { onMove } = renderBoard();

  await drag("Paint the fence", ["Space", "ArrowRight", "Space"]);

  expect(onMove.mock.calls).toEqual([[tasks[0], "doing"]]);
});

test("a card moved onto the column for no value moves to no value", async () => {
  const { onMove } = renderBoard();

  await drag("Mow the lawn", ["Space", "ArrowRight", "ArrowRight", "Space"]);

  expect(onMove.mock.calls).toEqual([[tasks[2], null]]);
});

test("moving by keyboard announces the card and the column it is over, never an id", async () => {
  renderBoard();

  const said = await drag("Paint the fence", ["Space", "ArrowRight", "Space"]);

  expect(said[0]).toBe(copy.lists.kanban.pickedUp("Paint the fence", "Todo"));
  expect(said[1]).toBe(copy.lists.kanban.over("Paint the fence", "Doing"));
  expect(said[2]).toBe(copy.lists.kanban.dropped("Paint the fence", "Doing"));
  expect(said.join(" ")).not.toContain("t1");
  expect(said.join(" ")).not.toContain("doing");
});

test("Escape puts the card back and says so; a drop on its own column moves nothing", async () => {
  const { onMove } = renderBoard();

  const cancelled = await drag("Paint the fence", ["Space", "ArrowRight", "Escape"]);
  await drag("Fix the gate", ["Space", "Space"]);

  expect(cancelled[2]).toBe(copy.lists.kanban.cancelled("Paint the fence", "Todo"));
  expect(onMove).not.toHaveBeenCalled();
});

test("a column that takes no drops is skipped by the keyboard", async () => {
  const shut = board.map((column) => (column.key === "doing" ? { ...column, droppable: false } : column));
  const { onMove } = renderBoard({ columns: loaded(shut) });

  await drag("Paint the fence", ["Space", "ArrowRight", "Space"]);

  expect(onMove.mock.calls).toEqual([[tasks[0], "done"]]);
});

test("a column that takes no drops refuses a card, which stays where it was", async () => {
  const last = [board[0] as KanbanColumn<Task>, { ...(board[1] as KanbanColumn<Task>), droppable: false }];
  const { onMove } = renderBoard({ columns: loaded(last) });

  const said = await drag("Fix the gate", ["Space", "ArrowRight", "Space"]);

  expect(onMove).not.toHaveBeenCalled();
  expect(said[2]).toBe(copy.lists.kanban.dropped("Fix the gate", "Todo"));
});

test("a mouse drag onto a column that takes no drops moves nothing; onto one that does it moves the card", async () => {
  const shut = board.map((column) => (column.key === "doing" ? { ...column, droppable: false } : column));
  const { onMove } = renderBoard({ columns: loaded(shut) });
  const card = await screen.findByRole("link", { name: "Paint the fence" });
  const placed = placeBoard();
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  const dragTo = async (x: number) => {
    fireEvent.mouseDown(card, { button: 0, clientX: 100, clientY: 70 });
    fireEvent.mouseMove(document, { clientX: 120, clientY: 70 });
    await settle();
    fireEvent.mouseMove(document, { clientX: x, clientY: 200 });
    await settle();
    fireEvent.mouseUp(document, { clientX: x, clientY: 200 });
    await settle();
  };

  await dragTo(450);
  expect(onMove).not.toHaveBeenCalled();
  await dragTo(750);
  placed.mockRestore();

  expect(onMove.mock.calls).toEqual([[tasks[0], "done"]]);
});

function MovingBoard({ fails = false }: { fails?: boolean }) {
  const [columns, setColumns] = useState(board);
  const move = (row: Task, to: string | null) => {
    setColumns((before) => before.map((column) => ({ ...column, rows: column.key === to ? [...column.rows, row] : column.rows.filter((other) => other !== row) })));
    if (fails) setTimeout(() => setColumns(board), 50);
  };
  return <Kanban columns={loaded(columns)} rowId={taskId} rowLink={taskLink} rowName={taskName} card={taskName} onMove={move} errorTitle="Couldn't load tasks" />;
}

test("after a keyboard move the card keeps focus in its new column", async () => {
  const root = createRootRoute({ component: MovingBoard });
  render(<RouterProvider router={createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) })} />);

  await drag("Paint the fence", ["Space", "ArrowRight", "Space"]);

  const doing = screen.getByRole("list", { name: "Doing 2" });
  await waitFor(() => expect(document.activeElement).toBe(within(doing).getByRole("link", { name: "Paint the fence" })));
});

test("a card that goes back after its move failed keeps focus", async () => {
  const root = createRootRoute({ component: () => <MovingBoard fails /> });
  render(<RouterProvider router={createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) })} />);

  await drag("Paint the fence", ["Space", "ArrowRight", "Space"]);

  await waitFor(() => expect(screen.getByRole("list", { name: "Todo 2" })).toBeDefined());
  const todo = screen.getByRole("list", { name: "Todo 2" });
  await waitFor(() => expect(document.activeElement).toBe(within(todo).getByRole("link", { name: "Paint the fence" })));
});

test("a column of 500 cards draws only the cards near the screen and says the whole count", async () => {
  const many = Array.from({ length: 500 }, (_, index) => ({ id: `m${index}`, name: `Chore ${index}` }));
  renderBoard({ columns: loaded([{ key: "todo", label: "Todo", rows: many, droppable: true }]) });

  const list = await screen.findByRole("list");
  const drawn = within(list).getAllByRole("listitem");
  expect(drawn.length).toBeGreaterThan(5);
  expect(drawn.length).toBeLessThan(50);
  expect(screen.queryByText("Chore 499")).toBeNull();
  expect(drawn[1]?.getAttribute("aria-posinset")).toBe("2");
  expect(drawn[1]?.getAttribute("aria-setsize")).toBe("500");
});

test("loading shows a placeholder and no columns", async () => {
  renderBoard({ columns: { data: undefined, error: null, isFetching: true, refetch: onRetry } });

  expect(await screen.findByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  expect(screen.queryByRole("list")).toBeNull();
});

test("a failed load names what failed and retries", async () => {
  renderBoard({ columns: { data: undefined, error: new ApiError("The server is down.", 503), isFetching: false, refetch: onRetry } });

  expect(await screen.findByText("Couldn't load tasks")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: copy.common.retry }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test("with no cards anywhere the empty message shows in place of the columns when one is given; without one the empty columns draw", async () => {
  const bare = board.map((column) => ({ ...column, rows: [] }));
  const empty = <EmptyState icon={InboxIcon} title="Nothing matches" description="Clear the filters to see tasks." />;
  renderBoard({ columns: loaded(bare), empty });

  expect(await screen.findByText("Nothing matches")).toBeDefined();
  expect(screen.queryByRole("list")).toBeNull();

  renderBoard({ columns: loaded(bare) });
  expect((await screen.findAllByRole("list")).length).toBe(4);
});
