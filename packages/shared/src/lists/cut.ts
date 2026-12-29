import type { EntityRecord } from "../fields/entity-values.js";
import type { ListResult } from "./apply.js";
import type { ListField } from "./fields.js";
import { localDay } from "./filters.js";
import { groupKeyOf, type ListGroup } from "./groups.js";
import type { ListContext } from "./kinds.js";
import type { ListState } from "./state.js";
import type { SavedView } from "./views.js";

interface CutGroup extends ListGroup {
  count: number;
}

interface ListCut {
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

export interface CutParts {
  state: Pick<ListState, "viewType" | "hiddenColumns" | "calendarField">;
  fields: readonly ListField[];
  context: ListContext;
  today: string;
}

function nearestFirst(rows: ListGroup["rows"], { state, fields, context, today }: CutParts): ListGroup["rows"] {
  const field = state.viewType === "calendar" ? fields.find((one) => one.key === state.calendarField) : undefined;
  if (!field) return rows;
  const days = new Map(rows.map((row) => [row, localDay(field.filterValue(row, context), context.timeZone)]));
  const on = (row: EntityRecord) => days.get(row) ?? "";
  const past = rows.filter((row) => on(row) !== "" && on(row) < today).toReversed();
  return [...rows.filter((row) => on(row) >= today), ...past.sort((a, b) => (on(a) < on(b) ? 1 : on(a) > on(b) ? -1 : 0)), ...rows.filter((row) => on(row) === "")];
}

export function cutListResult(result: ListResult, parts: CutParts, show: number): ListCut {
  const { state } = parts;
  const counts = { matched: result.records.length, total: result.total };
  if (state.viewType === "kanban") {
    const hidden = new Set(state.hiddenColumns);
    return { ...counts, groups: result.groups.map((group) => counted(group, hidden.has(groupKeyOf(group.key)) ? [] : group.rows.slice(0, show))) };
  }
  let left = show;
  const groups = result.groups.flatMap((group) => {
    if (left === 0 || group.rows.length === 0) return [];
    const rows = nearestFirst(group.rows, parts).slice(0, left);
    left -= rows.length;
    return [counted(group, rows)];
  });
  return { ...counts, groups };
}
