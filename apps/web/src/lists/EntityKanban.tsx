import {
  copy,
  type EntityRecord,
  type EntitySlug,
  entityTitle,
  isRequiredField,
  type ListContext,
  type ListField,
  type ListState,
  matchesFilter,
  type ResolvedEntityType,
} from "@nextrole/shared";
import { type ReactNode, useCallback, useMemo } from "react";
import type { LoadingQuery } from "../api/query-client";
import type { TableGroup } from "../components/DataTable";
import { Kanban, type KanbanColumn } from "../components/Kanban";
import { listedFields } from "../entities/fields/list-parts";
import { entityLooks } from "../entities/look";
import { newLabel, newPath } from "../entities/paths";
import type { CardMoves } from "./use-card-moves";

export interface EntityKanbanProps {
  type: ResolvedEntityType | undefined;
  fields: readonly ListField[] | undefined;
  context: ListContext | undefined;
  state: ListState | null;
  groups: LoadingQuery<readonly TableGroup<EntityRecord>[]>;
  rowLink: (record: EntityRecord) => string;
  name: (record: EntityRecord) => string;
  move: CardMoves["move"];
  errorTitle: string;
  empty?: ReactNode;
  toolbar: ReactNode;
}

const rowId = (record: EntityRecord) => record.id;

function cardLines(type: ResolvedEntityType, group: string | null) {
  const keys = new Set([type.subtitleField ?? type.recordPage.facts[0], ...type.recordPage.facts]);
  keys.delete(group ?? undefined);
  keys.delete(type.titleField);
  return listedFields([...keys].flatMap((key) => type.fields.find((field) => field.key === key) ?? []));
}

function admitting(field: ListField, state: ListState, context: ListContext) {
  const filters = state.filters.filter((filter) => filter.field === field.key);
  const dropValue = field.grouping?.dropValue;
  if (filters.length === 0 || !dropValue) return () => true;
  return (key: string | null) => {
    const probe: EntityRecord = { id: "", createdAt: "", updatedAt: "", values: { [field.key]: dropValue(key) } };
    const value = field.filterValue(probe, context);
    return filters.every((filter) => matchesFilter(filter, value));
  };
}

export function EntityKanban({ type, fields, context, state, groups, rowLink, name, move, errorTitle, empty, toolbar }: EntityKanbanProps) {
  const group = state?.group ?? null;
  const field = fields?.find((candidate) => candidate.key === group);
  const required = !!type && !!field?.field && isRequiredField(type, field.field);

  const columns = useMemo(() => {
    if (!groups.data || !type || !field || !state || !context) return undefined;
    const admits = admitting(field, state, context);
    const dropValue = field.grouping?.dropValue;
    return groups.data.flatMap(({ label, ...column }): KanbanColumn<EntityRecord>[] => {
      const none = column.key === null;
      if ((none && required && column.rows.length === 0) || !admits(column.key)) return [];
      const name = label ?? "";
      const droppable = !(none && required);
      const value = dropValue?.(column.key) ?? null;
      const add = droppable && dropValue && {
        label: copy.lists.kanban.newIn(type.labels, name),
        tooltip: newLabel(type),
        to: newPath(type),
        search: value === null ? {} : { [field.key]: value },
      };
      return [{ ...column, label: name, droppable, ...(add && { add }) }];
    });
  }, [groups.data, type, field, state, context, required]);

  const lines = useMemo(() => (type ? cardLines(type, group) : []), [type, group]);
  const none = type && entityLooks[type.slug as EntitySlug]?.noValue;
  const card = useCallback(
    (record: EntityRecord) => (
      <>
        <div className="truncate text-row-title">{type && entityTitle(type, record)}</div>
        {lines.map(({ field: line, list: { Cell } }) => (
          <div key={line.key} data-none={none?.[line.key]} className="min-h-lh truncate text-caption text-muted-foreground">
            <Cell field={line} value={record.values[line.key]} plain related={record.related} />
          </div>
        ))}
      </>
    ),
    [type, lines, none],
  );

  const dropValue = field?.grouping?.dropValue;
  const onMove = useCallback(
    (record: EntityRecord, to: string | null) => {
      if (field && dropValue) move(record, field.key, dropValue(to), name(record));
    },
    [field, dropValue, move, name],
  );

  return (
    <Kanban
      columns={{ ...groups, data: columns }}
      rowId={rowId}
      rowLink={rowLink}
      rowName={name}
      card={card}
      onMove={onMove}
      errorTitle={errorTitle}
      empty={empty}
      toolbar={toolbar}
    />
  );
}
