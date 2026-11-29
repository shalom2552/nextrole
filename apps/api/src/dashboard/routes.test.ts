import { type Dashboard, changeLabel, copy, dashboardEditLabel, dashboardWidgetLimit, defaultDashboard, type Widget } from "@nextrole/shared";
import { count } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { changes } from "../journal/tables.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp, whileHeld } from "../test-app.js";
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

const quiet = { kind: "quiet", span: 1, options: {} };

async function added(body = quiet): Promise<Widget> {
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
  const second = await added({ kind: "quiet", span: 2, options: { show: 10 } });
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

  const response = await edit({ add: { kind: "quiet", span: 3, options: { show: 5 } } });

  const widgets: Widget[] = response.json().data.widgets;
  expect(widgets).toHaveLength(defaultDashboard.widgets.length + 1);
  expect(widgets.at(-1)).toEqual({ id: expect.any(String), kind: "quiet", span: 3, options: { show: 5 } });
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
  const response = await edit({ add: quiet });
  const placed: Widget = response.json().data.widgets.at(-1);

  const labels = [
    response.json().change.label,
    await label({ options: { id: placed.id, options: { show: 10 } } }),
    await label({ resize: { id: placed.id, span: 2 } }),
    await label({ remove: placed.id }),
  ];
  const second = copy.dashboard.nth(kinds.quiet.title, 2);
  expect(labels).toEqual([said.added(second), said.optionsChanged(second), said.resized(second, sizes[2]), said.removed(second)]);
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

  const second = await added({ kind: "quiet", span: 1, options: { show: 10 } });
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
    [{ add: { kind: "Quiet threads", span: 1, options: {} } }, errors.kind],
    [{ add: { kind: "quiet", span: 4, options: {} } }, errors.span(3)],
    [{ add: { kind: "quiet", span: 1, options: [] } }, errors.options],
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

const saveNote = async (title: string): Promise<string> => (await inject("POST", "/api/entities/notes", { title })).json().data.id;

test("a Sticky Note is named by its Note as its header is, and a deleted Note by the kind", async () => {
  const { kinds, changes: said } = copy.dashboard;
  const named = (text: string) => said.named(kinds.stickyNote.title, text);
  const id = await saveNote("Salary research 70");
  const placed = await edit({ add: { kind: "stickyNote", span: 1, options: { note: id } } });
  const widget: Widget = placed.json().data.widgets.at(-1);

  expect(placed.json().change.label).toBe(said.added(named("Salary research 70")));
  expect(widget.options).toEqual({ note: id });
  const other = await saveNote("Salary research 71");
  const moved = await edit({ options: { id: widget.id, options: { note: other } } });
  expect(moved.json().change.label).toBe(kinds.stickyNote.changed.note(named("Salary research 70")));

  expect((await inject("DELETE", `/api/entities/notes/${other}`, {})).statusCode).toBe(200);
  expect((await edit({ remove: widget.id })).json().change.label).toBe(said.removed(kinds.stickyNote.title));
});

test("a refused Sticky Note option is a 400 at the field and writes nothing", async () => {
  const words = copy.dashboard.kinds.stickyNote;
  const note = await added({ kind: "stickyNote", span: 1, options: {} });
  const saved = await read();
  const before = await changeCount();
  const refused: [options: object, message: string][] = [
    [{ note: "Call Dana" }, words.errors.note],
    [{ note: { type: "doc" } }, words.errors.note],
  ];

  for (const [options, message] of refused) {
    for (const body of [{ options: { id: note.id, options } }, { add: { kind: "stickyNote", span: 1, options } }]) {
      const response = await edit(body);
      expect(response.statusCode, message).toBe(400);
      expect(response.json()).toEqual({ message });
    }
  }
  expect(await changeCount()).toBe(before);
  expect(await read()).toEqual(saved);
});

test("a Sticky Note's old text, title and color options are dropped, and an edit of only those writes nothing", async () => {
  const id = await saveNote("Ideas");
  const note = await added({ kind: "stickyNote", span: 1, options: { note: id, text: { type: "doc" }, title: "Call Dana", color: "0190a1b2-0069-7000-8000-0000000000c1" } });
  expect(note.options).toEqual({ note: id });
  const before = await changeCount();

  const response = await edit({ options: { id: note.id, options: { text: { type: "doc" }, title: "Call Dana", color: null } } });
  expect(response.statusCode).toBe(200);
  expect(await changeCount()).toBe(before);
  expect((await read()).widgets.at(-1)?.options).toEqual({ note: id });
});

test("other kinds' options are stored as sent", async () => {
  const placed = await added({ kind: "quiet", span: 1, options: { text: "Call Dana", color: "red" } });

  expect(placed.options).toEqual({ text: "Call Dana", color: "red" });
});

test("a full Dashboard refuses another Widget", async () => {
  for (let n = defaultDashboard.widgets.length; n < dashboardWidgetLimit; n++) await added();

  const response = await edit({ add: quiet });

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
  const broken = { id: "0190a1b2-0068-7000-8000-00000000beef", kind: "quiet", span: 7, options: {} };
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

test("reads and edits take the same statements for a few Widgets as for many", async () => {
  const counts = async () => {
    const last = (await read()).widgets.at(-1) as Widget;
    return {
      read: await countStatements(() => inject("GET", "/api/dashboard")),
      add: await countStatements(() => edit({ add: quiet })),
      move: await countStatements(() => edit({ move: { id: last.id, to: first.id } })),
      resize: await countStatements(() => edit({ resize: { id: last.id, span: 2 } })),
      options: await countStatements(() => edit({ options: { id: last.id, options: { show: 20 } } })),
      preset: await countStatements(() => edit({ preset: "wideCenter" })),
      same: await countStatements(() => edit({ preset: "wideCenter" })),
      remove: await countStatements(() => edit({ remove: last.id })),
      reset: await countStatements(() => inject("DELETE", "/api/dashboard")),
    };
  };
  await added();
  const few = await counts();
  await added();
  for (let n = 0; n < 30; n++) await added();
  const many = await counts();

  expect(many).toEqual(few);
});

const saveView = async (name: string): Promise<string> => (await inject("POST", "/api/views", { entityType: "contacts", name, state: {} })).json().data.id;

test("a Saved View's change names it by its view, as its header does, and a deleted view by the kind", async () => {
  const { kinds, changes: said } = copy.dashboard;
  const named = (text: string) => said.named(kinds.savedView.title, text);
  const id = await saveView("Recruiters 70");
  const placed = await edit({ add: { kind: "savedView", span: 2, options: { view: id, show: 5 } } });
  const widget: Widget = placed.json().data.widgets.at(-1);
  const second = await edit({ add: { kind: "savedView", span: 2, options: { view: id, show: 5 } } });

  expect(placed.json().change.label).toBe(said.added(named("Recruiters 70")));
  expect(second.json().change.label).toBe(said.added(named(copy.dashboard.nth("Recruiters 70", 2))));
  expect((await edit({ options: { id: widget.id, options: { show: 10 } } })).json().change.label).toBe(said.optionsChanged(named("Recruiters 70")));

  expect((await inject("DELETE", `/api/views/${id}`, {})).statusCode).toBe(200);
  expect((await edit({ remove: widget.id })).json().change.label).toBe(said.removed(kinds.savedView.title));
});

test("view names cost one statement, only on an edit that names a Widget while a Saved View is placed", async () => {
  const counts = async () => {
    const last = (await read()).widgets.at(-1) as Widget;
    const spare = await added();
    return {
      read: await countStatements(() => inject("GET", "/api/dashboard")),
      options: await countStatements(() => edit({ options: { id: last.id, options: { show: 20 } } })),
      preset: await countStatements(() => edit({ preset: "wideCenter" })),
      remove: await countStatements(() => edit({ remove: spare.id })),
    };
  };
  await added();
  const plain = await counts();
  const id = await saveView("Counted 70");
  await added({ kind: "savedView", span: 2, options: { view: id } });
  const one = await counts();
  for (let n = 0; n < 5; n++) await added({ kind: "savedView", span: 2, options: { view: await saveView(`Counted 70 ${n}`) } });
  const many = await counts();

  expect(one).toEqual({ ...plain, options: plain.options + 1, remove: plain.remove + 1 });
  expect(many).toEqual(one);
});

test("Note titles cost one statement, only on an edit that names a Widget while a Sticky Note is placed", async () => {
  const counts = async () => {
    const last = (await read()).widgets.at(-1) as Widget;
    const spare = await added();
    return {
      read: await countStatements(() => inject("GET", "/api/dashboard")),
      options: await countStatements(() => edit({ options: { id: last.id, options: { show: 20 } } })),
      preset: await countStatements(() => edit({ preset: "wideCenter" })),
      remove: await countStatements(() => edit({ remove: spare.id })),
    };
  };
  await added();
  const plain = await counts();
  await added({ kind: "stickyNote", span: 1, options: { note: await saveNote("Counted 70") } });
  await added();
  const one = await counts();
  for (let n = 0; n < 5; n++) await added({ kind: "stickyNote", span: 1, options: { note: await saveNote(`Counted 70 ${n}`) } });
  await added();
  const many = await counts();

  expect(one).toEqual({ ...plain, options: plain.options + 1, remove: plain.remove + 1 });
  expect(many).toEqual(one);
});
