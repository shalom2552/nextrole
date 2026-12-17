import { allViewKey, type EntityType, type SavedView } from "@nextrole/shared";
import { pipelinePath } from "../applications/paths";
import { listPath } from "../entities/paths";

const builtInPaths: Readonly<Record<string, string>> = { pipeline: pipelinePath };

export interface ViewOf {
  view: SavedView;
  type: EntityType;
}

export function viewOpening({ view, type }: ViewOf): { to: string; search?: { view: string }; place: string } {
  if (view.key === allViewKey) return { to: listPath(type), search: { view: allViewKey }, place: type.labels.title.many };
  const path = view.key === null ? undefined : builtInPaths[view.key];
  if (path) return { to: path, place: view.name };
  return { to: listPath(type), search: { view: view.id }, place: type.labels.title.many };
}
