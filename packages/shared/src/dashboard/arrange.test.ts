import { describe, expect, test } from "vitest";
import { addCard, type DrawnLayout, type DropPlace, drawnLayout, drawnOrder, dropCard, phoneOrder, removeCard, setLayout, setWidth, zonesOf } from "./arrange.js";
import { type Dashboard, dashboardWidgetLimit, defaultDashboard, type Home, sameDashboard, type Widget } from "./model.js";

const named: string[] = [];
const idOf = (name: string) => {
  const known = named.indexOf(name);
  return `0190a1b2-0000-7000-8000-${String(known < 0 ? named.push(name) - 1 : known).padStart(12, "0")}`;
};
const card = (name: string, more: Partial<Widget> = {}): Widget => ({ id: idOf(name), kind: name, options: {}, width: 1, home: "main", stack: 0, ...more });
const board = (widgets: Widget[], more: Partial<Dashboard> = {}): Dashboard => ({ ...defaultDashboard, sides: "none", widgets, ...more });
const names = (widgets: readonly Widget[]) => widgets.map((widget) => widget.kind);
const homeOf = (dashboard: Dashboard, home: Home, stack?: number) => names(dashboard.widgets.filter((widget) => widget.home === home && (stack === undefined || widget.stack === stack)));
const desk = (layout: DrawnLayout) => {
  if (layout.phone) throw new Error("drawn as phone");
  return layout;
};
const at = (layout: DrawnLayout) => desk(layout).main.cards.map(({ widget, width, column, rank }) => [widget.kind, width, column, rank]);

describe("phone order", () => {
  test("the default reads main in its saved order, then the right side", () => {
    expect(names(phoneOrder(defaultDashboard))).toEqual(["reminders", "followUpsDue", "pipeline", "waitingOnMe", "recentInteractions", "quiet"]);
  });

  test("a both-sides Stacks layout reads the left side, each stack top to bottom, then the right side", () => {
    const dashboard = board([card("a"), card("l1", { home: "left" }), card("b", { stack: 1 }), card("c"), card("r1", { home: "right" }), card("l2", { home: "left" })], {
      sides: "both",
      heights: "stacks",
    });
    expect(names(phoneOrder(dashboard))).toEqual(["l1", "l2", "a", "c", "b", "r1"]);
  });

  test("a width 3 card reads after the row above it and before the row below", () => {
    const dashboard = board([card("a"), card("b"), card("c"), card("wide", { width: 3 }), card("d")], { columns: 3 });
    expect(names(phoneOrder(dashboard))).toEqual(["a", "b", "c", "wide", "d"]);
  });
});

