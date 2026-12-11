import { lists } from "../copy/lists.js";
import { terms } from "../copy/terms.js";
import { applicationType } from "../entities/applications.js";
import type { ReminderState } from "../fixed-lists.js";
import { type EntitySlug, entityTypeOf, entityTypes } from "../registry.js";
import type { ListFilter } from "./filters.js";
import { defaultListState, type ListState } from "./state.js";

export interface BuiltInView {
  entityType: EntitySlug;
  key: string;
  name: string;
  state: ListState;
  saved: readonly (keyof ListState)[];
  home?: true;
}

export const allViewKey = "all";

const open: ReminderState = "open";

const homes: Partial<Record<EntitySlug, { key: string; name: string; filters: readonly ListFilter[] }>> = {
  tasks: { key: "todo", name: lists.views.todo, filters: [{ field: "state", type: "fixed", values: [open] }] },
};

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
    .map((type) => {
      const home = homes[type.slug];
      return {
        entityType: type.slug,
        key: home?.key ?? allViewKey,
        name: home?.name ?? lists.views.all,
        state: { ...defaultListState(type), filters: home?.filters ?? [] },
        saved: ["sort", "group", "viewType", "columns", "hiddenColumns", "hideEmpty", "cardFields"] as const,
        home: true as const,
      };
    }),
];

export const homeViewOf = (entityType: string): BuiltInView | undefined => builtInViews.find((view) => view.home && view.entityType === entityType);

export const isHomeView = (view: { entityType: string; key: string | null }): boolean => view.key !== null && homeViewOf(view.entityType)?.key === view.key;

export const homeTabName = (entityType: string): string => homeViewOf(entityType)?.name ?? lists.views.all;

export function viewTitle(view: { entityType: string; key: string | null; name: string }): string {
  const type = view.key === allViewKey ? entityTypeOf(view.entityType) : undefined;
  return type ? lists.views.allOf(type.labels.title.many) : view.name;
}

export function builtInWith(builtIn: BuiltInView, stored: ListState): ListState {
  const next: Record<string, unknown> = { ...builtIn.state };
  for (const key of builtIn.saved) next[key] = stored[key];
  return next as unknown as ListState;
}
