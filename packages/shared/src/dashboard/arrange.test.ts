import { describe, expect, test } from "vitest";
import { addCard, type DrawnLayout, drawnLayout, moveByKey, moveCard, phoneOrder, removeCard, setLayout, setWidth, slotNear } from "./arrange.js";
import { type Dashboard, dashboardWidgetLimit, defaultDashboard, type Home, sameDashboard, type Widget } from "./model.js";

const named: string[] = [];
const idOf = (name: string) => {
  const known = named.indexOf(name);
  return `0190a1b2-0000-7000-8000-${String(known < 0 ? named.push(name) - 1 : known).padStart(12, "0")}`;
};
const card = (name: string, more: Partial<Widget> = {}): Widget => ({ id: idOf(name), kind: name, options: {}, width: 1, home: "main", stack: 0, ...more });
const board = (widgets: Widget[], more: Partial<Dashboard> = {}): Dashboard => ({ ...defaultDashboard, sides: "none", widgets, ...more });
const names = (widgets: readonly Widget[]) => widgets.map((widget) => widget.kind);
const homeOf = (dashboard: Dashboard, home: Home, stack?: number) =>
  names(dashboard.widgets.filter((widget) => widget.home === home && (stack === undefined || widget.stack === stack)));
const desk = (layout: DrawnLayout) => {
  if (layout.phone) throw new Error("drawn as phone");
  return layout;
};
const at = (layout: DrawnLayout) => desk(layout).main.cards.map(({ widget, width, column, rank }) => [widget.kind, width, column, rank]);

describe("phone order", () => {
  test("the default reads first of each column, then second", () => {
    expect(names(phoneOrder(defaultDashboard))).toEqual(["reminders", "followUpsDue", "quiet", "pipeline", "waitingOnMe", "recentInteractions"]);
  });

  test("a both-sides Stacks layout reads left side, stacks, right side, rank by rank", () => {
    const dashboard = board([card("a"), card("l1", { home: "left" }), card("b", { stack: 1 }), card("c"), card("r1", { home: "right" }), card("l2", { home: "left" })], {
      sides: "both",
      heights: "stacks",
    });
    expect(names(phoneOrder(dashboard))).toEqual(["l1", "a", "b", "r1", "l2", "c"]);
  });
});

describe("drawn layout", () => {
  test("an off side's cards draw at the end of main and go home when it comes back", () => {
    const off = board([card("r", { home: "right" }), card("a"), card("b")]);
    const drawn = desk(drawnLayout(off, 3));
    expect([drawn.right, names(drawn.main.cards.map((one) => one.widget))]).toEqual([null, ["a", "b", "r"]]);
    const on = desk(drawnLayout(setLayout(off, { sides: "right" }), 3));
    expect([names((on.right ?? []).map((one) => one.widget)), names(on.main.cards.map((one) => one.widget))]).toEqual([["r"], ["a", "b"]]);
  });

  test("main columns shrink to what the board holds, then it goes phone", () => {
    const dashboard = board([card("a")], { sides: "right", columns: 3 });
    expect(desk(drawnLayout(dashboard, 4)).main.columns).toBe(3);
    expect(desk(drawnLayout(dashboard, 3)).main.columns).toBe(2);
    expect(desk(drawnLayout(dashboard, 2)).main.columns).toBe(1);
    expect(drawnLayout(dashboard, 1).phone).toBe(true);
    expect(drawnLayout({ ...dashboard, sides: "both" }, 2).phone).toBe(true);
  });

  test("width 2 draws as 1 in one column, a stack past the columns draws in the last", () => {
    expect(at(drawnLayout(board([card("a", { width: 2 })]), 1))).toEqual([["a", 1, 0, 0]]);
    const stacks = board([card("a", { stack: 2 }), card("b")], { columns: 3, heights: "stacks" });
    expect(at(drawnLayout(stacks, 2))).toEqual([
      ["b", 1, 0, 0],
      ["a", 1, 1, 0],
    ]);
  });

  test("Even rows: a card that does not fit starts the next row and the one before widens", () => {
    const dashboard = board([card("a"), card("b", { width: 2 }), card("c"), card("d")]);
    expect(at(drawnLayout(dashboard, 2))).toEqual([
      ["a", 2, 0, 0],
      ["b", 2, 0, 1],
      ["c", 1, 0, 2],
      ["d", 1, 1, 2],
    ]);
  });
});