describe("drawn layout", () => {
  test("a phone reads main stack by stack, whatever the width", () => {
    const dashboard = board([card("a"), card("c", { stack: 1 }), card("b"), card("d", { stack: 2 })], { sides: "right", columns: 3, heights: "stacks" });
    const phone = drawnLayout(dashboard, 1);
    expect(phone.phone && names(phone.cards.map((one) => one.widget))).toEqual(["a", "b", "c", "d"]);
  });

  test("an off side's cards draw at their place in main and go home when it comes back", () => {
    const off = board([card("a"), card("r", { home: "right" }), card("b")]);
    const drawn = desk(drawnLayout(off, 3));
    expect([drawn.right, names(drawn.main.cards.map((one) => one.widget))]).toEqual([null, ["a", "r", "b"]]);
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

  test("Stacks in one main column read stack by stack, as the phone does", () => {
    const stacks = board([card("a"), card("c", { stack: 1 }), card("b"), card("r", { home: "right" })], { sides: "right", heights: "stacks" });
    expect(at(drawnLayout(stacks, 2)).map(([kind]) => kind)).toEqual(["a", "b", "c"]);
    expect(names(phoneOrder(stacks))).toEqual(["a", "b", "c", "r"]);
  });

  test("width 2 draws as 1 in one column, a stack past the columns draws in the last", () => {
    expect(at(drawnLayout(board([card("a", { width: 2 })], { sides: "right" }), 2))).toEqual([["a", 1, 0, 0]]);
    const full = board([card("a", { width: 3 })], { columns: 3 });
    expect(at(drawnLayout(full, 2))).toEqual([["a", 2, 0, 0]]);
    expect(at(drawnLayout(full, 3))).toEqual([["a", 3, 0, 0]]);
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

  test("three Even columns: a width 3 card takes a row of its own, and the card before it widens", () => {
    const dashboard = board([card("a"), card("b", { width: 3 }), card("c", { width: 2 }), card("d")], { columns: 3 });
    expect(at(drawnLayout(dashboard, 3))).toEqual([
      ["a", 3, 0, 0],
      ["b", 3, 0, 1],
      ["c", 2, 0, 2],
      ["d", 1, 2, 2],
    ]);
  });

  test("Masonry places cards in Even rows' order, and a card before one that does not fit keeps its width", () => {
    const dashboard = board([card("a"), card("b", { width: 2 }), card("c"), card("d")], { heights: "masonry" });
    expect(at(drawnLayout(dashboard, 2))).toEqual([
      ["a", 1, 0, 0],
      ["b", 2, 0, 1],
      ["c", 1, 0, 2],
      ["d", 1, 1, 2],
    ]);
  });

  test("three Masonry columns drawn as two: a width 1 card stays one wide", () => {
    const dashboard = board([card("reminders"), card("recent"), card("followUps"), card("saved", { width: 2 }), card("l", { home: "left" }), card("r", { home: "right" })], {
      sides: "both",
      columns: 3,
      heights: "masonry",
    });
    expect(at(drawnLayout(dashboard, 4))).toEqual([
      ["reminders", 1, 0, 0],
      ["recent", 1, 1, 0],
      ["followUps", 1, 0, 1],
      ["saved", 2, 0, 2],
    ]);
  });

  test("three Masonry columns: a width 3 card starts a row and the card before keeps its width", () => {
    const dashboard = board([card("a"), card("b"), card("c", { width: 3 }), card("d")], { columns: 3, heights: "masonry" });
    expect(at(drawnLayout(dashboard, 3))).toEqual([
      ["a", 1, 0, 0],
      ["b", 1, 1, 0],
      ["c", 3, 0, 1],
      ["d", 1, 0, 2],
    ]);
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

describe("adding, removing and resizing", () => {
  test("a new card goes to the end of main", () => {
    const added = addCard(defaultDashboard, card("new", { home: "right", stack: 2 }));
    expect(added.widgets.at(-1)).toEqual(card("new"));
    expect(names(phoneOrder(added)).slice(-2)).toEqual(["new", "quiet"]);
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
    expect(homeOf(addCard(defaultDashboard, card("new"), { place: { home: "right", column: 0, before: null, joins: "previous" }, fit: 4 }), "right")).toEqual(["quiet", "new"]);
    expect(addCard(defaultDashboard, card("new"), { place: { home: "left", column: 0, before: null, joins: "previous" }, fit: 4 }).widgets.at(-1)).toEqual(card("new"));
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
    expect(setWidth(defaultDashboard, first.id, 3).widgets[0]?.width).toBe(3);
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

  test("turning a side off in Stacks deals its cards once to the stacks with fewest cards, and on again brings them home", () => {
    const on = board([card("a"), card("r1", { home: "right" }), card("b", { stack: 1 }), card("c"), card("r2", { home: "right" })], { sides: "right", heights: "stacks" });
    const off = setLayout(on, { sides: "none" });
    expect(off.widgets.map((one) => `${one.kind}:${one.home}:${one.stack}`)).toEqual(["a:main:0", "r1:right:1", "b:main:1", "c:main:0", "r2:right:0"]);
    expect(at(drawnLayout(off, 4)).map(([kind, , column]) => `${kind}${column}`)).toEqual(["a0", "c0", "r20", "r11", "b1"]);
    const back = desk(drawnLayout(setLayout(off, { sides: "right" }), 4));
    expect([names((back.right ?? []).map((one) => one.widget)), at(back).map(([kind]) => kind)]).toEqual([
      ["r1", "r2"],
      ["a", "c", "b"],
    ]);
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

describe("dropping a card", () => {
  const drop = (dashboard: Dashboard, name: string, home: Home, column: number, before: string | null, fit = 4, joins: DropPlace["joins"] = "next") => {
    const next = dropCard(dashboard, idOf(name), { home, column, before: before === null ? null : idOf(before), joins }, fit);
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

  test("in three columns a width 3 card goes before the card it was dropped on and keeps its width", () => {
    const grid = board([card("a"), card("b"), card("c", { width: 3 })], { columns: 3 });
    const moved = drop(grid, "c", "main", 0, "a");
    expect(names(moved.widgets)).toEqual(["c", "a", "b"]);
    expect(at(drawnLayout(moved, 4))).toEqual([
      ["c", 3, 0, 0],
      ["a", 1, 0, 1],
      ["b", 1, 1, 1],
    ]);
  });

  test("a drop where the card already is changes nothing", () => {
    const grid = board([card("a"), card("b"), card("c")], { columns: 2 });
    expect(drop(grid, "a", "main", 0, "b")).toBe(grid);
    expect(drop(grid, "c", "main", 0, null)).toBe(grid);
  });

  test("next to an off side's card a Main card stays in Main and an off side's card stays with its side", () => {
    const grid = board([card("a"), card("b"), card("r1", { home: "right" }), card("r2", { home: "right" })], { columns: 2 });
    const moved = drop(grid, "a", "main", 0, "r2");
    expect([drawnNames(moved, 4), homeOf(moved, "main")]).toEqual([
      ["b", "r1", "a", "r2"],
      ["b", "a"],
    ]);
    const folded = drop(grid, "r2", "main", 0, "a");
    expect([drawnNames(folded, 4), homeOf(folded, "right")]).toEqual([
      ["r2", "a", "b", "r1"],
      ["r2", "r1"],
    ]);
  });

  test("on the phone a drop between two zones joins the one the user aimed at", () => {
    const mains = ["reminders", "recentInteractions", "followUpsDue", "waitingOnMe"];
    const critic = board([...mains.map((name) => card(name)), card("quiet", { home: "right" }), card("pipeline", { home: "left", width: 2 })], { sides: "both", columns: 2, heights: "even" });
    expect(drawnNames(critic, 1)).toEqual(["pipeline", "reminders", "recentInteractions", "followUpsDue", "waitingOnMe", "quiet"]);
    const after = drop(critic, "reminders", "main", 0, "quiet", 1, "previous");
    const before = drop(critic, "reminders", "main", 0, "quiet", 1, "next");
    expect([drawnNames(after, 1), drawnNames(before, 1)]).toEqual([drawnNames(before, 1), ["pipeline", "recentInteractions", "followUpsDue", "waitingOnMe", "reminders", "quiet"]]);
    expect([homeOf(after, "main"), homeOf(before, "right")]).toEqual([
      ["recentInteractions", "followUpsDue", "waitingOnMe", "reminders"],
      ["reminders", "quiet"],
    ]);
  });

  const lanes = (dashboard: Dashboard, moved: string) => dashboard.widgets.filter((one) => one.kind !== moved).map((one) => `${one.kind}:${one.home}:${one.stack}`);
  const idIn = (dashboard: Dashboard, name: string) => dashboard.widgets.find((one) => one.kind === name)?.id ?? "";
  const without = (order: string[], moved: string) => order.filter((one) => one !== moved);
  const bothStacks = board(
    [
      card("a"),
      card("l1", { home: "left" }),
      card("b", { width: 2, stack: 1 }),
      card("c", { stack: 2 }),
      card("r1", { home: "right" }),
      card("d", { stack: 1 }),
      card("l2", { home: "left" }),
      card("e"),
      card("f", { width: 3, stack: 2 }),
      card("r2", { home: "right" }),
    ],
    { sides: "both", columns: 3, heights: "stacks" },
  );

  for (const [title, dashboard] of [
    ["the default", defaultDashboard],
    ["both-sides Stacks", bothStacks],
    ["Stacks with sides turned off", setLayout(bothStacks, { sides: "none" })],
  ] as const) {
    test(`on the phone, ${title}: every card lands at every gap and no other card moves, on the phone or on desktop`, () => {
      const phone = drawnNames(dashboard, 1);
      const wrong: string[] = [];
      for (const name of phone) {
        const others = without(phone, name);
        for (const [at, before] of [...others, null].entries()) {
          for (const joins of ["previous", "next"] as const) {
            const moved = dropCard(dashboard, idIn(dashboard, name), { home: "main", column: 0, before: before === null ? null : idIn(dashboard, before), joins }, 1);
            const same =
              moved !== null &&
              drawnNames(moved, 1).indexOf(name) === at &&
              lanes(moved, name).join() === lanes(dashboard, name).join() &&
              without(drawnNames(moved, 1), name).join() === others.join() &&
              without(drawnNames(moved, 4), name).join() === without(drawnNames(dashboard, 4), name).join();
            if (!same) wrong.push(`${name}>${before}:${joins}`);
          }
        }
      }
      expect(wrong).toEqual([]);
    });
  }

  for (const heights of ["even", "masonry", "stacks"] as const) {
    for (const sides of ["none", "left"] as const) {
      test(`${heights}, sides turned off to ${sides}: every card lands at every gap and no other card moves`, () => {
        const dashboard = setLayout({ ...bothStacks, heights }, { sides });
        const zones = (one: Dashboard) => zonesOf(drawnLayout(one, 4)).map((zone) => names(zone.cards.map((drawn) => drawn.widget)));
        const start = zones(dashboard);
        const wrong: string[] = [];
        for (const name of start.flat()) {
          for (const [index, zone] of zonesOf(drawnLayout(dashboard, 4)).entries()) {
            const others = without(start[index] ?? [], name);
            for (const [at, before] of [...others, null].entries()) {
              for (const joins of ["previous", "next"] as const) {
                const moved = dropCard(dashboard, idIn(dashboard, name), { home: zone.home, column: zone.column, before: before === null ? null : idIn(dashboard, before), joins }, 4);
                const expected = start.map((order, other) => (other === index ? others.toSpliced(at, 0, name) : without(order, name)));
                const same = moved !== null && zones(moved).join("|") === expected.join("|") && lanes(moved, name).join() === lanes(dashboard, name).join();
                if (!same) wrong.push(`${name}>${zone.home}${zone.column}:${before}:${joins}`);
              }
            }
          }
        }
        expect(wrong).toEqual([]);
      });
    }
  }

  test("within a home it keeps the other Widget objects, and a move back gives the same dashboard", () => {
    const sides = board([card("a"), card("b"), card("r", { home: "right" }), card("c")], { sides: "right" });
    const moved = drop(sides, "c", "main", 0, "a");
    expect(homeOf(moved, "main")).toEqual(["c", "a", "b"]);
    expect(moved.widgets.find((one) => one.kind === "a")).toBe(sides.widgets[0]);
    expect(sameDashboard(drop(drop(sides, "a", "right", 0, null), "a", "main", 0, "b"), sides)).toBe(true);
  });

  test("a move that changes no home or stack order gives back the same object", () => {
    const stacks = board([card("a"), card("b", { stack: 1 }), card("c")], { heights: "stacks" });
    expect(drop(stacks, "b", "main", 1, null)).toBe(stacks);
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
