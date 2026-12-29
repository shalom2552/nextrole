import { copy } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { InboxIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError } from "../api/client";
import { EmptyState } from "./EmptyState";
import { columnHead, columnHeight, drag, mouseDrag, placeBoard, stubColumnHeight } from "./kanban-fixtures";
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
  return { data, error: null, failureReason: null, isFetching: false, refetch: onRetry };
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
    component: () => <Kanban columns={loaded(board)} rowId={taskId} rowLink={taskLink} rowName={taskName} card={taskName} onMove={onMove} errorTitle="Couldn't load tasks" {...props} />,
  });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>,
  );
  return Object.assign(router, { onMove });
}

let restoreHeight: () => void = () => {};

beforeEach(() => {
  restoreHeight = stubColumnHeight();
});

afterEach(() => {
  restoreHeight();
  onRetry.mockClear();
  vi.restoreAllMocks();
});

test("a column per column given, in order, each named by its label and count, empty ones too; each card links to its record", async () => {
  renderBoard();

  const lists = await screen.findAllByRole("list");
  expect(
    lists.map((list) =>
      list
        .getAttribute("aria-labelledby")
        ?.split(" ")
        .map((id) => document.getElementById(id)?.textContent),
    ),
  ).toEqual([
    ["Todo", "2"],
    ["Doing", "1"],
    ["Done", "0"],
    ["No status", "0"],
  ]);
  const todo = lists[0] as HTMLElement;
  expect(
    within(todo)
      .getAllByRole("link")
      .map((link) => [link.textContent, link.getAttribute("href")]),
  ).toEqual([
    ["Paint the fence", "/tasks/t1"],
    ["Fix the gate", "/tasks/t2"],
  ]);
});

test("a click on a card opens its record", async () => {
  const router = renderBoard();

  fireEvent.click(await screen.findByRole("link", { name: "Mow the lawn" }));

  await waitFor(() => expect(router.state.location.pathname).toBe("/tasks/t3"));
});

test("Space, Right, Space moves a card to the next column, announcing the card and the column it is over, never an id", async () => {
  const { onMove } = renderBoard();

  const said = await drag("Paint the fence", ["Space", "ArrowRight", "Space"]);

  expect(onMove.mock.calls).toEqual([[tasks[0], "doing"]]);
  expect(said).toEqual([copy.lists.kanban.pickedUp("Paint the fence", "Todo"), copy.lists.kanban.over("Paint the fence", "Doing"), copy.lists.kanban.dropped("Paint the fence", "Doing")]);
  expect(said.join(" ")).not.toContain("t1");
  expect(said.join(" ")).not.toContain("doing");
});

test("on a board that scrolls sideways each Left or Right moves the card one column, brings that column into view and says so", async () => {
  const { onMove } = renderBoard();
  const scroller = (await screen.findAllByRole("list"))[0]?.closest("[data-slot=kanban]") as HTMLElement;
  scroller.style.overflowX = "auto";
  Object.defineProperties(scroller, { clientWidth: { value: 600 }, scrollWidth: { value: 1200 } });
  const shown: number[] = [];
  const scrolled = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) {
    if (this.matches("[data-slot=kanban-column]")) shown.push([...document.querySelectorAll("[data-slot=kanban-column]")].indexOf(this));
  });

  const said = await drag("Paint the fence", ["Space", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowLeft", "ArrowLeft", "ArrowLeft", "Escape"]);
  scrolled.mockRestore();

  const over = (column: string) => copy.lists.kanban.over("Paint the fence", column);
  expect(said.slice(1, 7)).toEqual([over("Doing"), over("Done"), over("No status"), over("Done"), over("Doing"), over("Todo")]);
  expect(shown).toEqual([1, 2, 3, 2, 1, 0, 0]);
  expect(onMove).not.toHaveBeenCalled();
});

test("on a phone a picked-up card stops the board snapping, so a column shown beside it moves nothing, and each Left or Right centers its column", async () => {
  const desktopWidth = window.innerWidth;
  window.innerWidth = 412;
  try {
    renderBoard();
    const frame = (await screen.findAllByRole("list"))[0]?.closest("[data-slot=kanban]") as HTMLElement;
    const snaps = () => frame.className.split(" ").includes("snap-mandatory");
    const shown: [ScrollLogicalPosition | undefined, boolean][] = [];
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element, options?: boolean | ScrollIntoViewOptions) {
      if (this.matches("[data-slot=kanban-column]") && typeof options === "object") shown.push([options.inline, snaps()]);
    });
    expect(snaps()).toBe(true);

    await drag("Paint the fence", ["Space", "ArrowRight", "Escape"]);

    expect(shown[0]).toEqual(["center", false]);
    expect(snaps()).toBe(true);
  } finally {
    window.innerWidth = desktopWidth;
  }
});