describe("moving a card", () => {
  const dashboard = board([card("a"), card("b"), card("r", { home: "right" }), card("c")], { sides: "right" });

  test("within a home, keeping the other Widget objects", () => {
    const moved = moveCard(dashboard, idOf("c"), { home: "main", stack: 0, before: idOf("a") });
    expect(homeOf(moved, "main")).toEqual(["c", "a", "b"]);
    expect(moved.widgets.find((one) => one.kind === "a")).toBe(dashboard.widgets[0]);
  });

  test("to where it already is gives back the same object", () => {
    expect(moveCard(dashboard, idOf("a"), { home: "main", stack: 0, before: idOf("b") })).toBe(dashboard);
    expect(moveCard(dashboard, idOf("c"), { home: "main", stack: 0, before: null })).toBe(dashboard);
  });

  test("from main to a side", () => {
    const moved = moveCard(dashboard, idOf("a"), { home: "right", stack: 0, before: null });
    expect([homeOf(moved, "main"), homeOf(moved, "right")]).toEqual([
      ["b", "c"],
      ["r", "a"],
    ]);
  });

  test("into a stack, and onto an empty column", () => {
    const stacks = board([card("a"), card("b", { stack: 1 }), card("c")], { columns: 3, heights: "stacks" });
    expect(homeOf(moveCard(stacks, idOf("a"), { home: "main", stack: 1, before: idOf("b") }), "main", 1)).toEqual(["a", "b"]);
    const empty = desk(drawnLayout(moveCard(stacks, idOf("c"), { home: "main", stack: 2, before: null }), 3));
    expect(empty.main.cards.filter((one) => one.column === 2).map((one) => one.widget.kind)).toEqual(["c"]);
    expect(homeOf(moveCard(stacks, idOf("a"), { home: "left", stack: 1, before: null }), "left")).toEqual(["a"]);
    expect(moveCard(stacks, idOf("a"), { home: "left", stack: 1, before: null }).widgets.at(-1)?.stack).toBe(0);
  });

  test("a phone drop joins the column of the card it lands next to", () => {
    const [reminders, , pipeline, , , quiet] = defaultDashboard.widgets as [Widget, Widget, Widget, Widget, Widget, Widget];
    const slot = slotNear(defaultDashboard, reminders.id, quiet.id);
    expect(slot).toEqual({ home: "right", stack: 0, before: quiet.id });
    expect(homeOf(moveCard(defaultDashboard, pipeline.id, slot), "right")).toEqual(["pipeline", "quiet"]);
    expect(slotNear(defaultDashboard, quiet.id, null)).toEqual({ home: "right", stack: 0, before: null });
    expect(slotNear(defaultDashboard, reminders.id, null)).toEqual({ home: "main", stack: 0, before: defaultDashboard.widgets[1]?.id });
    expect(slotNear(defaultDashboard, null, null)).toEqual({ home: "main", stack: 0, before: null });
  });
});

describe("adding, removing and resizing", () => {
  test("a new card goes to the end of main", () => {
    const added = addCard(defaultDashboard, card("new", { home: "right", stack: 2 }));
    expect(added.widgets.at(-1)).toEqual(card("new"));
    expect(names(phoneOrder(added)).at(-1)).toBe("new");
  });

  test("in Stacks it goes to the end of the stack with fewest cards, leftmost on a tie", () => {
    const stacks = board([card("a"), card("b"), card("c", { stack: 1 }), card("d", { stack: 2 })], { columns: 3, heights: "stacks" });
    expect(homeOf(addCard(stacks, card("new")), "main", 1)).toEqual(["c", "new"]);
  });

  test("with a slot it lands there", () => {
    expect(homeOf(addCard(defaultDashboard, card("new"), { home: "right", stack: 0, before: null }), "right")).toEqual(["quiet", "new"]);
  });

  test("a full dashboard stays as it is", () => {
    const full = board(Array.from({ length: dashboardWidgetLimit }, (_, n) => card(`k${n}`)));
    expect(addCard(full, card("new"))).toBe(full);
  });

  test("remove takes the card out, a missing one changes nothing", () => {
    expect(homeOf(removeCard(defaultDashboard, idOf("nope")), "main")).toHaveLength(5);
    expect(removeCard(defaultDashboard, idOf("nope"))).toBe(defaultDashboard);
    expect(names(removeCard(defaultDashboard, defaultDashboard.widgets[0]?.id ?? "").widgets)).not.toContain("reminders");
  });

  test("width changes one card, the same width changes nothing", () => {
    const first = defaultDashboard.widgets[0] as Widget;
    expect(setWidth(defaultDashboard, first.id, 2).widgets[0]?.width).toBe(2);
    expect(setWidth(defaultDashboard, first.id, 1)).toBe(defaultDashboard);
  });
});

