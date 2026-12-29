import { changeLabel, copy, dashboardWidgetLimit, defaultDashboard, type Dashboard, type Widget, sideChoices, viewWidgetTitle, widthChoices } from "@nextrole/shared";
import { count } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { withoutJournal } from "../journal/journal.js";
import { changes } from "../journal/tables.js";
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

const inject = (method: "GET" | "PUT" | "PATCH" | "DELETE" | "POST", url: string, payload?: object) => testApp.app.inject({ method, url, payload });

const read = async (): Promise<Dashboard> => (await inject("GET", "/api/dashboard")).json();

const save = (body: object) => inject("PUT", "/api/dashboard", body);

const setOptions = (id: string, options: object) => inject("PATCH", "/api/dashboard", { options: { id, options } });

const undo = (id: string) => inject("POST", `/api/changes/${id}/undo`);

const changeCount = async () => (await testApp.database.db.select({ n: count() }).from(changes))[0]?.n ?? 0;

const [first, second, ...rest] = defaultDashboard.widgets as [Widget, Widget, ...Widget[]];

let made = 0;

const widget = (kind: string, options: Record<string, unknown> = {}): Widget => ({
  id: `0190a1b2-0068-7000-8000-${(++made).toString(16).padStart(12, "0")}`,
  kind,
  options,
  width: 1,
  home: "main",
  stack: 0,
});

const withWidgets = (...widgets: Widget[]): Dashboard => ({ ...defaultDashboard, widgets: [...defaultDashboard.widgets, ...widgets] });

const threeColumns: Dashboard = {
  ...defaultDashboard,
  sides: "both",
  columns: 3,
  heights: "stacks",
  band: { show: "numbers", look: "page", buttons: 3 },
  widgets: [{ ...second, stack: 2 }, first, ...rest],
};

test("with no saved layout the Dashboard reads as the default", async () => {
  const response = await inject("GET", "/api/dashboard");

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual(defaultDashboard);
});

test("a save writes the whole layout as one change and answers the read", async () => {
  const before = await changeCount();

  const response = await save(threeColumns);

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ data: threeColumns, change: { id: expect.any(String), label: changeLabel.dashboardSaved } });
  expect(await read()).toEqual(threeColumns);
  expect(await changeCount()).toBe(before + 1);

  const next = { ...threeColumns, widgets: threeColumns.widgets.slice(1) };
  expect((await save(next)).json()).toEqual({ data: next, change: { id: expect.any(String), label: changeLabel.dashboardSaved } });
  expect(await read()).toEqual(next);
  expect(await changeCount()).toBe(before + 2);
});

test("a save the same as the stored layout writes nothing, on the default and on a saved layout", async () => {
  const before = await changeCount();
  expect((await save(defaultDashboard)).json()).toEqual({ data: defaultDashboard, change: null });
  const sideFirst = { ...defaultDashboard, widgets: defaultDashboard.widgets.toSorted((a, b) => Number(b.home === "right") - Number(a.home === "right")) };
  expect((await save(sideFirst)).json()).toEqual({ data: defaultDashboard, change: null });
  expect(await changeCount()).toBe(before);

  await save(threeColumns);
  const after = await changeCount();
  const reordered = { ...threeColumns, widgets: [first, { ...second, stack: 2 }, ...rest] };
  expect((await save(reordered)).json()).toEqual({ data: threeColumns, change: null });
  expect(await changeCount()).toBe(after);
});

