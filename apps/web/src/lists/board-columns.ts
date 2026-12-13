import { type CardSetup, copy, type EntityRecord, filterMatcher, groupKeyOf, type ListContext, type ListField, type ListState, type ResolvedEntityType, toggleKey } from "@nextrole/shared";
import { countOf, type TableGroup } from "../components/DataTable";
import type { KanbanColumn } from "../components/Kanban";
import { newLabel, newPath } from "../entities/paths";

interface BoardSetup {
  type: ResolvedEntityType;
  field: ListField;
  state: ListState;
  context: ListContext;
  today: string;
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

function columnMatcher({ field, state, context, today }: BoardSetup) {
  const matchers = state.filters.filter((filter) => filter.field === field.key).map((filter) => filterMatcher(filter, today));
  const dropValue = field.grouping?.dropValue;
  if (matchers.length === 0 || !dropValue) return () => true;
  return (key: string | null) => {
    const probe: EntityRecord = { id: "", createdAt: "", updatedAt: "", archivedAt: null, values: { [field.key]: dropValue(key, undefined, context) } };
    const value = field.filterValue(probe, context);
    return matchers.every((matches) => matches(value));
  };
}

export function boardColumns(groups: readonly TableGroup<EntityRecord>[], setup: BoardSetup): Board {
  const { type, field, state } = setup;
  const matches = columnMatcher(setup);
  const dropValue = field.grouping?.dropValue;
  const picked = new Set(state.hiddenColumns);
  let hidden = 0;
  let pickedShown = 0;
  const columns = groups.flatMap(({ label, refusesDrops, ...column }): KanbanColumn<EntityRecord>[] => {
    const noValue = column.key === null;
    const empty = countOf(column) === 0;
    if ((noValue && field.required && empty) || (!refusesDrops && !matches(column.key))) return [];
    const name = label ?? "";
    const droppable = !(noValue && field.required) && !refusesDrops;
    const value = field.grouping?.byTime ? column.key : (dropValue?.(column.key, undefined, setup.context) ?? null);
    const add = droppable &&
      dropValue && {
        label: copy.lists.kanban.newIn(type.labels, name),
        tooltip: newLabel(type),
        to: newPath(type),
        search: value === null ? {} : { [field.key]: value },
      };
    const mark = picked.has(groupKeyOf(column.key)) ? "picked" : state.hideEmpty && empty ? "empty" : null;
    if (mark) hidden += 1;
    if (mark === "picked") pickedShown += 1;
    return [{ ...column, label: name, droppable, ...(add && { add }), ...(mark && { hidden: mark }) }];
  });
  return { columns, order: groups.map((group) => groupKeyOf(group.key)), hidden, picked: pickedShown };
}

interface CutMoves {
  moved: ReadonlyMap<string, EntityRecord>;
  keyOf: (record: EntityRecord) => string | null;
  order: (a: EntityRecord, b: EntityRecord) => number;
  show: number;
}

export function movedCut(groups: readonly TableGroup<EntityRecord>[], { moved, keyOf, order, show }: CutMoves): readonly TableGroup<EntityRecord>[] {
  if (moved.size === 0) return groups;
  const leaving = new Map<string | null, number>();
  const arriving = new Map<string | null, EntityRecord[]>();
  for (const group of groups) {
    for (const row of group.rows) {
      const now = moved.get(row.id);
      const to = now && keyOf(now);
      if (!now || to === undefined || to === group.key) continue;
      leaving.set(group.key, (leaving.get(group.key) ?? 0) + 1);
      arriving.set(to, [...(arriving.get(to) ?? []), now]);
    }
  }
  return groups.map((group) => {
    const left = leaving.get(group.key) ?? 0;
    const come = arriving.get(group.key) ?? [];
    if (left === 0 && come.length === 0) return group;
    const count = countOf(group);
    const beyond = count > group.rows.length;
    let rows = group.rows.flatMap((row) => {
      const now = moved.get(row.id);
      return now && keyOf(now) !== group.key ? [] : [now ?? row];
    });
    for (const card of come) {
      const at = rows.findIndex((row) => order(card, row) < 0);
      if (at >= 0) rows = rows.toSpliced(at, 0, card);
      else if (!beyond) rows = [...rows, card];
    }
    return { ...group, rows: rows.slice(0, show), count: count - left + come.length };
  });
}