describe("layout changes", () => {
  test("Even rows to Stacks and back gives back the same layout", () => {
    const stacks = setLayout(defaultDashboard, { heights: "stacks" });
    expect(stacks.widgets.map((one) => [one.kind, one.stack])).toEqual([
      ["reminders", 0],
      ["followUpsDue", 1],
      ["pipeline", 0],
      ["waitingOnMe", 0],
      ["recentInteractions", 1],
      ["quiet", 0],
    ]);
    expect(sameDashboard(setLayout(stacks, { heights: "even" }), defaultDashboard)).toBe(true);
  });

  test("leaving rearranged Stacks reads them rank by rank", () => {
    const stacks = board([card("a"), card("b"), card("c", { stack: 1 })], { heights: "stacks" });
    const even = setLayout(stacks, { heights: "masonry" });
    expect([homeOf(even, "main"), even.widgets.map((one) => one.stack)]).toEqual([
      ["a", "c", "b"],
      [0, 0, 0],
    ]);
  });

  test("a column change in Stacks deals the cards again in reading order", () => {
    const stacks = board([card("a"), card("b"), card("c"), card("d", { stack: 1 }), card("e", { stack: 2 })], { columns: 3, heights: "stacks" });
    const two = setLayout(stacks, { columns: 2 });
    expect([homeOf(two, "main", 0), homeOf(two, "main", 1)]).toEqual([
      ["a", "e", "c"],
      ["d", "b"],
    ]);
    expect(names(phoneOrder(two))).toEqual(["a", "d", "e", "b", "c"]);
  });

  test("a change to what is already set gives back the same object", () => {
    expect(setLayout(defaultDashboard, { sides: "right", columns: 2, heights: "even", band: { look: "card" } })).toBe(defaultDashboard);
    expect(setLayout(defaultDashboard, { band: { buttons: 3 } }).band).toEqual({ show: "buttons", look: "card", buttons: 3 });
  });
});

describe("moving by key", () => {
  const columns = board(
    [card("l1", { home: "left" }), card("l2", { home: "left" }), card("a"), card("b"), card("c", { stack: 1 }), card("r1", { home: "right" })],
    { sides: "both", heights: "stacks" },
  );
  const fit = 4;
  const move = (dashboard: Dashboard, name: string, key: "up" | "down" | "left" | "right") => moveByKey(dashboard, idOf(name), key, fit);

  test("in a column, up and down move one place and stop at the ends", () => {
    expect(homeOf(move(columns, "l2", "up"), "left")).toEqual(["l2", "l1"]);
    expect(homeOf(move(columns, "a", "down"), "main", 0)).toEqual(["b", "a"]);
    expect(move(columns, "l1", "up")).toBe(columns);
    expect(move(columns, "b", "down")).toBe(columns);
    expect(move(columns, "r1", "down")).toBe(columns);
  });

  test("left and right go to the next column at the same rank, or its end", () => {
    expect(homeOf(move(columns, "l2", "right"), "main", 0)).toEqual(["a", "l2", "b"]);
    expect(homeOf(move(columns, "b", "right"), "main", 1)).toEqual(["c", "b"]);
    expect(homeOf(move(columns, "r1", "left"), "main", 1)).toEqual(["r1", "c"]);
    expect(move(columns, "l1", "left")).toBe(columns);
    expect(move(columns, "r1", "right")).toBe(columns);
  });

  const grid = board([card("l", { home: "left" }), card("a"), card("b"), card("c"), card("r", { home: "right" })], { sides: "both" });

  test("in a flowing grid, left and up go one earlier, right and down one later", () => {
    expect(homeOf(move(grid, "a", "right"), "main")).toEqual(["b", "a", "c"]);
    expect(homeOf(move(grid, "b", "up"), "main")).toEqual(["b", "a", "c"]);
    expect(homeOf(move(grid, "b", "down"), "main")).toEqual(["a", "c", "b"]);
  });

  test("past the first or last main card it moves into the shown side, else stays", () => {
    expect(homeOf(move(grid, "a", "left"), "left")).toEqual(["a", "l"]);
    expect(homeOf(move(grid, "c", "down"), "right")).toEqual(["r", "c"]);
    const none = { ...grid, sides: "none" as const, widgets: grid.widgets.filter((one) => one.home === "main") };
    expect(move(none, "a", "up")).toBe(none);
    expect(move(none, "c", "right")).toBe(none);
  });

  test("a main card does not move past an off side's cards", () => {
    const leftOnly = { ...grid, sides: "left" as const };
    expect(move(leftOnly, "c", "right")).toBe(leftOnly);
  });

  test("from a side into a flowing grid, at the side card's row", () => {
    expect(homeOf(move(grid, "l", "right"), "main")).toEqual(["l", "a", "b", "c"]);
    expect(homeOf(move(grid, "r", "left"), "main")).toEqual(["a", "b", "r", "c"]);
  });

  test("on a phone only up and down move, one step along the phone column", () => {
    const phone = (dashboard: Dashboard, name: string, key: "up" | "down" | "left" | "right") => moveByKey(dashboard, idOf(name), key, 1);
    const order = (dashboard: Dashboard) => names(phoneOrder(dashboard));
    expect(order(grid)).toEqual(["l", "a", "b", "r", "c"]);
    expect(order(phone(grid, "b", "down"))).toEqual(["l", "a", "c", "b", "r"]);
    expect(order(phone(grid, "b", "up"))).toEqual(["l", "b", "a", "r", "c"]);
    expect(phone(grid, "l", "up")).toBe(grid);
    expect(phone(grid, "c", "down")).toBe(grid);
    expect(phone(grid, "a", "right")).toBe(grid);
  });
});
