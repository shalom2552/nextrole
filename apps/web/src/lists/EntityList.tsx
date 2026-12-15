import {
  applyListState,
  cardSetup,
  copy,
  doneOf,
  groupHidesColumn,
  shownCardFields,
  visibleFields,
  recordIdentity,
  type EntityRecord,
  type EntitySlug,
  type EntityType,
  type ListContext,
  type ListField,
  isArchived,
} from "@nextrole/shared";
import { EyeOffIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { loadFailure } from "../api/query-client";
import { DataTable } from "../components/DataTable";
import { EmptyState } from "../components/EmptyState";
import { ListEmpty } from "./ListEmpty";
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
import { usePickedRecords, useRowSelection } from "./bulk/row-selection";
import { ListToolbar } from "./ListToolbar";
import { useListData } from "./use-list-data";
import { useListState, useListUrl } from "./use-list-state";
import { useViews } from "./use-views";
import { useViewTabs } from "./ViewTabs";
import { boardColumns, showAllColumns, toggleHidden } from "./board-columns";
import { AddOptionDialog } from "../option-lists/AddOptionDialog";
import { editListAction } from "../option-lists/edit-list-action";
import { EntityKanban } from "./EntityKanban";
import { useCardMoves } from "./use-card-moves";
import { AddedRows, useKeptPlaces } from "./kept-places";
import { entityColumns, optionSourceOf, rowDays, tableGroups } from "./entity-columns";

const noFields: readonly ListField[] = [];

const noKeys: readonly string[] = [];

const noContext: ListContext = { options: () => [], linked: () => [] };

const rowId = (record: EntityRecord) => record.id;

export function EntityList({ type: builtIn, viewKey, rowLead, addRow }: { type: EntityType; viewKey?: string; rowLead?: ((record: EntityRecord) => ReactNode) | undefined; addRow?: ReactNode }) {
  const savedViews = useSavedViews(builtIn);
  const url = useListUrl(builtIn, savedViews.data, viewKey);
  const { data: loaded, ...query } = useListData(builtIn, url.read.live.showArchived);
  const identify = useRecordIdentity();
  const list = useListState(url, loaded, savedViews, identify);
  const data = list.data;
  const views = useViews(builtIn, savedViews, list);
  const searchBox = useRef<HTMLTextAreaElement>(null);
  const { state, change } = list;
  const waiting = list.viewQuery.data === undefined && !list.viewQuery.error && !list.viewQuery.failureReason;
  const deferredState = useDeferredValue(waiting ? null : state);
  const kanban = (deferredState ?? state).viewType === "kanban";
  useRefetchWhenDue(data?.records, query.refetch);
  const moves = useCardMoves(builtIn, data?.records);
  const records = moves.records;
  const today = useToday();
  const result = useMemo(() => (data && records && deferredState ? applyListState(records, deferredState, data.fields, data.context, today) : undefined), [data, records, deferredState, today]);
  const archivedShown = useMemo(() => result?.records.filter(isArchived).length ?? 0, [result]);
  const colorOf = useOptionColors();
  const groups = useMemo(() => result && tableGroups(result.groups, colorOf), [result, colorOf]);
  const kept = useKeptPlaces(groups, rowId, `${list.current ?? ""}\n${JSON.stringify(deferredState)}`);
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
    () => (kept.groups && data && boardField && deferredState ? boardColumns(kept.groups, { type: data.type, field: boardField, state: deferredState, context: data.context, today }) : undefined),
    [kept.groups, data, boardField, deferredState, today],
  );
  const { type, fields: columnFields } = data ?? (waiting ? {} : (query.shape ?? {}));
  const shownKeys = columnFields
    ? visibleFields(state.columns, columnFields)
        .map((field) => field.key)
        .join("\n")
    : "";
  const columns = useMemo(() => (type && columnFields ? entityColumns(type, columnFields, shownKeys.split("\n"), today) : []), [type, columnFields, shownKeys, today]);
  const labels = builtIn.labels;
  const boardList = boardField?.field?.kind === "singleOption" ? boardField.field.list : undefined;
  const boardDefinition = useMemo(() => (boardList ? definitionOf(boardList) : undefined), [boardList, definitionOf]);
  const boardTitle = boardDefinition ? boardDefinition.title : boardField?.label;
  const pageField = list.fixed && kanban ? (fields ?? query.shape?.fields)?.find((field) => field.key === state.group)?.field : undefined;
  const pageList = pageField?.kind === "singleOption" ? pageField.list : undefined;
  const pageDefinition = useMemo(() => (pageList ? definitionOf(pageList) : undefined), [pageList, definitionOf]);
  const [addingOption, setAddingOption] = useState(false);
  const [addedColumn, setAddedColumn] = useState<string | null>(null);
  const pageMenu = useMemo(
    () => (pageDefinition ? [{ label: copy.optionLists.options.addLabel(pageDefinition.labels), icon: PlusIcon, afterClose: () => setAddingOption(true) }, editListAction(pageDefinition)] : undefined),
    [pageDefinition],
  );
  useEffect(() => {
    if (!addedColumn || !board) return;
    const column = board.columns.find((one) => one.key === addedColumn);
    if (!column) return;
    setAddedColumn(null);
    if (column.hidden) return;
    const button = document.querySelector<HTMLElement>(`[data-slot=kanban] [data-column-menu="${CSS.escape(addedColumn)}"]`);
    button?.closest("[data-slot=kanban-column]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [addedColumn, board]);
  const cardAge = entityLooks[builtIn.slug as EntitySlug]?.cardAge;
  const cards = useMemo(() => (data && boardField ? cardSetup(data.type, data.fields, boardField.key, cardAge) : undefined), [data, boardField, cardAge]);
  const cardKeys = cards && deferredState ? shownCardFields(deferredState.cardFields, cards).join("\n") : "";
  const shownCards = useMemo(() => (cardKeys ? cardKeys.split("\n") : []), [cardKeys]);
  const boardDisplay = useMemo(
    () => (board && cards && boardTitle !== undefined ? { title: boardTitle, columns: board.columns, order: board.order, hidden: board.hidden, picked: board.picked, cards } : undefined),
    [board, cards, boardTitle],
  );
  const groupsQuery = { ...query, data: waiting ? undefined : kept.groups };
  const columnsQuery = { ...query, data: waiting ? undefined : board?.columns };
  const viewTabs = useViewTabs(views, searchBox, loadFailure(kanban ? columnsQuery : groupsQuery) !== null);
  const rowLink = useCallback((record: EntityRecord) => recordPath(builtIn, record.id), [builtIn]);
  const doneRule = builtIn.done;
  const done = useMemo(() => doneOf(doneRule), [doneRule]);
  const phone = useBelow("md");
  const shown = useMemo(() => kept.groups && [...new Set(kept.groups.flatMap((group) => group.rows.map(rowId)))], [kept.groups]);
  const name = useMemo(() => (record: EntityRecord) => (type ? (identify ? identify(type, record).oneLine : recordIdentity(type, record).title) : ""), [type, identify]);
  const selection = useRowSelection(waiting ? undefined : shown, `${list.current ?? ""}|${state.viewType}`, name);
  const picked = usePickedRecords(data?.records, selection.ids);
  const shownCount = shown?.length ?? 0;
  const actions = useMemo(() => (type ? bulkActionsOf(type) : []), [type]);
  const selectable = actions.length > 0 ? selection : undefined;
  const bar = useMemo(() => data && <BulkBar type={data.type} records={picked} total={shownCount} selection={selection} actions={actions} />, [data, picked, shownCount, selection, actions]);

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
  const hiding = searched && filtered ? "both" : filtered ? "filters" : searched ? "search" : null;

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
      archived={archivedShown}
      searching={list}
      create={result?.total === 0 && !hiding ? undefined : { label: newLabel(builtIn), to: newPath(builtIn) }}
      onSelect={selectable?.touch ? selectable.start : undefined}
    />
  );
  const empty = <ListEmpty type={builtIn} hiding={hiding} onClear={clearFilters} />;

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
            context={data?.context}
            columns={columnsQuery}
            rowLink={rowLink}
            name={name}
            move={moves.move}
            errorTitle={errorTitle}
            empty={empty}
            allHidden={allHidden}
            cards={shownCards}
            own={cards?.own ?? noKeys}
            lead={rowLead}
            done={done}
            list={boardDefinition}
            onToggleHidden={toggleColumn}
          />
        ) : (
          <DataTable
            selection={selectable}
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
            lead={rowLead}
            done={done}
            addRow={addRow && <AddedRows onAdded={kept.onAdded}>{addRow}</AddedRows>}
          />
        )}
      </div>
      {pageDefinition && <AddOptionDialog definition={pageDefinition} open={addingOption} onClose={() => setAddingOption(false)} onAdded={(option) => setAddedColumn(option.id)} />}
    </OptionSources>
  );
}
