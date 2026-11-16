import { applyListState, type EntityRecord, type EntityType, entityTitle, type ListContext, type ListField, type ResolvedEntityType } from "@jobtracker/shared";
import { Link } from "@tanstack/react-router";
import { PlusIcon, SearchXIcon } from "lucide-react";
import { useCallback, useDeferredValue, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { type DataTableColumn, DataTable, type TableGroup } from "../components/DataTable";
import { EmptyState } from "../components/EmptyState";
import { listedFields } from "../entities/fields/list-parts";
import { useBelow } from "../hooks/use-below";
import { newLabel, newPath, recordPath } from "../entities/paths";
import { useOptionColors } from "../option-lists/colors";
import { ListToolbar } from "./ListToolbar";
import { useListData } from "./use-list-data";
import { useListState } from "./use-list-state";

function entityColumns(type: ResolvedEntityType, fields: readonly ListField[]): DataTableColumn<EntityRecord>[] {
  const listed = listedFields(type.fields.filter((field) => !field.custom || field.custom.showInTable));
  const isTitle = ({ field }: (typeof listed)[number]) => field.key === type.titleField;
  const sortable = new Set(fields.filter((field) => field.sortKey !== null).map((field) => field.key));
  return [...listed.filter(isTitle), ...listed.filter((column) => !isTitle(column))].map(({ field, list: { Cell, minWidth } }) => ({
    id: field.key,
    header: field.label,
    minWidth,
    primary: field.key === type.titleField,
    fact: type.recordPage.facts.includes(field.key),
    sortable: sortable.has(field.key),
    cell: (record, plain) =>
      field.key === type.titleField ? entityTitle(type, record.values) : <Cell field={field} value={record.values[field.key]} plain={plain} related={record.related} />,
  }));
}

const noFields: readonly ListField[] = [];

const noContext: ListContext = { options: () => [] };

const rowId = (record: EntityRecord) => record.id;

export function EntityList({ type: builtIn }: { type: EntityType }) {
  const query = useListData(builtIn);
  const data = query.data;
  const { state, change } = useListState(builtIn, data);
  // Typing stays quick on a long list: the box and the URL follow each key, the rows a beat behind.
  const deferredState = useDeferredValue(state);
  const result = useMemo(() => data && applyListState(data.records, deferredState, data.fields, data.context), [data, deferredState]);
  const colorOf = useOptionColors();
  const groups = useMemo(
    () => result?.groups.map(({ color, ...group }): TableGroup<EntityRecord> => ({ ...group, color: color && colorOf(color.list, color.color) })),
    [result, colorOf],
  );
  const type = data?.type;
  const fields = data?.fields;
  const columns = useMemo(() => (type && fields ? entityColumns(type, fields) : []), [type, fields]);
  const labels = builtIn.labels;
  const plural = labels.plural.toLowerCase();
  // A new rowLink rebuilds the table's cells, which remounts them; their option list reads then refetch and render the
  // list again, in a loop.
  const rowLink = useCallback((record: EntityRecord) => recordPath(builtIn, record.id), [builtIn]);
  const phone = useBelow("md");
  const searchBox = useRef<HTMLTextAreaElement>(null);

  function sortBy(column: string) {
    change(({ sort: { field, direction } }) => ({ sort: { field: column, direction: field === column && direction === "asc" ? "desc" : "asc" } }));
  }

  // The button goes with the empty state, so focus would fall to the page. On a phone it falls there all the same: the
  // search box would raise the keyboard, which only a tap on it may do.
  function clearFilters() {
    change({ search: "", filters: [] });
    if (!phone) searchBox.current?.focus();
  }

  const searched = deferredState.search.trim() !== "";
  const filtered = deferredState.filters.length > 0;
  // The sentence and the button name what hides the rows, and the button clears just that.
  const hiding = searched && filtered ? "search and filters" : filtered ? "filters" : "search";

  return (
    <DataTable
      groups={{ ...query, data: groups }}
      columns={columns}
      rowId={rowId}
      rowLink={rowLink}
      errorTitle={`Couldn't load ${plural}`}
      sort={state.sort}
      onSort={sortBy}
      toolbar={
        <ListToolbar
          fields={fields ?? noFields}
          state={state}
          onChange={change}
          context={data?.context ?? noContext}
          matched={result?.records.length}
          labels={labels}
          loading={!data}
          searchRef={searchBox}
        />
      }
      empty={
        result && result.total > 0 ? (
          <EmptyState icon={SearchXIcon} title="No matches" description={`No ${plural} match the ${hiding}.`}>
            <Button size="sm" variant="outline" onClick={clearFilters}>
              {`Clear ${hiding}`}
            </Button>
          </EmptyState>
        ) : (
          <EmptyState icon={PlusIcon} title={`No ${plural} yet`} description={`${labels.plural} you add show up here.`}>
            <Button size="sm" asChild>
              <Link to={newPath(builtIn)}>
                <PlusIcon />
                {newLabel(builtIn)}
              </Link>
            </Button>
          </EmptyState>
        )
      }
    />
  );
}