test("a board opens with the column marked to open at at its start; a board with none stays at its first column", async () => {
  const scrolled = new Map<Element, number>();
  Object.defineProperty(HTMLElement.prototype, "scrollLeft", {
    configurable: true,
    get(this: HTMLElement) {
      return scrolled.get(this) ?? 0;
    },
    set(this: HTMLElement, value: number) {
      scrolled.set(this, value);
    },
  });
  placeBoard();
  try {
    renderBoard({ columns: loaded(board.map((column) => (column.key === "done" ? { ...column, opensAt: true as const } : column))) });
    await screen.findByRole("link", { name: "Paint the fence" });
    expect(scrolled.get(document.querySelector("[data-slot=kanban]") as Element)).toBe(600);
    cleanup();
    scrolled.clear();
    renderBoard();
    await screen.findByRole("link", { name: "Paint the fence" });
    expect(scrolled.get(document.querySelector("[data-slot=kanban]") as Element) ?? 0).toBe(0);
  } finally {
    Reflect.deleteProperty(HTMLElement.prototype, "scrollLeft");
  }
});

test("a sideways swipe past the board's last column stays on the board and never goes Back", async () => {
  renderBoard();
  const frame = (await screen.findAllByRole("list"))[0]?.closest("[data-slot=kanban]") as HTMLElement;
  expect(frame.className.split(" ")).toContain("overscroll-x-contain");
});

test("a card moved onto the column for no value moves to no value", async () => {
  const { onMove } = renderBoard();

  await drag("Mow the lawn", ["Space", "ArrowRight", "ArrowRight", "Space"]);

  expect(onMove.mock.calls).toEqual([[tasks[2], null]]);
});

test("Escape puts the card back and says so; a drop on its own column moves nothing", async () => {
  const { onMove } = renderBoard();

  const cancelled = await drag("Paint the fence", ["Space", "ArrowRight", "Escape"]);
  await drag("Fix the gate", ["Space", "Space"]);

  expect(cancelled[2]).toBe(copy.lists.kanban.cancelled("Paint the fence", "Todo"));
  expect(onMove).not.toHaveBeenCalled();
});

test("after Escape the card has focus in its own column, which is brought back into view", async () => {
  renderBoard();
  const scrolled: Element[] = [];
  const spy = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) {
    scrolled.push(this);
  });

  await drag("Paint the fence", ["Space", "ArrowRight", "ArrowRight", "ArrowRight", "Escape"]);
  spy.mockRestore();

  const card = within(screen.getByRole("list", { name: "Todo 2" })).getByRole("link", { name: "Paint the fence" });
  expect(document.activeElement).toBe(card);
  expect(scrolled.at(-1)).toBe(card.closest("[data-slot=kanban-column]"));
});

