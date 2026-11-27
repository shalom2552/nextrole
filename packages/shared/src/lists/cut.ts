import type { ListResult } from "./apply.js";
import { groupKeyOf, type ListGroup } from "./groups.js";
import type { ListState } from "./state.js";
import type { SavedView } from "./views.js";

export interface CutGroup extends ListGroup {
  count: number;
}

export interface ListCut {
  groups: readonly CutGroup[];
  matched: number;
  total: number;
}

export interface ViewCut extends ListCut {
  view: SavedView;
  state: ListState;
  next: string | null;
}

const counted = (group: ListGroup, rows: ListGroup["rows"]): CutGroup => ({ ...group, rows, count: group.rows.length });

export function cutListResult(result: ListResult, state: Pick<ListState, "viewType" | "hiddenColumns">, show: number): ListCut {
  const counts = { matched: result.records.length, total: result.total };
  if (state.viewType === "kanban") {
    const hidden = new Set(state.hiddenColumns);
    return { ...counts, groups: result.groups.map((group) => counted(group, hidden.has(groupKeyOf(group.key)) ? [] : group.rows.slice(0, show))) };
  }
  let left = show;
  const groups = result.groups.flatMap((group) => {
    if (left === 0 || group.rows.length === 0) return [];
    const rows = group.rows.slice(0, left);
    left -= rows.length;
    return [counted(group, rows)];
  });
  return { ...counts, groups };
}
