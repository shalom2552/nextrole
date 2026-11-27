import { type Dashboard, changeLabel, copy, dashboardEditLabel, dashboardWidgetLimit, defaultDashboard, type Widget } from "@nextrole/shared";
import { count } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { changes } from "../journal/tables.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp, whileHeld } from "../test-app.js";
import { dashboard } from "./table.js";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, (tx) => tx.delete(dashboard));
});

const inject = (method: "GET" | "PATCH" | "DELETE" | "POST", url: string, payload?: object) => testApp.app.inject({ method, url, payload });

const read = async (): Promise<Dashboard> => (await inject("GET", "/api/dashboard")).json();

const edit = (body: object) => inject("PATCH", "/api/dashboard", body);

const undo = (id: string) => inject("POST", `/api/changes/${id}/undo`);

const changeCount = async () => (await testApp.database.db.select({ n: count() }).from(changes))[0]?.n;

const [first, ...rest] = defaultDashboard.widgets as [Widget, ...Widget[]];

const untouched: Dashboard = { ...defaultDashboard, custom: false };

const needsYou = { kind: "needsYou", span: 1, options: {} };

async function added(body = needsYou): Promise<Widget> {
  const response = await edit({ add: body });
  expect(response.statusCode).toBe(200);
  return response.json().data.widgets.at(-1);
}

test("with no saved layout the Dashboard reads as the default", async () => {
  const response = await inject("GET", "/api/dashboard");

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual(untouched);
});

test("each edit is one change labeled from the layout before it", async () => {
  const before = await changeCount();
  const second = await added({ kind: "needsYou", span: 2, options: { show: 10 } });
  const steps = [
    { preset: "wideCenter" },
    { move: { id: second.id, to: first.id } },
    { resize: { id: first.id, span: 3 } },
    { options: { id: first.id, options: { show: 20 } } },
    { remove: second.id },
  ] as const;

  for (const step of steps) {
    const stored = await read();
    const response = await edit(step);
    expect(response.statusCode).toBe(200);
    expect(response.json().change).toEqual({ id: expect.any(String), label: dashboardEditLabel(stored, step) });
    expect(response.json().data).toEqual(await read());
  }

  expect(await changeCount()).toBe((before ?? 0) + steps.length + 1);
  expect(await read()).toEqual({ preset: "wideCenter", custom: true, widgets: [{ ...first, span: 3, options: { show: 20 } }, ...rest] });
});

test("an add answers the new Widget last, with the span asked for even past the preset's columns", async () => {
  await edit({ preset: "twoEven" });

  const response = await edit({ add: { kind: "needsYou", span: 3, options: { show: 5 } } });

  const widgets: Widget[] = response.json().data.widgets;
  expect(widgets).toHaveLength(defaultDashboard.widgets.length + 1);
  expect(widgets.at(-1)).toEqual({ id: expect.any(String), kind: "needsYou", span: 3, options: { show: 5 } });
  expect(defaultDashboard.widgets.map((widget) => widget.id)).not.toContain(widgets.at(-1)?.id);
});

test("a resize keeps the span asked for, so a three-column preset shows it again", async () => {
  await edit({ preset: "wideLeft" });
  expect((await edit({ resize: { id: first.id, span: 3 } })).json().change).not.toBeNull();

  await edit({ preset: "threeEven" });

  expect((await read()).widgets).toEqual([{ ...first, span: 3 }, ...rest]);
});

test("a change's label names the Widget the way its header does", async () => {
  const { kinds, changes: said, sizes } = copy.dashboard;
  const label = async (body: object) => (await edit(body)).json().change.label;
  const response = await edit({ add: { kind: "needsYou", span: 1, options: { kinds: "quiet" } } });
  const quiet: Widget = response.json().data.widgets.at(-1);

  expect([
    response.json().change.label,
    await label({ options: { id: quiet.id, options: { show: 10 } } }),
    await label({ resize: { id: quiet.id, span: 2 } }),
    await label({ remove: quiet.id }),
  ]).toEqual([
    said.added(kinds.needsYou.types.quiet),
    said.optionsChanged(kinds.needsYou.types.quiet),
    said.resized(kinds.needsYou.types.quiet, sizes[2]),
    said.removed(kinds.needsYou.types.quiet),
  ]);
});

test("undoing the first edit brings the default back", async () => {
  const response = await edit({ preset: "wideLeft" });
  expect((await read()).custom).toBe(true);

  expect((await undo(response.json().change.id)).statusCode).toBe(200);

  expect(await read()).toEqual(untouched);
});

test("reset deletes the saved layout and Undo puts it back", async () => {
  await edit({ preset: "wideRight" });
  const second = await added();
  const saved = await read();

  const response = await inject("DELETE", "/api/dashboard");

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ data: untouched, change: { id: expect.any(String), label: changeLabel.dashboardReset } });
  expect(await read()).toEqual(untouched);

  expect((await undo(response.json().change.id)).statusCode).toBe(200);
  expect(await read()).toEqual(saved);
  expect(saved.widgets.map((widget) => widget.id)).toEqual([...defaultDashboard.widgets.map((widget) => widget.id), second.id]);
});

test("a reset with no saved layout writes nothing", async () => {
  const before = await changeCount();

  const response = await inject("DELETE", "/api/dashboard");

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ data: untouched, change: null });
  expect(await changeCount()).toBe(before);
});

