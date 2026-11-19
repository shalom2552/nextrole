import {
  applyListState,
  visibleFields,
  recordIdentity,
  type EntityRecord,
  type EntitySlug,
  type EntityType,
  type ListContext,
  type ListField,
  type OptionListRef,
  type ResolvedEntityType,
} from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { PlusIcon, SearchXIcon } from "lucide-react";
import { useCallback, useDeferredValue, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { type DataTableColumn, DataTable, type TableGroup } from "../components/DataTable";
import { EmptyState } from "../components/EmptyState";
import { type OptionSource, OptionSources } from "../entities/fields/cells";
import { listedFields } from "../entities/fields/list-parts";
import { entityLooks } from "../entities/look";
import { useBelow } from "../hooks/use-below";
import { newLabel, newPath, recordPath } from "../entities/paths";
import { useRecordIdentity } from "../entities/use-record-identity";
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

const titleMinWidth = 200;

function entityColumns(type: ResolvedEntityType, fields: readonly ListField[], shown: readonly string[]): DataTableColumn<EntityRecord>[] {
  const listed = listedFields(shown.flatMap((key) => type.fields.find((field) => field.key === key) ?? []));
  const sortable = new Set(fields.filter((field) => field.sortKey !== null).map((field) => field.key));
  const look = entityLooks[type.slug as EntitySlug];
  const facts: readonly string[] = look?.stackedFacts ?? type.recordPage.facts;
  return listed.map(({ field, list: { Cell, minWidth } }) => ({
    id: field.key,
    header: field.label,
    // The name is what a row is read by, so it takes more of the width than any other text column.
    minWidth: Math.max(look?.columnWidths?.[field.key] ?? minWidth, field.key === type.titleField ? titleMinWidth : 0),
    primary: field.key === type.titleField,
    fact: facts.includes(field.key),
    sortable: sortable.has(field.key),
    none: look?.noValue?.[field.key],
    cell: (record, plain) =>
      field.key === type.titleField ? recordIdentity(type, record).title : <Cell field={field} value={record.values[field.key]} plain={plain} related={record.related} />,
  }));
}

const noFields: readonly ListField[] = [];

const noContext: ListContext = { options: () => [] };

const rowId = (record: EntityRecord) => record.id;

export function EntityList({ type: builtIn }: { type: EntityType }) {
  const query = useListData(builtIn);
  const data = query.data;
  const savedViews = useSavedViews(builtIn);
  const list = useListState(builtIn, data, savedViews);
  const views = useViews(builtIn, savedViews, list);
  const viewTabs = useViewTabs(views);
  const { state, change } = list;
  // The list waits for the view the URL names, so it never shows All and then jumps to the view. A failed load of the
  // views leaves it usable: the tabs show the failure, and the list the URL's settings.
  const waiting = list.viewQuery.data === undefined && !list.viewQuery.error;
  // Typing stays quick on a long list: the box and the URL follow each key, the rows a beat behind. While waiting there
  // is no state to show, so as the view comes in the rows stay loading until its state lands, never All's for a beat.
  const deferredState = useDeferredValue(waiting ? null : state);
  const result = useMemo(
    () => (data && deferredState ? applyListState(data.records, deferredState, data.fields, data.context) : undefined),
    [data, deferredState],
  );
  const colorOf = useOptionColors();
  const groups = useMemo(
    () => result?.groups.map(({ color, ...group }): TableGroup<EntityRecord> => ({ ...group, color: color && colorOf(color.list, color.color) })),
    [result, colorOf],
  );
  const definitionOf = useListDefinitionOf();
  const listContext = data?.context;
  // The rows show only once every option list is in, so a cell's options are never loading or failed.
  const optionSource = useMemo(
    () =>
      listContext &&
      ((list: OptionListRef): OptionSource => ({
        definition: definitionOf(list),
        options: { data: listContext.options(list), error: null, isFetching: false },
        hexOf: (color) => colorOf(list, color),
      })),
    [listContext, definitionOf, colorOf],
  );
  const fields = data?.fields;
  // The columns show while the records load, so the table's header is in place before its rows; not while the view
  // the URL names loads, whose columns may differ.
  const { type, fields: columnFields } = data ?? (waiting ? {} : (query.shape ?? {}));
  // A new columns array rebuilds every cell, so it is keyed on the shown keys as text.
  const shownKeys = columnFields ? visibleFields(state.columns, columnFields).map((field) => field.key).join("\n") : "";
  const columns = useMemo(
    () => (type && columnFields ? entityColumns(type, columnFields, shownKeys.split("\n")) : []),
    [type, columnFields, shownKeys],
  );
  const labels = builtIn.labels;
  const plural = labels.plural.toLowerCase();
  // A new rowLink rebuilds the table's cells, which remounts them; their option list reads then refetch and render the
  // list again, in a loop.
  const rowLink = useCallback((record: EntityRecord) => recordPath(builtIn, record.id), [builtIn]);
  const phone = useBelow("md");
  const searchBox = useRef<HTMLTextAreaElement>(null);
  // In the order drawn, for a Shift+click range; a record in two groups counts at its first.
  const shown = useMemo(() => groups && [...new Set(groups.flatMap((group) => group.rows.map(rowId)))], [groups]);
  const selection = useSelection(waiting ? undefined : shown, list.current);
  const identify = useRecordIdentity();
  // `identify` is new each render and rows are memoized on `name`, so `name` follows what `identify` reads instead: the
  // subtitle's option list, one of the list's own, which come and change with `listContext`.
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on what `identify` reads, not on it.
  const name = useMemo(
    () => (record: EntityRecord) => (type ? (identify ? identify(type, record).oneLine : recordIdentity(type, record).title) : ""),
    [type, identify === undefined, listContext],
  );
  const picked = useMemo(() => {
    const byId = new Map(data?.records.map((record) => [record.id, record]));
    return selection.ids.flatMap((id) => byId.get(id) ?? []);
  }, [data, selection.ids]);

  function sortBy(column: string) {
    change(({ sort: { field, direction } }) => ({ sort: { field: column, direction: field === column && direction === "asc" ? "desc" : "asc" } }));
  }

  // The button goes with the empty state, so focus would fall to the page. On a phone it falls there all the same: the
  // search box would raise the keyboard, which only a tap on it may do.
  function clearFilters() {
    change({ search: "", filters: [] });
    if (!phone) searchBox.current?.focus();
  }

  const searched = !!deferredState && deferredState.search.trim() !== "";
  const filtered = !!deferredState && deferredState.filters.length > 0;
  // The sentence and the button name what hides the rows, and the button clears just that.
  const hiding = searched && filtered ? "search and filters" : filtered ? "filters" : "search";

  return (
    <OptionSources value={optionSource ?? null}>
      <DataTable
        selection={type && { ...selection, name }}
        groups={{ ...query, data: waiting ? undefined : groups }}
        columns={columns}
        rowId={rowId}
        rowLink={rowLink}
        errorTitle={`Couldn't load ${plural}`}
        sort={state.sort}
        onSort={sortBy}
        groupedBy={state.group}
        toolbar={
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
            create={result?.total === 0 ? undefined : { label: newLabel(builtIn), to: newPath(builtIn) }}
          />
        }
        empty={
          result && result.total > 0 ? (
            <EmptyState icon={SearchXIcon} title="No matches" description={`No ${plural} match the ${hiding}.`}>
              <Button variant="outline" onClick={clearFilters}>
                {`Clear ${hiding}`}
              </Button>
            </EmptyState>
          ) : (
            <EmptyState icon={PlusIcon} title={`No ${plural} yet`} description={`${labels.plural} you add show up here.`}>
              <Button asChild>
                <Link to={newPath(builtIn)}>
                  <PlusIcon />
                  {newLabel(builtIn)}
                </Link>
              </Button>
            </EmptyState>
          )
        }
        bar={data && <BulkBar type={data.type} records={picked} selection={selection} actions={bulkActionsOf(data.type)} />}
      />
    </OptionSources>
  );
}