test("a card held past the last column fully in view turns the board a column after a pause, and again while held; held over a column in view it turns nothing", async () => {
  renderBoard();
  const card = await screen.findByRole("link", { name: "Paint the fence" });
  const frame = document.querySelector<HTMLElement>("[data-slot=kanban]") as HTMLElement;
  const placed = placeBoard();
  const columnBox = placed.getMockImplementation() as (this: Element) => DOMRect;
  placed.mockImplementation(function (this: Element) {
    return this === frame ? ({ x: 0, y: 0, left: 0, top: 0, right: 700, bottom: columnHeight, width: 700, height: columnHeight, toJSON: () => ({}) } as DOMRect) : columnBox.call(this);
  });
  Object.defineProperty(frame, "clientWidth", { configurable: true, value: 700 });
  Object.defineProperty(document.querySelector("[data-slot=kanban-column]"), "offsetWidth", { configurable: true, value: 288 });
  const turns: number[] = [];
  frame.scrollBy = ((options: ScrollToOptions) => turns.push(options.left ?? 0)) as typeof frame.scrollBy;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
    fireEvent.mouseDown(card, { button: 0, clientX: 100, clientY: 70 });
    fireEvent.mouseMove(document, { clientX: 110, clientY: 70 });
    await wait(0);
    fireEvent.mouseMove(document, { clientX: 450, clientY: 70 });
    await wait(3000);
    expect(turns).toEqual([]);

    fireEvent.mouseMove(document, { clientX: 650, clientY: 70 });
    await wait(500);
    expect(turns).toEqual([]);
    await wait(500);
    expect(turns).toEqual([288]);
    await wait(1000);
    expect(turns).toEqual([288, 288]);

    fireEvent.mouseUp(document, { clientX: 650, clientY: 70 });
    await wait(3000);
    expect(turns).toEqual([288, 288]);
  } finally {
    vi.useRealTimers();
  }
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
  placeBoard();
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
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

test("on a phone, a column of 500 cards draws only the cards near the screen from its first layout", async () => {
  const desktopWidth = window.innerWidth;
  window.innerWidth = 412;
  const clientHeight = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    if (!this.hasAttribute("data-kanban-column-scroller")) return 0;
    const bounded = this.closest<HTMLElement>("[data-slot=kanban]")?.style.height;
    return bounded ? columnHeight : Number.parseFloat(this.querySelector("ul")?.style.height ?? "0");
  });
  const many = Array.from({ length: 500 }, (_, index) => ({ id: `m${index}`, name: `Chore ${index}` }));
  try {
    renderBoard({ columns: loaded([{ key: "todo", label: "Todo", rows: many, droppable: true }]) });

    const list = await screen.findByRole("list");
    expect(within(list).getAllByRole("listitem").length).toBeLessThan(50);
  } finally {
    clientHeight.mockRestore();
    window.innerWidth = desktopWidth;
  }
});

test("cards not drawn yet take the size of a measured card that is not the first, which has no gap above it", async () => {
  const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    if (!this.matches("li[data-index]")) return 0;
    return this.getAttribute("data-index") === "0" ? 70 : 76;
  });
  const many = Array.from({ length: 500 }, (_, index) => ({ id: `m${index}`, name: `Chore ${index}` }));
  try {
    renderBoard({ columns: loaded([{ key: "todo", label: "Todo", rows: many, droppable: true }]) });

    const list = await screen.findByRole("list");
    await waitFor(() => expect(list.style.height).toBe(`${70 + 499 * 76}px`));
  } finally {
    height.mockRestore();
  }
});

test("loading shows a placeholder and no columns", async () => {
  renderBoard({ columns: { data: undefined, error: null, failureReason: null, isFetching: true, refetch: onRetry } });

  expect(await screen.findByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  expect(screen.queryByRole("list")).toBeNull();
});

test("a failed load names what failed and retries", async () => {
  renderBoard({ columns: { data: undefined, error: new ApiError("The server is down.", 503), failureReason: null, isFetching: false, refetch: onRetry } });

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

test("a column given an add shows it beside its title, named for the column, opening its address; a column with none shows none", async () => {
  const add = { label: "Start a task in Todo", tooltip: "Start a task", to: "/tasks/new", search: { status: "todo" } };
  const router = renderBoard({ columns: loaded(board.map((column) => (column.key === "todo" ? { ...column, add } : column))) });

  const button = await screen.findByRole("link", { name: add.label });
  const column = button.closest("[data-slot=kanban-column]") as HTMLElement;
  expect(within(column).getByRole("list", { name: "Todo 2" })).toBeDefined();
  expect(within(within(column).getByRole("list")).queryByRole("link", { name: add.label })).toBeNull();
  expect(screen.getAllByRole("link", { name: /^Start a task/ })).toHaveLength(1);

  fireEvent.click(button);

  await waitFor(() => expect(router.state.location.pathname).toBe("/tasks/new"));
  expect(router.state.location.search).toEqual({ status: "todo" });
});

test("cards of different heights each keep their own height", async () => {
  const offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("data-index") === "1" ? 120 : (offsetHeight?.get?.call(this) ?? 0);
    },
  });
  try {
    renderBoard({ columns: loaded([{ key: "todo", label: "Todo", rows: tasks, droppable: true }]) });
    const list = await screen.findByRole("list");
    await waitFor(() => expect(list.style.height).toBe("200px"));

    const items = within(list).getAllByRole("listitem");
    expect(items[1]?.style.transform).toBe("translateY(40px)");
    expect(items[2]?.style.transform).toBe("translateY(160px)");
  } finally {
    if (offsetHeight) Object.defineProperty(HTMLElement.prototype, "offsetHeight", offsetHeight);
  }
});