test("a save is refused with the reason of the first rule it breaks and writes nothing", async () => {
  const { errors } = copy.dashboard;
  const { layout: said } = errors;
  const { names } = said;
  const note = copy.dashboard.kinds.stickyNote.errors.note;
  const withFirst = (change: Record<string, unknown>) => ({ ...defaultDashboard, widgets: [{ ...first, ...change }, ...defaultDashboard.widgets.slice(1)] });
  const before = await changeCount();
  const refused: [body: unknown, message: string][] = [
    [[], said.layout],
    [{ ...defaultDashboard, sides: "top" }, said.choice(names.sides, sideChoices)],
    [{ ...defaultDashboard, columns: 4 }, said.choice(names.columns, [1, 2, 3])],
    [{ ...defaultDashboard, heights: "tall" }, said.choice(names.heights, ["even", "masonry", "stacks"])],
    [{ ...defaultDashboard, band: null }, said.band],
    [{ ...defaultDashboard, band: { ...defaultDashboard.band, show: "all" } }, said.choice(names.show, ["hidden", "greeting", "numbers", "buttons"])],
    [{ ...defaultDashboard, band: { ...defaultDashboard.band, look: "glass" } }, said.choice(names.look, ["card", "page"])],
    [{ ...defaultDashboard, band: { ...defaultDashboard.band, buttons: 0 } }, said.choice(names.buttons, [1, 2, 3])],
    [{ ...defaultDashboard, widgets: {} }, said.widgets],
    [withWidgets(...Array.from({ length: dashboardWidgetLimit - defaultDashboard.widgets.length + 1 }, () => widget("quiet"))), errors.full(dashboardWidgetLimit)],
    [{ ...defaultDashboard, widgets: ["quiet"] }, said.widget],
    [withFirst({ id: "nope" }), errors.id],
    [withFirst({ kind: "Quiet threads" }), said.kind],
    [withFirst({ options: [] }), errors.options],
    [withFirst({ width: 4 }), said.choice(names.width, widthChoices)],
    [withFirst({ home: "top" }), said.choice(names.home, ["left", "main", "right"])],
    [withFirst({ stack: 3 }), said.choice(names.stack, [0, 1, 2])],
    [withWidgets({ ...first, id: first.id.toUpperCase() }), said.repeated],
    [withWidgets(widget("stickyNote", { note: "Call Dana" })), note],
  ];

  for (const [body, message] of refused) {
    const response = await inject("PUT", "/api/dashboard", body as object);
    expect(response.statusCode, message).toBe(400);
    expect(response.json()).toEqual({ message });
  }
  expect(await changeCount()).toBe(before);
  expect(await read()).toEqual(defaultDashboard);
});

test("undoing a save restores the layout before it, and undoing the first brings the default back", async () => {
  const firstSave = (await save(threeColumns)).json().change.id;
  const next = { ...threeColumns, columns: 1 as const };
  const secondSave = (await save(next)).json().change.id;

  expect((await undo(secondSave)).statusCode).toBe(200);
  expect(await read()).toEqual(threeColumns);

  expect((await undo(firstSave)).statusCode).toBe(200);
  expect(await read()).toEqual(defaultDashboard);
});

test("a save keeps a kind it does not know, with its options as sent", async () => {
  const kept = { ...widget("comingSoon", { text: "Call Dana" }), width: 2 as const };

  expect((await save(withWidgets(kept))).statusCode).toBe(200);

  expect((await read()).widgets.at(-1)).toEqual(kept);
});

test("a stored entry the reader cannot read is dropped from the read", async () => {
  const broken = { ...first, id: "0190a1b2-0068-7000-8000-00000000beef", width: 7 };
  await withoutJournal(testApp.database.db, (tx) => tx.insert(dashboard).values({ layout: { ...defaultDashboard, widgets: [broken, first] } }));

  expect((await read()).widgets).toEqual([first]);
});

test("a first save racing another first save writes on top of it", async () => {
  const oneColumn = { ...defaultDashboard, columns: 1 as const };
  const racing = await whileHeld(
    testApp.database.db,
    (tx) => tx.insert(dashboard).values({ layout: threeColumns }),
    () => save(oneColumn),
  );

  expect(racing.statusCode).toBe(200);
  expect(racing.json().change).not.toBeNull();
  expect(await read()).toEqual(oneColumn);
});

test("an options change saves in place as one change named for its Widget, and one that changes nothing writes nothing", async () => {
  const { kinds, changes: said } = copy.dashboard;
  const before = await changeCount();

  const response = await setOptions(first.id, { show: 10 });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ data: await read(), change: { id: expect.any(String), label: said.optionsChanged(kinds.reminders.title) } });
  expect((await read()).widgets[0]).toEqual({ ...first, options: { show: 10 } });
  expect(await changeCount()).toBe(before + 1);

  for (const options of [{ show: 10 }, {}]) expect((await setOptions(first.id, options)).json()).toEqual({ data: await read(), change: null });
  expect(await changeCount()).toBe(before + 1);

  expect((await undo(response.json().change.id)).statusCode).toBe(200);
  expect(await read()).toEqual(defaultDashboard);
});

