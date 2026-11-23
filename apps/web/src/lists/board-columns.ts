import {
  type CardSetup,
  copy,
  type EntityRecord,
  groupKeyOf,
  isRequiredField,
  type ListContext,
  type ListField,
  type ListState,
  matchesFilter,
  type ResolvedEntityType,
  toggleKey,
} from "@nextrole/shared";
import type { TableGroup } from "../components/DataTable";
import type { KanbanColumn } from "../components/Kanban";
import { newLabel, newPath } from "../entities/paths";

export interface BoardSetup {
  type: ResolvedEntityType;
  field: ListField;
  state: ListState;
  context: ListContext;
}

export interface Board {
  columns: readonly KanbanColumn<EntityRecord>[];
  order: readonly string[];
  hidden: number;
  picked: number;
}

export interface BoardDisplay extends Pick<Board, "order" | "hidden" | "picked"> {
  title: string;
  columns: readonly Pick<KanbanColumn<EntityRecord>, "key" | "label" | "color" | "hidden">[];
  cards: CardSetup;
}

export const showAllColumns: Pick<ListState, "hiddenColumns" | "hideEmpty"> = { hiddenColumns: [], hideEmpty: false };

export const toggleHidden = (hidden: readonly string[], board: BoardDisplay, key: string) => toggleKey(hidden, board.order, key);

function columnMatcher(field: ListField, state: ListState, context: ListContext) {
  const filters = state.filters.filter((filter) => filter.field === field.key);
  const dropValue = field.grouping?.dropValue;
  if (filters.length === 0 || !dropValue) return () => true;
  return (key: string | null) => {
    const probe: EntityRecord = { id: "", createdAt: "", updatedAt: "", values: { [field.key]: dropValue(key) } };
    const value = field.filterValue(probe, context);
    return filters.every((filter) => matchesFilter(filter, value));
  };
}

export function boardColumns(groups: readonly TableGroup<EntityRecord>[], { type, field, state, context }: BoardSetup): Board {
  const required = !!field.field && isRequiredField(type, field.field);
  const matches = columnMatcher(field, state, context);
  const dropValue = field.grouping?.dropValue;
  const picked = new Set(state.hiddenColumns);
  let hidden = 0;
  let pickedShown = 0;
  const columns = groups.flatMap(({ label, ...column }): KanbanColumn<EntityRecord>[] => {
    const noValue = column.key === null;
    if ((noValue && required && column.rows.length === 0) || !matches(column.key)) return [];
    const name = label ?? "";
    const droppable = !(noValue && required);
    const value = dropValue?.(column.key) ?? null;
    const add = droppable &&
      dropValue && {
        label: copy.lists.kanban.newIn(type.labels, name),
        tooltip: newLabel(type),
        to: newPath(type),
        search: value === null ? {} : { [field.key]: value },
      };
    const mark = picked.has(groupKeyOf(column.key)) ? "picked" : state.hideEmpty && column.rows.length === 0 ? "empty" : null;
    if (mark) hidden += 1;
    if (mark === "picked") pickedShown += 1;
    return [{ ...column, label: name, droppable, ...(add && { add }), ...(mark && { hidden: mark }) }];
  });
  return { columns, order: groups.map((group) => groupKeyOf(group.key)), hidden, picked: pickedShown };
}