const columnLabels = () =>
  [...document.querySelectorAll("[data-slot=kanban-column] ul")].map((list) => document.getElementById(list.getAttribute("aria-labelledby")?.split(" ")[0] ?? "")?.textContent);

test("a column hidden as picked never draws, a drag included; one hidden as empty draws only while a card is dragged, and takes the drop", async () => {
  const marked = board.map((column): KanbanColumn<Task> => (column.key === "done" ? { ...column, hidden: "empty" } : column.key === null ? { ...column, hidden: "picked" } : column));
  const { onMove } = renderBoard({ columns: loaded(marked) });
  await screen.findAllByRole("list");
  expect(columnLabels()).toEqual(["Todo", "Doing"]);

  const card = await screen.findByRole("link", { name: "Paint the fence" });
  const placed = placeBoard();
  card.focus();
  const press = async (code: string) => {
    fireEvent.keyDown(document.activeElement ?? card, { code });
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  };
  await press("Space");
  expect(columnLabels()).toEqual(["Todo", "Doing", "Done"]);
  await press("ArrowRight");
  await press("ArrowRight");
  await press("ArrowRight");
  await press("Space");
  placed.mockRestore();

  expect(onMove.mock.calls).toEqual([[tasks[0], "done"]]);
  expect(columnLabels()).toEqual(["Todo", "Doing"]);
});

test("with every column hidden the board shows what it is given for that, not the empty message", async () => {
  const hidden = board.map((column): KanbanColumn<Task> => ({ ...column, hidden: column.rows.length > 0 ? "picked" : "empty" }));
  const empty = <EmptyState icon={InboxIcon} title="Nothing matches" description="Clear the filters to see tasks." />;
  const allHidden = <EmptyState icon={InboxIcon} title="Every column is hidden" description="Show them again." />;
  renderBoard({ columns: loaded(hidden), empty, allHidden });

  expect(await screen.findByText("Every column is hidden")).toBeDefined();
  expect(screen.queryByText("Nothing matches")).toBeNull();
  expect(screen.queryByRole("list")).toBeNull();
});

function ShapedBoard({ rows }: { rows: Task[] }) {
  const [shape, setShape] = useState("short");
  return (
    <>
      <button type="button" onClick={() => setShape("tall")}>
        Taller
      </button>
      <Kanban
        columns={loaded([{ key: "todo", label: "Todo", rows, droppable: true }])}
        rowId={taskId}
        rowLink={taskLink}
        rowName={taskName}
        card={taskName}
        onMove={() => {}}
        errorTitle="Couldn't load tasks"
        cardShape={shape}
      />
    </>
  );
}

test("a new card shape drops the learned card sizes, so cards not drawn yet take the new size", async () => {
  let tall = false;
  const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    if (!this.matches("li[data-index]")) return 0;
    const base = tall ? 90 : 70;
    return this.getAttribute("data-index") === "0" ? base : base + 6;
  });
  const many = Array.from({ length: 500 }, (_, index) => ({ id: `m${index}`, name: `Chore ${index}` }));
  try {
    render(<RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => <ShapedBoard rows={many} /> }), history: createMemoryHistory({ initialEntries: ["/"] }) })} />);
    const list = await screen.findByRole("list");
    await waitFor(() => expect(list.style.height).toBe(`${70 + 499 * 76}px`));

    tall = true;
    fireEvent.click(screen.getByRole("button", { name: "Taller" }));
    await waitFor(() => expect(list.style.height).toBe(`${90 + 499 * 96}px`));
  } finally {
    height.mockRestore();
  }
});

const hideEmpty = (columns: KanbanColumn<Task>[]) => columns.map((column): KanbanColumn<Task> => (column.rows.length === 0 ? { ...column, hidden: "empty" } : column));

