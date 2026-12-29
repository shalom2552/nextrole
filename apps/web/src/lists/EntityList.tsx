import {
  copy,
  groupHidesColumn,
  isArchived,
  isEmptyValue,
  listFieldsOf,
  resolveEntityType,
  visibleFields,
  recordIdentity,
  type EntityRecord,
  type EntityType,
  type ListContext,
  type ListField,
} from "@nextrole/shared";
import { PlusIcon } from "lucide-react";
import { type ReactNode, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useDoneRule } from "../api/pending-ticks";
import { loadFailure } from "../api/query-client";
import { DataTable } from "../components/DataTable";
import { placeBeside, SlidePanel } from "../components/TabPages";
import { useSlides } from "../components/tab-slide";
import { ListEmpty } from "./ListEmpty";
import { OptionSources } from "../entities/fields/cells";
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
import { useBulkWriting, usePickedRecords, useRowSelection } from "./bulk/row-selection";
import { ListToolbar } from "./ListToolbar";
import { useListData } from "./use-list-data";
import { savedStateOf, useListState, useListUrl } from "./use-list-state";
import { useViews } from "./use-views";
import { availableViewTypes } from "./ViewTypeSwitch";
import { tabsOf, useViewTabs } from "./ViewTabs";
import { scrollColumnIntoView } from "./BoardColumnMenu";
import { showAllColumns, toggleHidden } from "./board-columns";
import { AddOptionDialog } from "../option-lists/AddOptionDialog";
import { editListAction } from "../option-lists/edit-list-action";
import { EntityCalendar } from "./EntityCalendar";
import { EntityKanban } from "./EntityKanban";
import { useCardMoves } from "./use-card-moves";
import { AddedRows, useKeptPlaces } from "./kept-places";
import { entityColumns, optionSourceOf, rowDays } from "./entity-columns";
import { useTableCellEdit } from "./table-cell-edit";
import { AllHidden, BesideView, hidingOf, useBoard, useListResult } from "./view-body";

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
  const shownView = useMemo(() => (waiting ? null : { view: list.current, state }), [waiting, list.current, state]);
  const deferredView = useDeferredValue(shownView);
  const deferredState = (deferredView && shownView && deferredView.view === shownView.view ? deferredView : shownView)?.state ?? null;
  const activeView = (deferredState ?? state).viewType;
  const kanban = activeView === "kanban";
  const calendar = activeView === "calendar";
  useRefetchWhenDue(data?.records, query.refetch);
  const moves = useCardMoves(builtIn, data?.records);
  const today = useToday();
  const phone = useBelow("md");
  const { type, fields: columnFields } = data ?? (waiting ? {} : (query.shape ?? {}));
  const definitionOf = useListDefinitionOf();
  const name = useMemo(() => (record: EntityRecord) => (type ? (identify ? identify(type, record).oneLine : recordIdentity(type, record).title) : ""), [type, identify]);
  const tableEdit = useTableCellEdit({
    type: data?.type,
    builtIn,
    fields: data?.fields,
    state: deferredState ?? state,
    context: data?.context,
    today,
    name,
    definitionOf,
    records: moves.records,
    enabled: !phone && !kanban && !calendar,
  });
  const records = tableEdit.records;
  const { result, groups } = useListResult(data, records, deferredState, today);
  const archivedShown = useMemo(() => result?.records.filter(isArchived).length ?? 0, [result]);
  const colorOf = useOptionColors();
  const kept = useKeptPlaces(groups, rowId, `${list.current ?? ""}\n${JSON.stringify(deferredState)}`, tableEdit.editingRow);
  const listContext = data?.context;
  const listOptions = listContext?.options;
  const optionSource = useMemo(() => listOptions && optionSourceOf(listOptions, definitionOf, colorOf), [listOptions, definitionOf, colorOf]);
  const fields = data?.fields;
  const activeCalendarField = useMemo(
    () => (calendar && deferredState?.calendarField ? fields?.find((field) => field.key === deferredState.calendarField) : undefined),
    [calendar, deferredState?.calendarField, fields],
  );
  const undated = useMemo(
    () => (calendar && activeCalendarField && result ? result.records.filter((record) => isEmptyValue(record.values[activeCalendarField.key])).length : 0),
    [calendar, activeCalendarField, result],
  );
  const daySort = deferredState?.sort.field;
  const dayGroup = deferredState?.group;
  const days = useMemo(() => (fields && listContext ? rowDays(fields, [daySort, dayGroup], listContext, today) : undefined), [fields, listContext, daySort, dayGroup, today]);
  const hiddenColumn = useMemo(() => groupHidesColumn(fields ?? noFields, state.group), [fields, state.group]);
  const { field: boardField, board, definition: boardDefinition, title: boardTitle, cards, shownCards, display: boardDisplay } = useBoard(builtIn, data, kept.groups, deferredState, kanban, today);
  const shownKeys = columnFields
    ? visibleFields(state.columns, columnFields)
        .map((field) => field.key)
        .join("\n")
    : "";
  const columns = useMemo(() => (type && columnFields ? entityColumns(type, columnFields, shownKeys.split("\n"), today) : []), [type, columnFields, shownKeys, today]);
  const labels = builtIn.labels;
  const viewTypes = useMemo(() => availableViewTypes(columnFields ?? listFieldsOf(resolveEntityType(builtIn, []))), [columnFields, builtIn]);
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
    if (!addedColumn) return;
    setAddedColumn(null);
    if (board?.columns.some((column) => column.key === addedColumn && !column.hidden)) scrollColumnIntoView(addedColumn);
  }, [addedColumn, board]);
  const groupsQuery = { ...query, data: waiting ? undefined : kept.groups };
  const columnsQuery = { ...query, data: waiting ? undefined : board?.columns };
  const rowLink = useCallback((record: EntityRecord) => recordPath(builtIn, record.id), [builtIn]);
  const done = useDoneRule(builtIn);
  const shown = useMemo(() => kept.groups && [...new Set(kept.groups.flatMap((group) => group.rows.map(rowId)))], [kept.groups]);
  const panel = useRef<HTMLDivElement>(null);
  const swipes = phone && !list.fixed && !kanban && !calendar;
  const tabIds = useMemo(() => tabsOf(savedViews.data).map((tab) => tab.id), [savedViews.data]);
  const slideItems = tabIds.map((id) => ({
    content:
      data && records
        ? () => <BesideView type={builtIn} data={data} records={records} saved={savedStateOf(url, savedViews.data, id)} name={name} move={moves.move} lead={rowLead} done={done} />
        : undefined,
  }));
  const slides = useSlides(panel, tabIds.indexOf(views.current), slideItems, (index) => views.switchTo(tabIds[index] ?? null), swipes, !waiting && result !== undefined);
  const slide = swipes
    ? {
        shown: tabIds[slides.shown] ?? views.current,
        pick: (id: string | null) => {
          placeBeside(panel.current);
          slides.pick(tabIds.indexOf(id));
        },
      }
    : undefined;
  const viewTabs = useViewTabs(views, searchBox, loadFailure(kanban ? columnsQuery : groupsQuery) !== null, slide);
  const selection = useRowSelection(waiting ? undefined : shown, `${list.current ?? ""}|${state.viewType}`, name, useBulkWriting(builtIn));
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

  const hiding = hidingOf(deferredState);

  const errorTitle = copy.common.loadError(labels.title.many);
  const toolbar = (
    <ListToolbar
      fields={fields ?? noFields}
      state={state}
      onChange={change}
      context={data?.context ?? noContext}
      matched={waiting ? undefined : result?.records.length}
      labels={labels}
      viewTypes={viewTypes}
      loading={!data || waiting}
      searchRef={searchBox}
      views={viewTabs}
      fixed={list.fixed}
      hidden={waiting ? 0 : (board?.hidden ?? 0)}
      undated={waiting ? 0 : undated}
      board={boardDisplay}
      menu={pageMenu}
      archived={archivedShown}
      searching={list}
      create={result?.total === 0 && !hiding ? undefined : { label: newLabel(builtIn), to: newPath(builtIn) }}
      onSelect={selectable?.touch ? selectable.start : undefined}
    />
  );
  const empty = <ListEmpty type={builtIn} hiding={hiding} onClear={clearFilters} />;

  const allHidden = <AllHidden title={boardTitle ?? ""} onShowAll={showAll} />;

  return (
    <OptionSources value={optionSource ?? null}>
      <div className="flex flex-1 flex-col md:min-h-0">
        <div className="border-b px-edge">{toolbar}</div>
        {phone && !kanban && !calendar && bar}
        <SlidePanel panel={panel} phone={swipes} slides={slides} items={slideItems} beside="bottom-0 flex flex-col" bounded className="flex flex-1 flex-col md:min-h-0">
          {calendar ? (
            <EntityCalendar
              type={data?.type}
              field={activeCalendarField}
              mode={state.calendarMode}
              onModeChange={(calendarMode) => change({ calendarMode })}
              records={waiting ? undefined : result?.records}
              query={groupsQuery}
              name={name}
              move={moves.move}
              errorTitle={errorTitle}
              empty={empty}
            />
          ) : kanban ? (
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
              bar={phone ? undefined : bar}
              lead={rowLead}
              done={done}
              addRow={addRow && <AddedRows onAdded={kept.onAdded}>{addRow}</AddedRows>}
              cellEdit={tableEdit.cellEdit}
            />
          )}
        </SlidePanel>
      </div>
      {tableEdit.dialog}
      {pageDefinition && <AddOptionDialog definition={pageDefinition} open={addingOption} onClose={() => setAddingOption(false)} onAdded={(option) => setAddedColumn(option.id)} />}
    </OptionSources>
  );
}
