import { expect, test } from "vitest";
import { resolveEntityType } from "../fields/custom-fields.js";
import { contactType } from "../entities/contacts.js";
import { entityTypeOf } from "../registry.js";
import { common } from "../copy/common.js";
import { lists } from "../copy/lists.js";
import { allViewKey, builtInViews, starterViews, viewTitle, viewWidgetTitle } from "./built-in-views.js";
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

test("a view's Widget title leads with the type, once", () => {
  const { many } = contactType.labels.title;
  expect(viewWidgetTitle({ entityType: "contacts", key: null, name: "Recruiters" })).toBe(`${many}${common.separator}Recruiters`);
  expect(viewWidgetTitle({ entityType: "contacts", key: allViewKey, name: "All" })).toBe(lists.views.allOf(many));
});

test("Tasks open on All like every list; To Do, open Tasks by day, is a starter view that parses for Tasks", () => {
  expect(builtInViews.find((view) => view.entityType === "tasks")).toMatchObject({ key: allViewKey, state: { filters: [] } });
  expect(starterViews).toEqual([
    expect.objectContaining({
      entityType: "tasks",
      name: lists.views.todo,
      state: expect.objectContaining({ filters: [{ field: "state", type: "fixed", values: ["open"] }], sort: { field: "day", direction: "asc" } }),
    }),
  ]);
  for (const view of starterViews) {
    const type = entityTypeOf(view.entityType);
    if (!type) throw new Error(`No record type ${view.entityType}.`);
    expect(parseListState(view.state, type)).toEqual({ ok: true, value: view.state });
  }
});