function EmptyHidingBoard() {
  const [columns, setColumns] = useState<KanbanColumn<Task>[]>([
    { key: "todo", label: "Todo", rows: [tasks[0] as Task, tasks[1] as Task], droppable: true },
    { key: "a", label: "Empty A", rows: [], droppable: true },
    { key: "b", label: "Empty B", rows: [], droppable: true },
    { key: "offer", label: "Offer", rows: [tasks[2] as Task], droppable: true },
  ]);
  const move = (row: Task, to: string | null) =>
    setColumns((before) => before.map((column) => ({ ...column, rows: column.key === to ? [...column.rows, row] : column.rows.filter((other) => other !== row) })));
  return <Kanban columns={loaded(hideEmpty(columns))} rowId={taskId} rowLink={taskLink} rowName={taskName} card={taskName} onMove={move} errorTitle="Couldn't load tasks" />;
}

test("a column's last card dropped into a shown empty column keeps the column it landed in still as the empty columns hide again", async () => {
  render(<RouterProvider router={createRouter({ routeTree: createRootRoute({ component: EmptyHidingBoard }), history: createMemoryHistory({ initialEntries: ["/"] }) })} />);
  const card = await screen.findByRole("link", { name: "Mow the lawn" });
  const frame = document.querySelector<HTMLElement>("[data-slot=kanban]") as HTMLElement;
  let scrolled = 0;
  Object.defineProperty(frame, "scrollLeft", { configurable: true, get: () => scrolled, set: (value: number) => (scrolled = value) });
  const left = (node: Element) => [...document.querySelectorAll("[data-slot=kanban-column]")].indexOf(node) * 300 - scrolled;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const column = this.closest("[data-slot=kanban-column]");
    const x = column ? left(column) : 0;
    if (this.matches("[data-slot=kanban-column]")) return { x, y: 0, left: x, top: 0, right: x + 288, bottom: columnHeight, width: 288, height: columnHeight, toJSON: () => ({}) };
    if (this.matches("[data-slot=kanban-card]")) return { x: x + 6, y: 40, left: x + 6, top: 40, right: x + 282, bottom: 110, width: 276, height: 70, toJSON: () => ({}) };
    return { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) };
  });
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  const column = (name: string) => screen.getByRole("list", { name: new RegExp(`^${name} `) }).closest("[data-slot=kanban-column]") as Element;

  fireEvent.mouseDown(card, { button: 0, clientX: 350, clientY: 70 });
  fireEvent.mouseMove(document, { clientX: 360, clientY: 70 });
  await settle();
  expect(columnLabels()).toEqual(["Todo", "Empty A", "Empty B", "Offer"]);
  fireEvent.mouseMove(document, { clientX: 150, clientY: 200 });
  await settle();
  const before = left(column("Empty B"));
  fireEvent.mouseUp(document, { clientX: 150, clientY: 200 });
  await settle();

  expect(columnLabels()).toEqual(["Todo", "Empty B"]);
  expect(left(column("Empty B"))).toBe(before);
});

const movable = (columns: KanbanColumn<Task>[], except: (string | null)[] = []) => columns.map((column) => ({ ...column, movable: !except.includes(column.key) }));

test("a column head dragged onto another column moves the column there once, and moves no card", async () => {
  const onMoveColumn = vi.fn();
  const { onMove } = renderBoard({ columns: loaded(movable(board)), onMoveColumn });
  await screen.findAllByRole("list");
  placeBoard();

  await mouseDrag(columnHead("Todo"), 100, 750);

  expect(onMoveColumn.mock.calls).toEqual([["todo", "done"]]);
  expect(onMove).not.toHaveBeenCalled();
});

test("a card drag never moves a column, and a column that cannot move is no target for a head", async () => {
  const onMoveColumn = vi.fn();
  const { onMove } = renderBoard({ columns: loaded(movable(board, [null, "doing"])), onMoveColumn });
  const card = await screen.findByRole("link", { name: "Paint the fence" });
  placeBoard();

  await mouseDrag(card, 100, 750);
  expect(onMove.mock.calls).toEqual([[tasks[0], "done"]]);
  await mouseDrag(columnHead("Todo"), 100, 450);
  await mouseDrag(columnHead("Todo"), 100, 1050);

  expect(onMoveColumn).not.toHaveBeenCalled();
});

test("a head drag shows no empty column hidden by Hide Empty", async () => {
  const onMoveColumn = vi.fn();
  renderBoard({ columns: loaded(movable(hideEmpty(board))), onMoveColumn });
  await screen.findAllByRole("list");
  placeBoard();

  fireEvent.mouseDown(columnHead("Todo"), { button: 0, clientX: 100, clientY: 20 });
  fireEvent.mouseMove(document, { clientX: 120, clientY: 20 });
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

  expect(columnLabels()).toEqual(["Todo", "Doing"]);
  fireEvent.mouseUp(document, { clientX: 120, clientY: 20 });
});

