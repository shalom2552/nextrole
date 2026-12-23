import {
  copy,
  formatDays,
  daysSince,
  type EntityRecord,
  type EntitySlug,
  entityTitle,
  type FieldDefinition,
  isEmptyValue,
  type ListContext,
  type ListField,
  type OptionListDefinition,
  type ResolvedEntityType,
  isArchived,
} from "@nextrole/shared";
import { type ReactNode, useCallback, useMemo } from "react";
import { cn } from "@/lib/utils";
import type { LoadingQuery } from "../api/query-client";
import { ArchivedMark } from "../components/ArchivedMark";
import { doneTitle } from "../components/DataTable";
import { Kanban, type KanbanColumn, type KanbanCut } from "../components/Kanban";
import { dateText, numberText } from "../entities/fields/cells";
import { listedFields } from "../entities/fields/list-parts";
import { useToday } from "../hooks/use-today";
import { entityLooks } from "../entities/look";
import { MenuKanban } from "./BoardColumnMenu";
import type { CardMoves } from "./use-card-moves";

interface BoardMenu {
  list: OptionListDefinition | undefined;
  onToggleHidden: (key: string) => void;
}

type EntityKanbanProps = {
  type: ResolvedEntityType | undefined;
  field: ListField | undefined;
  context: ListContext | undefined;
  columns: LoadingQuery<readonly KanbanColumn<EntityRecord>[]>;
  rowLink: (record: EntityRecord) => string;
  name: (record: EntityRecord) => string;
  move: CardMoves["move"];
  errorTitle: string;
  empty?: ReactNode;
  allHidden: ReactNode;
  cards: readonly string[];
  own: readonly string[];
  lead?: ((record: EntityRecord) => ReactNode) | undefined;
  done?: ((record: EntityRecord) => boolean) | undefined;
} & ({ cut: KanbanCut } | (BoardMenu & { cut?: undefined }));

const rowId = (record: EntityRecord) => record.id;

const labeledText: Partial<Record<FieldDefinition["kind"], (field: FieldDefinition, value: unknown, today: string) => string | null>> = {
  date: (field, value, today) => (field.kind === "date" ? dateText(field, value, today) : null),
  number: (_field, value) => numberText(value),
};

const fieldsOf = (type: ResolvedEntityType, keys: readonly string[]) => listedFields(keys.flatMap((key) => type.fields.find((field) => field.key === key) ?? []));

type Listed = ReturnType<typeof fieldsOf>[number];

const hasCardValue = (value: unknown) => !isEmptyValue(value) && value !== false;

function LabeledValue({ field, record, today }: { field: Listed; record: EntityRecord; today: string }) {
  const {
    field: one,
    list: { Cell },
  } = field;
  if (one.kind === "checkbox") return one.label;
  const text = labeledText[one.kind];
  if (text) return copy.lists.board.cardLabeled(one.label, text(one, record.values[one.key], today) ?? "");
  return <Cell field={one} value={record.values[one.key]} plain colorless related={record.related} values={record.values} today={today} />;
}

function OwnValue({ field, record, today }: { field: Listed; record: EntityRecord; today: string }) {
  const {
    field: one,
    list: { Cell },
  } = field;
  return <Cell field={one} value={record.values[one.key]} plain colorless related={record.related} values={record.values} today={today} />;
}

export function EntityKanban({ type, field, context, columns, rowLink, name, move, errorTitle, empty, allHidden, cards, own, lead, done, ...menu }: EntityKanbanProps) {
  const ownKeys = own.filter((key) => cards.includes(key)).join("\n");
  const extraKeys = cards.filter((key) => !own.includes(key)).join("\n");
  const cardKeys = cards.join("\n");
  const lines = useMemo(() => (type && ownKeys ? fieldsOf(type, ownKeys.split("\n")) : []), [type, ownKeys]);
  const extra = useMemo(() => (type && extraKeys ? fieldsOf(type, extraKeys.split("\n")) : []), [type, extraKeys]);
  const every = useMemo(() => (type && cardKeys ? fieldsOf(type, cardKeys.split("\n")) : []), [type, cardKeys]);
  const compact = menu.cut !== undefined;
  const look = type && entityLooks[type.slug as EntitySlug];
  const emptyText = look?.noValue;
  const ageKey = look?.cardAge;
  const today = useToday();
  const card = useCallback(
    (record: EntityRecord) => {
      const first = compact ? every.find(({ field: one }) => hasCardValue(record.values[one.key])) : undefined;
      const filled = extra.filter(({ field: one }) => !isEmptyValue(record.values[one.key]) && record.values[one.key] !== false);
      return (
        <>
          <div className="flex min-w-0 items-baseline gap-chips">
            <div className={cn("min-w-0 flex-1 truncate text-row-title transition-colors", done?.(record) && doneTitle)}>{type && entityTitle(type, record)}</div>
            {isArchived(record) && <ArchivedMark compact />}
            {ageKey && <CardAge at={record.values[ageKey]} today={today} />}
          </div>
          {compact ? (
            first && (
              <div data-slot="card-fields" className="truncate text-caption text-muted-foreground">
                {own.includes(first.field.key) ? <OwnValue field={first} record={record} today={today} /> : <LabeledValue field={first} record={record} today={today} />}
              </div>
            )
          ) : (
            <>
              {lines
                .filter(({ field: one }) => emptyText?.[one.key] || hasCardValue(record.values[one.key]))
                .map((line) => (
                  <div key={line.field.key} data-none={emptyText?.[line.field.key]} className="truncate text-caption text-muted-foreground">
                    <OwnValue field={line} record={record} today={today} />
                  </div>
                ))}
              {filled.length > 0 && (
                <div className="overflow-hidden text-caption text-muted-foreground">
                  <div data-slot="card-fields" className="-ms-card-join flex flex-wrap">
                    {filled.map((one, index) => (
                      <span key={one.field.key} className="max-w-full truncate first:ps-card-join">
                        {index > 0 && <span className="inline-block w-card-join whitespace-pre text-center">{copy.lists.board.cardJoin}</span>}
                        <LabeledValue field={one} record={record} today={today} />
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      );
    },
    [type, lines, extra, every, compact, own, emptyText, ageKey, today, done],
  );

  const dropValue = field?.grouping?.dropValue;
  const onMove = useCallback(
    (record: EntityRecord, to: string | null) => {
      if (field && dropValue && context) move(record, field.key, dropValue(to, record.values[field.key], context), name(record));
    },
    [field, dropValue, context, move, name],
  );

  const board = { columns, rowId, rowLink, rowName: name, card, lead, onMove, errorTitle, empty, allHidden, cardShape: compact ? "compact" : `${ownKeys}|${extra.length > 0}` };
  return menu.cut ? <Kanban {...board} cut={menu.cut} /> : <MenuKanban list={menu.list} onToggleHidden={menu.onToggleHidden} {...board} />;
}

function CardAge({ at, today }: { at: unknown; today: string }) {
  if (typeof at !== "string") return null;
  const days = daysSince(at, today);
  return (
    <span className="shrink-0 text-caption text-muted-foreground">
      <span aria-hidden>{formatDays(days, "short")}</span>
      <span className="sr-only">{copy.records.interactions.sinceLastContact(formatDays(days))}</span>
    </span>
  );
}
