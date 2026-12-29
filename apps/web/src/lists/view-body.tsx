import {
  applyListState,
  cardSetup,
  copy,
  type EntityRecord,
  type EntitySlug,
  type EntityType,
  groupHidesColumn,
  type ListState,
  resolveListState,
  shownCardFields,
  visibleFields,
} from "@nextrole/shared";
import { EyeOffIcon } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { settledQuery } from "../api/query-client";
import { DataTable, type TableGroup } from "../components/DataTable";
import { EmptyState } from "../components/EmptyState";
import { entityLooks } from "../entities/look";
import { recordPath } from "../entities/paths";
import { useToday } from "../hooks/use-today";
import { useListDefinitionOf } from "../option-lists/api";
import { useOptionColors } from "../option-lists/colors";
import { boardColumns } from "./board-columns";
import { EntityCalendar } from "./EntityCalendar";
import { EntityKanban } from "./EntityKanban";
import { entityColumns, rowDays, tableGroups } from "./entity-columns";
import { ListEmpty } from "./ListEmpty";
import type { ListData } from "./use-list-data";
import type { CardMoves } from "./use-card-moves";

const rowId = (record: EntityRecord) => record.id;

const nothing = () => {};

export function hidingOf(state: ListState | null) {
  const searched = !!state && state.search.trim() !== "";
  const filtered = !!state && state.filters.length > 0;
  return searched && filtered ? "both" : filtered ? "filters" : searched ? "search" : null;
}

export function useListResult(data: ListData | undefined, records: readonly EntityRecord[] | undefined, state: ListState | null, today: string) {
  const result = useMemo(() => (data && records && state ? applyListState(records, state, data.fields, data.context, today) : undefined), [data, records, state, today]);
  const colorOf = useOptionColors();
  const groups = useMemo(() => result && tableGroups(result.groups, colorOf), [result, colorOf]);
  return { result, groups };
}

export function useBoard(builtIn: EntityType, data: ListData | undefined, groups: readonly TableGroup<EntityRecord>[] | undefined, state: ListState | null, kanban: boolean, today: string) {
  const definitionOf = useListDefinitionOf();
  const field = kanban && state ? data?.fields.find((one) => one.key === state.group) : undefined;
  const board = useMemo(
    () => (groups && data && field && state ? boardColumns(groups, { type: data.type, field, state, context: data.context, today }) : undefined),
    [groups, data, field, state, today],
  );
  const list = field?.field?.kind === "singleOption" ? field.field.list : undefined;
  const definition = useMemo(() => (list ? definitionOf(list) : undefined), [list, definitionOf]);
  const title = definition ? definition.title : field?.label;
  const cardAge = entityLooks[builtIn.slug as EntitySlug]?.cardAge;
  const cards = useMemo(() => (data && field ? cardSetup(data.type, data.fields, field.key, cardAge) : undefined), [data, field, cardAge]);
  const cardKeys = cards && state ? shownCardFields(state.cardFields, cards).join("\n") : "";
  const shownCards = useMemo(() => (cardKeys ? cardKeys.split("\n") : []), [cardKeys]);
  const display = useMemo(
    () => (board && cards && title !== undefined ? { title, columns: board.columns, order: board.order, hidden: board.hidden, picked: board.picked, cards } : undefined),
    [board, cards, title],
  );
  return { field, board, definition, title, cards, shownCards, display };
}

export function AllHidden({ title, onShowAll }: { title: string; onShowAll: () => void }) {
  return (
    <EmptyState icon={EyeOffIcon} title={copy.lists.board.allHidden(title)} description={copy.lists.board.allHiddenBody}>
      <Button variant="outline" onClick={onShowAll}>
        {copy.lists.board.showAll}
      </Button>
    </EmptyState>
  );
}

interface BesideViewProps {
  type: EntityType;
  data: ListData;
  records: readonly EntityRecord[];
  saved: ListState;
  name: (record: EntityRecord) => string;
  move: CardMoves["move"];
  lead: ((record: EntityRecord) => ReactNode) | undefined;
  done: ((record: EntityRecord) => boolean) | undefined;
}

export function BesideView({ type, data, records, saved, name, move, lead, done }: BesideViewProps) {
  const today = useToday();
  const state = useMemo(() => resolveListState(saved, data.fields, data.context, today), [saved, data, today]);
  const kanban = state.viewType === "kanban";
  const calendar = state.viewType === "calendar";
  const { result, groups } = useListResult(data, records, state, today);
  const board = useBoard(type, data, groups, state, kanban, today);
  const shownKeys = visibleFields(state.columns, data.fields)
    .map((field) => field.key)
    .join("\n");
  const columns = useMemo(() => entityColumns(data.type, data.fields, shownKeys.split("\n"), today), [data, shownKeys, today]);
  const days = useMemo(() => rowDays(data.fields, [state.sort.field, state.group], data.context, today), [data, state, today]);
  const rowLink = (record: EntityRecord) => recordPath(type, record.id);
  const errorTitle = copy.common.loadError(type.labels.title.many);
  const empty = <ListEmpty type={type} hiding={hidingOf(state)} onClear={nothing} />;
  if (calendar) {
    const field = data.fields.find((one) => one.key === state.calendarField);
    return (
      <EntityCalendar
        type={data.type}
        field={field}
        mode={state.calendarMode}
        onModeChange={nothing}
        records={result?.records}
        query={settledQuery(result?.records ?? [])}
        name={name}
        move={move}
        errorTitle={errorTitle}
        empty={empty}
        preview
      />
    );
  }
  if (kanban)
    return (
      <EntityKanban
        type={data.type}
        field={board.field}
        context={data.context}
        columns={settledQuery(board.board?.columns ?? [])}
        rowLink={rowLink}
        name={name}
        move={move}
        errorTitle={errorTitle}
        empty={empty}
        allHidden={<AllHidden title={board.title ?? ""} onShowAll={nothing} />}
        cards={board.shownCards}
        own={board.cards?.own ?? []}
        lead={lead}
        done={done}
        list={board.definition}
        onToggleHidden={nothing}
      />
    );
  return (
    <DataTable
      groups={settledQuery(groups ?? [])}
      columns={columns}
      rowId={rowId}
      rowLink={rowLink}
      errorTitle={errorTitle}
      sort={state.sort}
      groupedBy={groupHidesColumn(data.fields, state.group)}
      days={days}
      empty={empty}
      lead={lead}
      done={done}
    />
  );
}