test("an options change names an unknown Widget with a 404 and a bad body with a 400, and writes nothing", async () => {
  const { errors } = copy.dashboard;
  const before = await changeCount();

  const gone = await setOptions("0190a1b2-0068-7000-8000-00000000ffff", { show: 5 });
  expect(gone.statusCode).toBe(404);
  expect(gone.json()).toEqual({ message: errors.gone });

  const refused: [body: object, message: string][] = [
    [{}, errors.oneChange],
    [{ options: { id: first.id, options: {} }, remove: first.id }, errors.oneChange],
    [{ remove: first.id }, errors.unknownChange("remove")],
    [{ options: { id: "nope", options: {} } }, errors.id],
    [{ options: { id: first.id, options: [] } }, errors.options],
  ];
  for (const [body, message] of refused) {
    const response = await inject("PATCH", "/api/dashboard", body);
    expect(response.statusCode, message).toBe(400);
    expect(response.json()).toEqual({ message });
  }
  expect(await changeCount()).toBe(before);
});

const saveNote = async (title: string): Promise<string> => (await inject("POST", "/api/entities/notes", { title })).json().data.id;

const saveView = async (name: string): Promise<string> => (await inject("POST", "/api/views", { entityType: "contacts", name, state: {} })).json().data.id;

test("a Sticky Note's options change is named by its Note and the option, a deleted Note by the kind", async () => {
  const { kinds, changes: said } = copy.dashboard;
  const named = (text: string) => said.named(kinds.stickyNote.title, text);
  const note = await saveNote("Salary research 70");
  const sticky = widget("stickyNote", { note });
  await save(withWidgets(sticky));
  const other = await saveNote("Salary research 71");

  expect((await setOptions(sticky.id, { note: other })).json().change.label).toBe(kinds.stickyNote.changed.note(named("Salary research 70")));

  expect((await inject("DELETE", `/api/entities/notes/${other}`, {})).statusCode).toBe(200);
  expect((await setOptions(sticky.id, { note })).json().change.label).toBe(kinds.stickyNote.changed.note(kinds.stickyNote.title));
});

test("a Saved View's options change is named by its view, numbered as its header is", async () => {
  const { kinds, changes: said } = copy.dashboard;
  const view = await saveView("Recruiters 70");
  const one = widget("savedView", { view, show: 5 });
  const two = widget("savedView", { view, show: 5 });
  await save(withWidgets(one, two));

  expect((await setOptions(two.id, { show: 10 })).json().change.label).toBe(
    said.optionsChanged(said.named(kinds.savedView.title, copy.dashboard.nth(viewWidgetTitle({ entityType: "contacts", key: null, name: "Recruiters 70" }), 2))),
  );
});

test("a Sticky Note option the reader refuses is a 400 at the field and writes nothing", async () => {
  const sticky = widget("stickyNote");
  await save(withWidgets(sticky));
  const before = await changeCount();

  const response = await setOptions(sticky.id, { note: "Call Dana" });

  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({ message: copy.dashboard.kinds.stickyNote.errors.note });
  expect(await changeCount()).toBe(before);
});

test("reads, saves and options changes take the same statements for a few Widgets as for many", async () => {
  const counts = async (layout: Dashboard) => {
    await save(layout);
    const last = layout.widgets.at(-1) as Widget;
    return {
      read: await countStatements(() => inject("GET", "/api/dashboard")),
      save: await countStatements(() => save({ ...layout, columns: 3 })),
      same: await countStatements(() => save({ ...layout, columns: 3 })),
      options: await countStatements(() => setOptions(last.id, { show: 20 })),
    };
  };
  const few = await counts(withWidgets(widget("quiet")));
  const many = await counts(withWidgets(...Array.from({ length: 30 }, () => widget("quiet"))));

  expect(many).toEqual(few);
});

test("names cost one statement per source, only on an options change while a Widget named by it is placed", async () => {
  const counts = async (...placed: Widget[]) => {
    const last = widget("quiet");
    await save(withWidgets(...placed, last));
    return countStatements(() => setOptions(last.id, { show: 20 }));
  };
  const plain = await counts();
  const one = await counts(widget("savedView", { view: await saveView("Counted 70") }));
  const both = await counts(widget("savedView", { view: await saveView("Counted 71") }), widget("stickyNote", { note: await saveNote("Counted 72") }));
  const many = await counts(
    ...(
      await Promise.all([0, 1, 2, 3, 4].map(async (n) => [widget("savedView", { view: await saveView(`Counted 73 ${n}`) }), widget("stickyNote", { note: await saveNote(`Counted 74 ${n}`) })]))
    ).flat(),
  );

  expect(one).toBe(plain + 1);
  expect(both).toBe(plain + 2);
  expect(many).toBe(both);
});
