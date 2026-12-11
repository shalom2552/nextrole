import { expect, test } from "vitest";
import { resolveEntityType } from "../fields/custom-fields.js";
import { contactType } from "../entities/contacts.js";
import { entityTypeOf } from "../registry.js";
import { lists } from "../copy/lists.js";
import { allViewKey, builtInViews, homeTabName, homeViewOf, isHomeView, viewTitle } from "./built-in-views.js";
import { boardFields, listFieldsOf } from "./fields.js";
import { parseListState } from "./state.js";

test("every built-in view's state parses for its type, and a kanban one groups by a board field", () => {
  expect(builtInViews.length).toBeGreaterThan(0);
  for (const view of builtInViews) {
    const type = entityTypeOf(view.entityType);
    if (!type) throw new Error(`No record type ${view.entityType}.`);
    expect(parseListState(view.state, type)).toEqual({ ok: true, value: view.state });
    if (view.state.viewType === "kanban") {
      expect(boardFields(listFieldsOf(resolveEntityType(type, []))).map((field) => field.key)).toContain(view.state.group);
    }
  }
});

test("a built-in view's key and name are each used once within its type", () => {
  const within = (part: (view: (typeof builtInViews)[number]) => string) => new Set(builtInViews.map((view) => `${view.entityType}|${part(view).toLowerCase()}`)).size;
  expect(within((view) => view.key)).toBe(builtInViews.length);
  expect(within((view) => view.name)).toBe(builtInViews.length);
});

test("the Pipeline is the Applications kanban by Stage", () => {
  expect(builtInViews.find((view) => view.key === "pipeline")).toMatchObject({ entityType: "applications", state: { viewType: "kanban", group: "stage" } });
});

test("an All view is titled by its type, and any other view by its name", () => {
  expect(viewTitle({ entityType: "contacts", key: allViewKey, name: "All" })).toBe(`All ${contactType.labels.title.many}`);
  expect(viewTitle({ entityType: "contacts", key: null, name: "Recruiters" })).toBe("Recruiters");
  expect(viewTitle({ entityType: "applications", key: "pipeline", name: "Pipeline" })).toBe("Pipeline");
});

test("Tasks open on To Do, open Tasks by day, in place of an All view; other types open on All", () => {
  expect(homeViewOf("tasks")).toMatchObject({
    key: "todo",
    name: lists.views.todo,
    state: { filters: [{ field: "state", type: "fixed", values: ["open"] }], sort: { field: "day", direction: "asc" } },
  });
  expect(builtInViews.some((view) => view.entityType === "tasks" && view.key === allViewKey)).toBe(false);
  expect(homeTabName("tasks")).toBe(lists.views.todo);
  expect(homeTabName("contacts")).toBe(lists.views.all);
  expect(viewTitle({ entityType: "tasks", key: "todo", name: lists.views.todo })).toBe(lists.views.todo);
});

test("a home view is the All view or a type's own, never the Pipeline or a saved one", () => {
  expect(isHomeView({ entityType: "tasks", key: "todo" })).toBe(true);
  expect(isHomeView({ entityType: "contacts", key: allViewKey })).toBe(true);
  expect(isHomeView({ entityType: "applications", key: "pipeline" })).toBe(false);
  expect(isHomeView({ entityType: "contacts", key: null })).toBe(false);
});
