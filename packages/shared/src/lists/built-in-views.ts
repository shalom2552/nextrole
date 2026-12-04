import { terms } from "../copy/terms.js";
import { applicationType } from "../entities/applications.js";
import type { EntitySlug } from "../registry.js";
import { defaultListState, type ListState } from "./state.js";

export interface BuiltInView {
  entityType: EntitySlug;
  key: string;
  name: string;
  state: ListState;
}

export const builtInViews: readonly BuiltInView[] = [
  { entityType: "applications", key: "pipeline", name: terms.pipeline.title, state: { ...defaultListState(applicationType), viewType: "kanban", group: "stage" } },
];

export const builtInSaved: readonly (keyof ListState)[] = ["filters", "sort", "hiddenColumns", "hideEmpty", "cardFields", "showArchived"];

export function builtInWith(builtIn: BuiltInView, stored: ListState): ListState {
  const next: Record<string, unknown> = { ...builtIn.state };
  for (const key of builtInSaved) next[key] = stored[key];
  return next as unknown as ListState;
}
