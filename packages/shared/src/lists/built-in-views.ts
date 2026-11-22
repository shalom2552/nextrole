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