test("edits that change nothing write nothing, on the default and on a saved layout", async () => {
  const noOps = (widget: Widget) => [
    { preset: "threeEven" },
    { move: { id: widget.id, to: widget.id } },
    { resize: { id: widget.id, span: widget.span } },
    { options: { id: widget.id, options: {} } },
  ];
  const before = await changeCount();
  for (const step of noOps(first)) {
    const response = await edit(step);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ data: untouched, change: null });
  }
  expect(await changeCount()).toBe(before);

  const second = await added({ kind: "needsYou", span: 1, options: { show: 10 } });
  const saved = await read();
  const after = await changeCount();
  for (const step of [...noOps(second), { options: { id: second.id, options: { show: 10 } } }]) {
    const response = await edit(step);
    expect(response.json()).toEqual({ data: saved, change: null });
  }
  expect(await changeCount()).toBe(after);
});

test("a bad edit is refused with the reason and writes nothing", async () => {
  const { errors } = copy.dashboard;
  const before = await changeCount();
  const refused: [body: object, message: string][] = [
    [{}, errors.oneChange],
    [{ preset: "wideCenter", remove: first.id }, errors.oneChange],
    [{ shuffle: true }, errors.unknownChange("shuffle")],
    [{ add: { kind: "Needs you", span: 1, options: {} } }, errors.kind],
    [{ add: { kind: "needsYou", span: 4, options: {} } }, errors.span(3)],
    [{ add: { kind: "needsYou", span: 1, options: [] } }, errors.options],
    [{ remove: "nope" }, errors.id],
    [{ move: { id: first.id, to: 2 } }, errors.moveTo],
    [{ preset: "fourEven" }, errors.preset("fourEven")],
  ];

  for (const [body, message] of refused) {
    const response = await edit(body);
    expect(response.statusCode, JSON.stringify(body)).toBe(400);
    expect(response.json()).toEqual({ message });
  }
  expect(await changeCount()).toBe(before);
  expect(await read()).toEqual(untouched);
});

test("a full Dashboard refuses another Widget", async () => {
  for (let n = defaultDashboard.widgets.length; n < dashboardWidgetLimit; n++) await added();

  const response = await edit({ add: needsYou });

  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({ message: copy.dashboard.errors.full(dashboardWidgetLimit) });
  expect((await read()).widgets).toHaveLength(dashboardWidgetLimit);
});

test("an edit naming an unknown Widget is a 404", async () => {
  const unknown = "0190a1b2-0068-7000-8000-00000000ffff";
  const before = await changeCount();

  for (const step of [{ remove: unknown }, { move: { id: unknown, to: first.id } }, { move: { id: first.id, to: unknown } }, { resize: { id: unknown, span: 2 } }, { options: { id: unknown, options: { show: 5 } } }]) {
    const response = await edit(step);
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ message: copy.dashboard.errors.gone });
  }
  expect(await changeCount()).toBe(before);
});

test("a saved Widget the reader cannot read stays stored through edits", async () => {
  const broken = { id: "0190a1b2-0068-7000-8000-00000000beef", kind: "needsYou", span: 7, options: {} };
  await withoutJournal(testApp.database.db, (tx) => tx.insert(dashboard).values({ preset: "threeEven", widgets: [broken, first] }));

  expect((await read()).widgets).toEqual([first]);
  expect((await edit({ remove: broken.id })).statusCode).toBe(404);
  expect((await edit({ resize: { id: first.id, span: 2 } })).statusCode).toBe(200);

  const [row] = await testApp.database.db.select().from(dashboard);
  expect(row?.widgets).toEqual([broken, { ...first, span: 2 }]);
});

test("a first edit racing another first edit applies on top of it", async () => {
  const racing = await whileHeld(
    testApp.database.db,
    (tx) => tx.insert(dashboard).values({ preset: "wideCenter", widgets: [first] }),
    () => edit({ resize: { id: first.id, span: 2 } }),
  );

  expect(racing.statusCode).toBe(200);
  expect(await read()).toEqual({ preset: "wideCenter", custom: true, widgets: [{ ...first, span: 2 }] });
});

async function statements(run: () => Promise<{ statusCode: number }>): Promise<number> {
  const spy = vi.spyOn(pg.Client.prototype, "query");
  try {
    expect((await run()).statusCode).toBe(200);
    return spy.mock.calls.length;
  } finally {
    spy.mockRestore();
  }
}

test("reads and edits take the same statements for a few Widgets as for many", async () => {
  const counts = async () => {
    const last = (await read()).widgets.at(-1) as Widget;
    return {
      read: await statements(() => inject("GET", "/api/dashboard")),
      add: await statements(() => edit({ add: needsYou })),
      move: await statements(() => edit({ move: { id: last.id, to: first.id } })),
      resize: await statements(() => edit({ resize: { id: last.id, span: 2 } })),
      options: await statements(() => edit({ options: { id: last.id, options: { show: 20 } } })),
      preset: await statements(() => edit({ preset: "wideCenter" })),
      same: await statements(() => edit({ preset: "wideCenter" })),
      remove: await statements(() => edit({ remove: last.id })),
      reset: await statements(() => inject("DELETE", "/api/dashboard")),
    };
  };
  await added();
  const few = await counts();
  await added();
  for (let n = 0; n < 30; n++) await added();
  const many = await counts();

  expect(many).toEqual(few);
});
