import { copy, type EntityRecord, type EntitySlug, entityTitle, type ListField, type ResolvedEntityType } from "@nextrole/shared";
import { type ReactNode, useCallback, useMemo } from "react";
import type { LoadingQuery } from "../api/query-client";
import { Kanban, type KanbanColumn } from "../components/Kanban";
import { calendarDaysSince, formatDays } from "../entities/fields/day";
import { listedFields } from "../entities/fields/list-parts";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { entityLooks } from "../entities/look";
import type { CardMoves } from "./use-card-moves";

export interface EntityKanbanProps {
  type: ResolvedEntityType | undefined;
  field: ListField | undefined;
  columns: LoadingQuery<readonly KanbanColumn<EntityRecord>[]>;
  rowLink: (record: EntityRecord) => string;
  name: (record: EntityRecord) => string;
  move: CardMoves["move"];
  errorTitle: string;
  empty: ReactNode;
  allHidden: ReactNode;
}

const rowId = (record: EntityRecord) => record.id;

function cardLines(type: ResolvedEntityType, group: string | null) {
  const keys = new Set([type.subtitleField ?? type.recordPage.facts[0], ...type.recordPage.facts]);
  keys.delete(group ?? undefined);
  keys.delete(type.titleField);
  return listedFields([...keys].flatMap((key) => type.fields.find((field) => field.key === key) ?? []));
}

export function EntityKanban({ type, field, columns, rowLink, name, move, errorTitle, empty, allHidden }: EntityKanbanProps) {
  const group = field?.key ?? null;
  const lines = useMemo(() => (type ? cardLines(type, group) : []), [type, group]);
  const look = type && entityLooks[type.slug as EntitySlug];
  const emptyText = look?.noValue;
  const ageKey = look?.cardAge;
  const today = useMinuteClock().toDateString();
  const card = useCallback(
    (record: EntityRecord) => (
      <>
        <div className="flex min-w-0 items-baseline gap-chips">
          <div className="min-w-0 flex-1 truncate text-row-title">{type && entityTitle(type, record)}</div>
          {ageKey && <CardAge at={record.values[ageKey]} today={today} />}
        </div>
        {lines.map(({ field: line, list: { Cell } }) => (
          <div key={line.key} data-none={emptyText?.[line.key]} className="min-h-lh truncate text-caption text-muted-foreground">
            <Cell field={line} value={record.values[line.key]} plain related={record.related} />
          </div>
        ))}
      </>
    ),
    [type, lines, emptyText, ageKey, today],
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
      columns={columns}
      rowId={rowId}
      rowLink={rowLink}
      rowName={name}
      card={card}
      onMove={onMove}
      errorTitle={errorTitle}
      empty={empty}
      allHidden={allHidden}
    />
  );
}

function CardAge({ at, today }: { at: unknown; today: string }) {
  if (typeof at !== "string") return null;
  const days = calendarDaysSince(at, new Date(today));
  return (
    <span className="shrink-0 text-caption text-muted-foreground">
      <span aria-hidden>{formatDays(days, "narrow")}</span>
      <span className="sr-only">{copy.records.interactions.sinceLastContact(formatDays(days, "long"))}</span>
    </span>
  );
}
