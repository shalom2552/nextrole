import { common } from "../copy/common.js";
import { lists } from "../copy/lists.js";
import { terms } from "../copy/terms.js";
import { applicationType } from "../entities/applications.js";
import { taskType } from "../entities/tasks.js";
import type { ReminderState } from "../fixed-lists.js";
import { type EntitySlug, entityTypeOf, entityTypes } from "../registry.js";
import { defaultListState, type ListState } from "./state.js";

export interface BuiltInView {
  entityType: EntitySlug;
  key: string;
  name: string;
  state: ListState;
  saved: readonly (keyof ListState)[];
}

export interface StarterView {
  entityType: EntitySlug;
  name: string;
  state: ListState;
}

export const allViewKey = "all";

const open: ReminderState = "open";

export const starterViews: readonly StarterView[] = [
  { entityType: "tasks", name: lists.views.todo, state: { ...defaultListState(taskType), filters: [{ field: "state", type: "fixed", values: [open] }] } },
];

export const builtInViews: readonly BuiltInView[] = [
  {
    entityType: "applications",
    key: "pipeline",
    name: terms.pipeline.title,
    state: { ...defaultListState(applicationType), viewType: "kanban", group: "stage" },
    saved: ["filters", "sort", "hiddenColumns", "hideEmpty", "cardFields", "showArchived"],
  },
  ...entityTypes
    .filter((type) => type.capabilities.savedViews)
    .map((type) => ({
      entityType: type.slug,
      key: allViewKey,
      name: lists.views.all,
      state: defaultListState(type),
      saved: ["sort", "group", "viewType", "columns", "hiddenColumns", "hideEmpty", "cardFields", "calendarField", "calendarMode"] as const,
    })),
];

interface TitledView {
  entityType: string;
  key: string | null;
  name: string;
}

export function viewTitle(view: TitledView): string {
  const type = view.key === allViewKey ? entityTypeOf(view.entityType) : undefined;
  return type ? lists.views.allOf(type.labels.title.many) : view.name;
}

export function viewWidgetTitle(view: TitledView): string {
  const type = view.key === allViewKey ? undefined : entityTypeOf(view.entityType);
  return type ? `${type.labels.title.many}${common.separator}${viewTitle(view)}` : viewTitle(view);
}

export function builtInWith(builtIn: BuiltInView, stored: ListState): ListState {
  const next: Record<string, unknown> = { ...builtIn.state };
  for (const key of builtIn.saved) next[key] = stored[key];
  return next as unknown as ListState;
}
