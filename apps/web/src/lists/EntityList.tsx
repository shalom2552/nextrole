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
} from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { EyeOffIcon, PlusIcon, SearchXIcon } from "lucide-react";
import { useCallback, useDeferredValue, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { loadFailure } from "../api/query-client";
import { DataTable } from "../components/DataTable";
import { EmptyState } from "../components/EmptyState";
import { OptionSources } from "../entities/fields/cells";
import { entityLooks } from "../entities/look";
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
import { entityColumns, optionSourceOf, rowDays, tableGroups } from "./entity-columns";

const noFields: readonly ListField[] = [];

const noKeys: readonly string[] = [];

const noContext: ListContext = { options: () => [], linked: () => [] };

const rowId = (record: EntityRecord) => record.id;

export function EntityList({ type: builtIn, viewKey }: { type: EntityType; viewKey?: string }) {
  const { data: loaded, ...query } = useListData(builtIn);
  const savedViews = useSavedViews(builtIn);
  const identify = useRecordIdentity();
  const list = useListState(builtIn, loaded, savedViews, { viewKey, identify });
  const data = list.data;
  const views = useViews(builtIn, savedViews, list);
  const searchBox = useRef<HTMLTextAreaElement>(null);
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
  const groups = useMemo(() => result && tableGroups(result.groups, colorOf), [result, colorOf]);
  const definitionOf = useListDefinitionOf();
  const listContext = data?.context;
  const listOptions = listContext?.options;
  const optionSource = useMemo(() => listOptions && optionSourceOf(listOptions, definitionOf, colorOf), [listOptions, definitionOf, colorOf]);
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
  const groupsQuery = { ...query, data: waiting ? undefined : groups };
  const columnsQuery = { ...query, data: waiting ? undefined : board?.columns };
  const viewTabs = useViewTabs(views, searchBox, loadFailure(kanban ? columnsQuery : groupsQuery) !== null);
  const rowLink = useCallback((record: EntityRecord) => recordPath(builtIn, record.id), [builtIn]);
  const phone = useBelow("md");
  const shown = useMemo(() => groups && [...new Set(groups.flatMap((group) => group.rows.map(rowId)))], [groups]);
  const selection = useSelection(waiting ? undefined : shown, `${list.current ?? ""}|${state.viewType}`);
  const name = useMemo(
    () => (record: EntityRecord) => (type ? (identify ? identify(type, record).oneLine : recordIdentity(type, record).title) : ""),
    [type, identify],
  );
  const picked = useMemo(() => {
    const byId = new Map(data?.records.map((record) => [record.id, record]));
    return selection.ids.flatMap((id) => byId.get(id) ?? []);
  }, [data, selection.ids]);
  const tableSelection = useMemo(() => type && { ...selection, name }, [type, selection, name]);
  const shownCount = shown?.length ?? 0;
  const bar = useMemo(
    () => data && <BulkBar type={data.type} records={picked} total={shownCount} selection={selection} actions={bulkActionsOf(data.type)} />,
    [data, picked, shownCount, selection],
  );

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
      searching={list}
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
            columns={columnsQuery}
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
            selection={tableSelection}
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
            bar={bar}
          />
        )}
      </div>
    </OptionSources>
  );
}
