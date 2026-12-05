import { describe, expect, test } from "vitest";
import { addCard, type DrawnLayout, drawnLayout, drawnOrder, dropCard, moveByKey, moveCard, phoneOrder, removeCard, setLayout, setWidth, slotNear } from "./arrange.js";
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
  test("a phone reads the full columns, whatever the width", () => {
    const dashboard = board([card("a"), card("b"), card("c", { stack: 1 }), card("d", { stack: 2 })], { sides: "right", columns: 3, heights: "stacks" });
    const phone = drawnLayout(dashboard, 1);
    expect(phone.phone && names(phone.cards.map((one) => one.widget))).toEqual(["a", "c", "d", "b"]);
  });


  test("an off side's cards draw at the end of main and go home when it comes back", () => {
    const off = board([card("r", { home: "right" }), card("a"), card("b")]);
    const drawn = desk(drawnLayout(off, 3));
    expect([drawn.right, names(drawn.main.cards.map((one) => one.widget))]).toEqual([null, ["a", "b", "r"]]);
    const on = desk(drawnLayout(setLayout(off, { sides: "right" }), 3));
    expect([names((on.right ?? []).map((one) => one.widget)), names(on.main.cards.map((one) => one.widget))]).toEqual([["r"], ["a", "b"]]);
  });

  test("drawn order reads left, then each stack of main, then right", () => {
    const dashboard = board([card("r", { home: "right" }), card("a"), card("b", { stack: 1 }), card("c"), card("l", { home: "left" })], { sides: "both", columns: 2, heights: "stacks" });
    expect(names(drawnOrder(drawnLayout(dashboard, 4)).map((one) => one.widget))).toEqual(["l", "a", "c", "b", "r"]);
  });

  test("main columns shrink to what the board holds, then it goes phone", () => {
    const dashboard = board([card("a")], { sides: "right", columns: 3 });
    expect(desk(drawnLayout(dashboard, 4)).main.columns).toBe(3);
    expect(desk(drawnLayout(dashboard, 3)).main.columns).toBe(2);
    expect(desk(drawnLayout(dashboard, 2)).main.columns).toBe(1);
    expect(drawnLayout(dashboard, 1).phone).toBe(true);
  });

  test("both sides on a board of 2 columns fold the right side into main, then it goes phone", () => {
    const both = board([card("l", { home: "left" }), card("a"), card("r", { home: "right" })], { sides: "both" });
    const two = desk(drawnLayout(both, 2));
    expect([names((two.left ?? []).map((one) => one.widget)), two.right, at(two)]).toEqual([
      ["l"],
      null,
      [
        ["a", 1, 0, 0],
        ["r", 1, 0, 1],
      ],
    ]);
    expect(drawnLayout(both, 1).phone).toBe(true);
  });

  test("Stacks in one main column read in phone order, with or without a side", () => {
    const stacks = board([card("a"), card("b"), card("c", { stack: 1 }), card("r", { home: "right" })], { sides: "right", heights: "stacks" });
    expect(at(drawnLayout(stacks, 2)).map(([kind]) => kind)).toEqual(["a", "c", "b"]);
    const even = board([card("a"), card("b"), card("c"), card("d"), card("e")]);
    const phone = drawnLayout(setLayout(even, { heights: "stacks" }), 1);
    expect(phone.phone && names(phone.cards.map((one) => one.widget))).toEqual(names(phoneOrder(even)));
  });

  test("width 2 draws as 1 in one column, a stack past the columns draws in the last", () => {
    expect(at(drawnLayout(board([card("a", { width: 2 })], { sides: "right" }), 2))).toEqual([["a", 1, 0, 0]]);
    const stacks = board([card("a", { stack: 2 }), card("b")], { columns: 3, heights: "stacks" });
    expect(at(drawnLayout(stacks, 2))).toEqual([
      ["b", 1, 0, 0],
      ["a", 1, 1, 0],
    ]);
  });

  test("three Even columns: a width 2 card widens to 3 when the next does not fit, and fits at a row end", () => {
    const dashboard = board([card("a", { width: 2 }), card("b", { width: 2 }), card("c"), card("d"), card("e", { width: 2 })], { columns: 3 });
    expect(at(drawnLayout(dashboard, 3))).toEqual([
      ["a", 3, 0, 0],
      ["b", 2, 0, 1],
      ["c", 1, 2, 1],
      ["d", 1, 0, 2],
      ["e", 2, 1, 2],
    ]);
  });

  test("Masonry places cards as Even rows do", () => {
    const dashboard = board([card("a"), card("b", { width: 2 }), card("c"), card("d")]);
    expect(at(drawnLayout({ ...dashboard, heights: "masonry" }, 2))).toEqual(at(drawnLayout(dashboard, 2)));
  });

  test("stacks merged into the last column draw stack by stack, whatever the list order", () => {
    const dashboard = board([card("a"), card("x", { stack: 2 }), card("b", { stack: 1 })], { columns: 3, heights: "stacks" });
    expect(at(drawnLayout(dashboard, 2))).toEqual([
      ["a", 1, 0, 0],
      ["b", 1, 1, 0],
      ["x", 1, 1, 1],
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

  test("a drop next to an off side's card lands at the end of the column that card draws in", () => {
    const even = board([card("l", { home: "left" }), card("a"), card("b")]);
    const slot = slotNear(even, idOf("b"), idOf("l"));
    expect(slot).toEqual({ home: "main", stack: 0, before: null });
    expect(names(phoneOrder(moveCard(even, idOf("a"), slot)))).toEqual(["b", "a", "l"]);
    const stacks = board([card("l", { home: "left" }), card("a"), card("b"), card("c", { stack: 1 })], { heights: "stacks" });
    expect(slotNear(stacks, idOf("c"), idOf("l"))).toEqual({ home: "main", stack: 1, before: null });
  });

  test("a move that changes no home or stack order gives back the same object", () => {
    const stacks = board([card("a"), card("b", { stack: 1 }), card("c")], { heights: "stacks" });
    expect(moveCard(stacks, idOf("b"), { home: "main", stack: 1, before: null })).toBe(stacks);
  });

  test("a card moved to a side and back is the same dashboard", () => {
    const added = addCard(defaultDashboard, card("new"));
    const away = moveCard(added, idOf("new"), { home: "right", stack: 0, before: null });
    const back = moveCard(away, idOf("new"), { home: "main", stack: 0, before: null });
    expect(back.widgets.map((one) => one.kind).slice(-2)).toEqual(["new", "quiet"]);
    expect(sameDashboard(back, added)).toBe(true);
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

  test("the fewest count takes in an off side's cards drawn in main", () => {
    const stacks = board([card("r", { home: "right" }), card("a"), card("b", { stack: 1 })], { heights: "stacks" });
    expect(homeOf(addCard(stacks, card("new")), "main", 1)).toEqual(["b", "new"]);
  });

  test("with a drop place it lands there, and a place not offered leaves it at the end of main", () => {
    expect(homeOf(addCard(defaultDashboard, card("new"), { place: { home: "right", column: 0, before: null }, fit: 4 }), "right")).toEqual(["quiet", "new"]);
    expect(addCard(defaultDashboard, card("new"), { place: { home: "left", column: 0, before: null }, fit: 4 }).widgets.at(-1)).toEqual(card("new"));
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

  test("leaving rearranged Stacks reads them rank by rank and keeps their stacks", () => {
    const stacks = board([card("a"), card("b"), card("c", { stack: 1 })], { heights: "stacks" });
    const even = setLayout(stacks, { heights: "masonry" });
    expect([homeOf(even, "main"), even.widgets.map((one) => one.stack)]).toEqual([
      ["a", "c", "b"],
      [0, 1, 0],
    ]);
  });

  const arranged = board([card("a"), card("b"), card("c"), card("d", { stack: 1 })], { heights: "stacks" });

  test("Stacks to Even rows and back gives back the arranged stacks", () => {
    expect(sameDashboard(setLayout(setLayout(arranged, { heights: "even" }), { heights: "stacks" }), arranged)).toBe(true);
  });

  test("a column change in Stacks keeps the stacks, so 3 to 1 to 3 gives back the start", () => {
    const three = board([card("a"), card("b"), card("c", { stack: 1 }), card("d", { stack: 2 })], { columns: 3, heights: "stacks" });
    const one = setLayout(three, { columns: 1 });
    expect(one.widgets).toBe(three.widgets);
    expect(at(drawnLayout(one, 3)).map(([kind]) => kind)).toEqual(["a", "b", "c", "d"]);
    expect(sameDashboard(setLayout(one, { columns: 3 }), three)).toBe(true);
  });

  test("a column change in Stacks that would leave a column empty deals the cards again rank by rank", () => {
    const three = setLayout(arranged, { columns: 3 });
    expect([homeOf(three, "main", 0), homeOf(three, "main", 1), homeOf(three, "main", 2)]).toEqual([["a", "c"], ["d"], ["b"]]);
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

  test("next to an off side's card, a card goes to the end of that card's column", () => {
    const stacks = board([card("r", { home: "right" }), card("a"), card("b"), card("c", { stack: 1 })], { heights: "stacks" });
    expect(homeOf(moveByKey(stacks, idOf("b"), "right", 2), "main", 1)).toEqual(["c", "b"]);
    const one = board([card("r1", { home: "right" }), card("r2", { home: "right" }), card("a")], { columns: 1 });
    expect(at(drawnLayout(moveByKey(one, idOf("r2"), "up", 2), 2)).map(([kind]) => kind)).toEqual(["a", "r2", "r1"]);
  });

  test("in a merged column, a card keeps its stack past its own stack and takes the next stack past its edge", () => {
    const merged = board([card("a"), card("b", { stack: 1 }), card("c", { stack: 1 }), card("x", { stack: 2 })], { columns: 3, heights: "stacks" });
    const down = moveByKey(merged, idOf("b"), "down", 2);
    expect([homeOf(down, "main", 1), homeOf(down, "main", 2)]).toEqual([["c", "b"], ["x"]]);
    const past = moveByKey(merged, idOf("c"), "down", 2);
    expect([homeOf(past, "main", 1), homeOf(past, "main", 2)]).toEqual([["b"], ["x", "c"]]);
  });

  test("in a one-column Stacks main, up and down step past the drawn neighbor and stop at its ends", () => {
    const narrow = board([card("l", { home: "left" }), card("a"), card("b", { stack: 1 }), card("c"), card("d", { stack: 1 }), card("r", { home: "right" })], {
      sides: "both",
      columns: 2,
      heights: "stacks",
    });
    const drawnMain = (dashboard: Dashboard) => desk(drawnLayout(dashboard, 3)).main.cards.map((one) => one.widget.kind);
    const step = (name: string, key: "up" | "down") => drawnMain(moveByKey(narrow, idOf(name), key, 3)).indexOf(name);
    expect(drawnMain(narrow)).toEqual(["a", "b", "c", "d"]);
    expect([step("c", "up"), step("b", "down"), step("b", "up"), step("c", "down")]).toEqual([1, 2, 0, 3]);
    expect(moveByKey(narrow, idOf("a"), "up", 3)).toBe(narrow);
    expect(moveByKey(narrow, idOf("d"), "down", 3)).toBe(narrow);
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

describe("dropping a card", () => {
  const drop = (dashboard: Dashboard, name: string, home: Home, column: number, before: string | null, fit = 4) => {
    const next = dropCard(dashboard, idOf(name), { home, column, before: before === null ? null : idOf(before) }, fit);
    if (!next) throw new Error("not offered");
    return next;
  };
  const drawnNames = (dashboard: Dashboard, fit: number) => names(drawnOrder(drawnLayout(dashboard, fit)).map((one) => one.widget));

  test("in a flowing grid it goes before the card it was dropped on", () => {
    const grid = board([card("a"), card("b"), card("c")], { columns: 2 });
    expect(names(drop(grid, "c", "main", 0, "a").widgets)).toEqual(["c", "a", "b"]);
    expect(names(drop(grid, "a", "main", 0, null).widgets)).toEqual(["b", "c", "a"]);
  });

  test("on the empty end of a side it moves home", () => {
    const grid = board([card("a"), card("b")], { sides: "right", columns: 2 });
    const moved = drop(grid, "a", "right", 0, null);
    expect(homeOf(moved, "right")).toEqual(["a"]);
    expect(homeOf(drop(moved, "a", "main", 0, "b"), "main")).toEqual(["a", "b"]);
  });

  test("in Stacks it takes the stack of its neighbor, or the column when the column is empty", () => {
    const stacks = board([card("a"), card("b", { stack: 1 }), card("c", { stack: 2 })], { columns: 3, heights: "stacks" });
    expect(homeOf(drop(stacks, "a", "main", 1, null), "main", 1)).toEqual(["b", "a"]);
    expect(homeOf(drop(stacks, "a", "main", 1, "c", 2), "main", 2)).toEqual(["a", "c"]);
    const empty = board([card("a"), card("b")], { columns: 3, heights: "stacks" });
    expect(homeOf(drop(empty, "a", "main", 2, null), "main", 2)).toEqual(["a"]);
  });

  test("a drop where the card already is changes nothing", () => {
    const grid = board([card("a"), card("b"), card("c")], { columns: 2 });
    expect(drop(grid, "a", "main", 0, "b")).toBe(grid);
    expect(drop(grid, "c", "main", 0, null)).toBe(grid);
  });

  test("next to a side card drawn in main it joins that side, so it lands where the slot showed", () => {
    const grid = board([card("a"), card("b"), card("r1", { home: "right" }), card("r2", { home: "right" })], { columns: 2 });
    expect(drawnNames(drop(grid, "a", "main", 0, "r2"), 4)).toEqual(["b", "r1", "a", "r2"]);
    expect(drawnNames(drop(grid, "a", "main", 0, null), 4)).toEqual(["b", "r1", "r2", "a"]);
  });

  test("a place no stored move can reach exactly is not offered", () => {
    const stacks = board([card("a"), card("b", { stack: 1 }), card("r1", { home: "right" }), card("r2", { home: "right" })], { columns: 2, heights: "stacks" });
    expect(dropCard(stacks, idOf("b"), { home: "main", column: 0, before: idOf("r1") }, 4)).toBeNull();
  });

  test("in Stacks drawn as one column it joins a neighbor's stack where the slot showed, and every other card keeps its stack", () => {
    const stacks = board([card("a"), card("b", { stack: 1 }), card("c"), card("d", { stack: 1 }), card("r", { home: "right" })], { sides: "right", columns: 2, heights: "stacks" });
    expect(drawnNames(stacks, 2)).toEqual(["a", "b", "c", "d", "r"]);
    const stackOf = (dashboard: Dashboard) => new Map(dashboard.widgets.map((widget) => [widget.kind, `${widget.home} ${widget.stack}`]));
    for (const [name, before, landed] of [["d", "b", 1], ["a", null, 3], ["c", "a", 0]] as const) {
      const moved = drop(stacks, name, "main", 0, before, 2);
      expect(drawnNames(moved, 2).indexOf(name)).toBe(landed);
      const kept = [...stackOf(stacks)].filter(([other]) => other !== name);
      expect(kept.map(([other]) => [other, stackOf(moved).get(other)])).toEqual(kept);
    }
  });

  test("on the phone it joins the column of the card it lands before", () => {
    const sides = board([card("a"), card("q", { home: "right" })], { sides: "right" });
    expect(homeOf(drop(sides, "q", "main", 0, "a", 1), "main")).toEqual(["q", "a"]);
  });

  test("with both sides drawn as one side, a drop keeps both sides", () => {
    const both = board([card("a"), card("l", { home: "left" }), card("r", { home: "right" })], { sides: "both", columns: 2 });
    const moved = drop(both, "a", "left", 0, null, 2);
    expect(moved.sides).toBe("both");
    expect(homeOf(moved, "left")).toEqual(["l", "a"]);
  });
});