test("on a board wider than the screen a wheel over a column's head scrolls the board sideways, and over its cards is left to the column", async () => {
  renderBoard();
  const scroller = (await screen.findAllByRole("list"))[0]?.closest("[data-slot=kanban]") as HTMLElement;
  Object.defineProperties(scroller, { clientWidth: { value: 600 }, scrollWidth: { value: 1200 } });

  await waitFor(() => expect(fireEvent.wheel(columnHead("Doing"), { deltaY: 80 })).toBe(false));
  expect(scroller.scrollLeft).toBe(80);
  expect(fireEvent.wheel(screen.getByRole("link", { name: "Paint the fence" }), { deltaY: 80 })).toBe(true);
  expect(scroller.scrollLeft).toBe(80);
});

const cutWords = {
  more: (n: number) => `${n} more`,
  open: { to: "/tasks", search: { view: "mine" } },
  turns: { previous: "Column Before", next: "Column After" },
  footer: (turns: ReactNode) => <div data-slot="cut-footer">{turns}</div>,
};

test("a cut board draws every card with no column height to fit, counts each column from its count, and says how many more a column holds", async () => {
  restoreHeight();
  renderBoard({ cut: cutWords, columns: loaded([{ ...(board[0] as KanbanColumn<Task>), count: 5 }, { ...(board[1] as KanbanColumn<Task>), count: 1 }, board[2] as KanbanColumn<Task>]) });

  const lists = await screen.findAllByRole("list");
  expect(
    lists.map((list) =>
      list
        .getAttribute("aria-labelledby")
        ?.split(" ")
        .map((id) => document.getElementById(id)?.textContent),
    ),
  ).toEqual([
    ["Todo", "5"],
    ["Doing", "1"],
    ["Done", "0"],
  ]);
  expect(
    within(lists[0] as HTMLElement)
      .getAllByRole("listitem")
      .map((item) => [item.textContent, item.getAttribute("aria-setsize")]),
  ).toEqual([
    ["Paint the fence", "5"],
    ["Fix the gate", "5"],
  ]);
  const columns = document.querySelectorAll("[data-slot=kanban-column]");
  expect(
    within(columns[0] as HTMLElement)
      .getByRole("link", { name: "3 more" })
      .getAttribute("href"),
  ).toBe("/tasks?view=mine");
  expect(within(columns[1] as HTMLElement).queryByText(/more$/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Column After" })).toBeNull();
});

test("a cut board that runs past its width offers previous and next column buttons in its footer, quiet at the ends, that turn it by a column", async () => {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(1200);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(280);
  const scrollBy = vi.fn();
  HTMLElement.prototype.scrollBy = scrollBy;
  renderBoard({ cut: cutWords });

  const next = await screen.findByRole("button", { name: "Column After" });
  const previous = screen.getByRole("button", { name: "Column Before" });
  expect(next.closest("[data-slot=cut-footer]")).not.toBeNull();
  expect([previous.getAttribute("aria-disabled"), next.getAttribute("aria-disabled")]).toEqual(["true", null]);
  fireEvent.click(previous);
  expect(scrollBy).not.toHaveBeenCalled();
  fireEvent.click(next);
  expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ left: 280 }));
  Reflect.deleteProperty(HTMLElement.prototype, "scrollBy");
});

test("a cut board leaves an up or down wheel to the page, whatever it is over", async () => {
  renderBoard({ cut: cutWords });
  const scroller = (await screen.findAllByRole("list"))[0]?.closest("[data-slot=kanban]") as HTMLElement;
  Object.defineProperties(scroller, { clientWidth: { value: 600 }, scrollWidth: { value: 1200 } });

  expect(fireEvent.wheel(columnHead("Doing"), { deltaY: 80 })).toBe(true);
  expect(scroller.scrollLeft).toBe(0);
});

test("a card on a cut board moves by Space, Right, Space as on any board", async () => {
  restoreHeight();
  const { onMove } = renderBoard({ cut: cutWords });

  await drag("Paint the fence", ["Space", "ArrowRight", "Space"]);

  expect(onMove.mock.calls).toEqual([[tasks[0], "doing"]]);
});
