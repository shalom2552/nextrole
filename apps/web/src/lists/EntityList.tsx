import {
  applyListState,
  cardSetup,
  copy,
  groupHidesColumn,
  shownCardFields,
  visibleFields,
  recordIdentity,
  type EntityRecord,
  type EntitySlug,
  type EntityType,
  type ListContext,
  type ListField,
  localDay,
  type OptionListRef,
  type ResolvedEntityType,
} from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { EyeOffIcon, PlusIcon, SearchXIcon } from "lucide-react";
import { useCallback, useDeferredValue, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { type DataTableColumn, DataTable, type RowDay, type TableGroup } from "../components/DataTable";
import { EmptyState } from "../components/EmptyState";
import { type OptionSource, OptionSources } from "../entities/fields/cells";
import { formatShortDay } from "../entities/fields/day";
import { blankWhenEmpty, listedFields } from "../entities/fields/list-parts";
import { entityLooks } from "../entities/look";
import { leftOffCards } from "../fixed-lists/marks";
import { useBelow } from "../hooks/use-below";
import { useToday } from "../hooks/use-today";
import { newLabel, newPath, recordPath } from "../entities/paths";
import { useRecordIdentity } from "../entities/use-record-identity";
import { useRefetchWhenDue } from "../entities/use-refetch-when-due";
import { useListDefinitionOf } from "../option-lists/api";
import { useOptionColors } from "../option-lists/colors";
import { useSavedViews } from "../views/api";
import { BulkBar } from "./bulk/BulkBar";
import { bulkActionsOf } from "./bulk/registry";
import { useSelection } from "./bulk/use-selection";
import { ListToolbar } from "./ListToolbar";
import { useListData } from "./use-list-data";
import { useListState } from "./use-list-state";
import { useViews } from "./use-views";
import { useViewTabs } from "./ViewTabs";
import { boardColumns, showAllColumns, toggleHidden } from "./board-columns";
import { editListAction } from "../option-lists/edit-list-action";
import { EntityKanban } from "./EntityKanban";
import { useCardMoves } from "./use-card-moves";

const titleMinWidth = 200;

function entityColumns(type: ResolvedEntityType, fields: readonly ListField[], shown: readonly string[], today: string): DataTableColumn<EntityRecord>[] {
  const listed = listedFields(shown.flatMap((key) => type.fields.find((field) => field.key === key) ?? []));
  const sortable = new Set(fields.filter((field) => field.sortKey !== null).map((field) => field.key));
  const look = entityLooks[type.slug as EntitySlug];
  const facts: readonly string[] = look?.stackedFacts ?? type.recordPage.facts;
  return listed.map(({ field, list: { Cell, minWidth } }) => ({
    id: field.key,
    header: field.label,
    minWidth: Math.max(look?.columnWidths?.[field.key] ?? minWidth, field.key === type.titleField ? titleMinWidth : 0),
    primary: field.key === type.titleField,
    fact: facts.includes(field.key),
    sortable: sortable.has(field.key),
    none: blankWhenEmpty(field) ? "" : look?.noValue?.[field.key],
    cell: (record, plain) =>
      field.key === type.titleField ? (
        recordIdentity(type, record).title
      ) : plain && leftOffCards(field, record.values[field.key]) ? null : (
        <Cell field={field} value={record.values[field.key]} plain={plain} related={record.related} values={record.values} today={today} />
      ),
  }));
}

function rowDays(fields: readonly ListField[], keys: readonly (string | null | undefined)[], context: ListContext, today: string): readonly RowDay<EntityRecord>[] {
  return [...new Set(keys)].flatMap((key) => {
    const field = fields.find((one) => one.key === key && one.filter === "date");
    if (!field) return [];
    return {
      id: field.key,
      label: field.label,
      text: (record: EntityRecord) => {
        const day = localDay(field.filterValue(record, context));
        return day && formatShortDay(day, today);
      },
    };
  });
}

const noFields: readonly ListField[] = [];

const noKeys: readonly string[] = [];

const noContext: ListContext = { options: () => [], linked: () => [] };

const rowId = (record: EntityRecord) => record.id;

export function EntityList({ type: builtIn, viewKey }: { type: EntityType; viewKey?: string }) {
  const query = useListData(builtIn);
  const data = query.data;
  const savedViews = useSavedViews(builtIn);
  const list = useListState(builtIn, data, savedViews, { viewKey });
  const views = useViews(builtIn, savedViews, list);
  const searchBox = useRef<HTMLTextAreaElement>(null);
  const viewTabs = useViewTabs(views, searchBox);
  const { state, change } = list;
  const kanban = state.viewType === "kanban";
  const waiting = list.viewQuery.data === undefined && !list.viewQuery.error;
  const deferredState = useDeferredValue(waiting ? null : state);
  useRefetchWhenDue(data?.records, query.refetch);
  const moves = useCardMoves(builtIn, data?.records);
  const records = moves.records;
  const today = useToday();
  const result = useMemo(
    () => (data && records && deferredState ? applyListState(records, deferredState, data.fields, data.context, today) : undefined),
    [data, records, deferredState, today],
  );
  const colorOf = useOptionColors();
  const groups = useMemo(
    () => result?.groups.map(({ color, ...group }): TableGroup<EntityRecord> => ({ ...group, color: color && colorOf(color.list, color.color) })),
    [result, colorOf],
  );
  const definitionOf = useListDefinitionOf();
  const listContext = data?.context;
  const listOptions = listContext?.options;
  const optionSource = useMemo(
    () =>
      listOptions &&
      ((list: OptionListRef): OptionSource => ({
        definition: definitionOf(list),
        options: { data: listOptions(list), error: null, isFetching: false },
        hexOf: (color) => colorOf(list, color),
      })),
    [listOptions, definitionOf, colorOf],
  );
  const fields = data?.fields;
  const daySort = deferredState?.sort.field;
  const dayGroup = deferredState?.group;
  const days = useMemo(() => (fields && listContext ? rowDays(fields, [daySort, dayGroup], listContext, today) : undefined), [fields, listContext, daySort, dayGroup, today]);
  const hiddenColumn = useMemo(() => groupHidesColumn(fields ?? noFields, state.group), [fields, state.group]);
  const boardField = kanban && deferredState ? fields?.find((field) => field.key === deferredState.group) : undefined;
  const board = useMemo(
    () =>
      groups && data && boardField && deferredState ? boardColumns(groups, { type: data.type, field: boardField, state: deferredState, context: data.context, today }) : undefined,
    [groups, data, boardField, deferredState, today],
  );
  const { type, fields: columnFields } = data ?? (waiting ? {} : (query.shape ?? {}));
  const shownKeys = columnFields ? visibleFields(state.columns, columnFields).map((field) => field.key).join("\n") : "";
  const columns = useMemo(
    () => (type && columnFields ? entityColumns(type, columnFields, shownKeys.split("\n"), today) : []),
    [type, columnFields, shownKeys, today],
  );
  const labels = builtIn.labels;
  const boardList = boardField?.field?.kind === "singleOption" ? boardField.field.list : undefined;
  const boardDefinition = useMemo(() => (boardList ? definitionOf(boardList) : undefined), [boardList, definitionOf]);
  const boardTitle = boardDefinition ? boardDefinition.title : boardField?.label;
  const pageField = list.fixed && kanban ? (fields ?? query.shape?.fields)?.find((field) => field.key === state.group)?.field : undefined;
  const pageList = pageField?.kind === "singleOption" ? pageField.list : undefined;
  const pageMenu = useMemo(() => (pageList ? [editListAction(definitionOf(pageList))] : undefined), [pageList, definitionOf]);
  const cardAge = entityLooks[builtIn.slug as EntitySlug]?.cardAge;
  const cards = useMemo(() => (data && boardField ? cardSetup(data.type, data.fields, boardField.key, cardAge) : undefined), [data, boardField, cardAge]);
  const cardKeys = cards && deferredState ? shownCardFields(deferredState.cardFields, cards).join("\n") : "";
  const shownCards = useMemo(() => (cardKeys ? cardKeys.split("\n") : []), [cardKeys]);
  const boardDisplay = useMemo(
    () => (board && cards && boardTitle !== undefined ? { title: boardTitle, columns: board.columns, order: board.order, hidden: board.hidden, picked: board.picked, cards } : undefined),
    [board, cards, boardTitle],
  );
  const rowLink = useCallback((record: EntityRecord) => recordPath(builtIn, record.id), [builtIn]);
  const phone = useBelow("md");
  const shown = useMemo(() => groups && [...new Set(groups.flatMap((group) => group.rows.map(rowId)))], [groups]);
  const selection = useSelection(waiting ? undefined : shown, `${list.current ?? ""}|${state.viewType}`);
  const identify = useRecordIdentity();
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on what `identify` reads, not on it.
  const name = useMemo(
    () => (record: EntityRecord) => (type ? (identify ? identify(type, record).oneLine : recordIdentity(type, record).title) : ""),
    [type, identify === undefined, listOptions],
  );
  const picked = useMemo(() => {
    const byId = new Map(data?.records.map((record) => [record.id, record]));
    return selection.ids.flatMap((id) => byId.get(id) ?? []);
  }, [data, selection.ids]);

  function sortBy(column: string) {
    change(({ sort: { field, direction } }) => ({ sort: { field: column, direction: field === column && direction === "asc" ? "desc" : "asc" } }));
  }

  function clearFilters() {
    change({ search: "", filters: [] });
    if (!phone) searchBox.current?.focus();
  }

  const toggleColumn = useCallback(
    (key: string) => {
      if (boardDisplay) change((current) => ({ hiddenColumns: toggleHidden(current.hiddenColumns, boardDisplay, key) }));
    },
    [boardDisplay, change],
  );

  function showAll() {
    change(showAllColumns);
    if (!phone) searchBox.current?.focus();
  }

  const searched = !!deferredState && deferredState.search.trim() !== "";
  const filtered = !!deferredState && deferredState.filters.length > 0;
  const hiding = searched && filtered ? "both" : filtered ? "filters" : "search";

  const errorTitle = copy.common.loadError(labels.title.many);
  const groupsQuery = { ...query, data: waiting ? undefined : groups };
  const toolbar = (
    <ListToolbar
      fields={fields ?? noFields}
      state={state}
      onChange={change}
      context={data?.context ?? noContext}
      matched={waiting ? undefined : result?.records.length}
      labels={labels}
      loading={!data || waiting}
      searchRef={searchBox}
      views={viewTabs}
      fixed={list.fixed}
      hidden={waiting ? 0 : (board?.hidden ?? 0)}
      board={boardDisplay}
      menu={pageMenu}
      create={result?.total === 0 ? undefined : { label: newLabel(builtIn), to: newPath(builtIn) }}
    />
  );
  const empty =
    result && result.total > 0 ? (
      <EmptyState icon={SearchXIcon} title={copy.lists.empty.noMatches} description={copy.lists.empty.noMatchesBody(labels, hiding)}>
        <Button variant="outline" onClick={clearFilters}>
          {copy.lists.empty.clear(hiding)}
        </Button>
      </EmptyState>
    ) : (
      <EmptyState icon={PlusIcon} title={copy.lists.empty.none(labels.title.many)} description={copy.lists.empty.noneBody(labels.title.many)}>
        <Button asChild>
          <Link to={newPath(builtIn)}>
            <PlusIcon />
            {newLabel(builtIn)}
          </Link>
        </Button>
      </EmptyState>
    );

  const allHidden = (
    <EmptyState icon={EyeOffIcon} title={copy.lists.board.allHidden(boardTitle ?? "")} description={copy.lists.board.allHiddenBody}>
      <Button variant="outline" onClick={showAll}>
        {copy.lists.board.showAll}
      </Button>
    </EmptyState>
  );

  return (
    <OptionSources value={optionSource ?? null}>
      <div className="flex flex-col md:min-h-0 md:flex-1">
        <div className="border-b px-edge">{toolbar}</div>
        {kanban ? (
          <EntityKanban
            type={data?.type}
            field={boardField}
            columns={{ ...query, data: waiting ? undefined : board?.columns }}
            rowLink={rowLink}
            name={name}
            move={moves.move}
            errorTitle={errorTitle}
            empty={empty}
            allHidden={allHidden}
            cards={shownCards}
            own={cards?.own ?? noKeys}
            list={boardDefinition}
            onToggleHidden={toggleColumn}
          />
        ) : (
          <DataTable
            selection={type && { ...selection, name }}
            groups={groupsQuery}
            columns={columns}
            rowId={rowId}
            rowLink={rowLink}
            errorTitle={errorTitle}
            sort={state.sort}
            onSort={sortBy}
            groupedBy={hiddenColumn}
            days={days}
            empty={empty}
            bar={data && <BulkBar type={data.type} records={picked} total={shown?.length ?? 0} selection={selection} actions={bulkActionsOf(data.type)} />}
          />
        )}
      </div>
    </OptionSources>
  );
}
