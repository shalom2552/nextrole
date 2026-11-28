import type { ListGroup, ListSort, SortDirection } from "@nextrole/shared";
import { copy } from "@nextrole/shared";
import { type ColumnDef, FlexRender, type Row as TableRowModel, type RowData, tableFeatures, useTable } from "@tanstack/react-table";
import { Link, useNavigate } from "@tanstack/react-router";
import { useVirtualizer, useWindowVirtualizer, type VirtualItem, type Virtualizer } from "@tanstack/react-virtual";
import { ArrowDownIcon, ArrowUpIcon, type LucideIcon } from "lucide-react";
import {
  Fragment,
  type HTMLAttributes,
  memo,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  type UIEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useBelow } from "../hooks/use-below";
import { ColorDot } from "../option-lists/OptionBadge";
import type { LoadingQuery } from "../api/query-client";
import { useReturnedFrom } from "./history-trail";
import { useFocusKeptWindow } from "./list-window";
import { Loaded } from "./LoadError";
import { scrollEdges } from "./scroll-edges";

export interface DataTableColumn<Row> {
  id: string;
  header: string;
  minWidth: number;
  primary?: boolean;
  fact?: boolean;
  sortable?: boolean;
  none?: string;
  cell: (row: Row, plain?: boolean) => ReactNode;
}

export const sortDirectionFaces: Record<SortDirection, { word: "ascending" | "descending"; label: string; icon: LucideIcon }> = {
  asc: { word: "ascending", label: copy.common.components.sortDirection.ascending, icon: ArrowUpIcon },
  desc: { word: "descending", label: copy.common.components.sortDirection.descending, icon: ArrowDownIcon },
};

export interface RowDay<Row> {
  id: string;
  label: string;
  text: (row: Row) => string | null;
}

export type TableGroup<Row> = Omit<ListGroup<Row>, "color"> & { color?: string | undefined; count?: number };

export function countOf<Row>(group: Pick<TableGroup<Row>, "rows" | "count">): number {
  return group.count ?? group.rows.length;
}

export interface TableSelection<Row> {
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  all: boolean | "some";
  setAll: (on: boolean) => void;
  name: (row: Row) => string;
}

export interface DataTableProps<Row> {
  groups: LoadingQuery<readonly TableGroup<Row>[]>;
  columns: readonly DataTableColumn<Row>[];
  rowId: (row: Row) => string;
  rowLink: (row: Row) => string;
  errorTitle: string;
  empty: ReactNode;
  sort?: ListSort;
  onSort?: (column: string) => void;
  groupedBy?: string | null;
  days?: readonly RowDay<Row>[] | undefined;
  selection?: TableSelection<Row> | undefined;
  bar?: ReactNode;
  stacked?: boolean;
  windowed?: boolean;
}

const oneLine = "h-line leading-(--spacing-line)";

const oneLineClipped = cn(oneLine, "truncate");

const shrinkBeforeScroll = 0.95;

function useFits(table: RefObject<HTMLTableElement | null>, widths: number) {
  const [fits, setFits] = useState(false);
  useLayoutEffect(() => {
    const box = table.current?.parentElement;
    if (!box) return;
    const update = () => setFits(box.clientWidth >= widths * shrinkBeforeScroll);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, [table, widths]);
  return fits;
}

const stackedSecondary = 3;

const stackedLine = "h-stacked-line truncate leading-(--spacing-stacked-line)";

const stackedValueLine = cn(stackedLine, "max-w-stacked-fact");
const stackedSecondLine = "h-stacked-line line-clamp-1 text-ellipsis leading-(--spacing-stacked-line) [overflow-wrap:anywhere]";

const features = tableFeatures({});

type ItemKind = "band" | "row";
type ListItem<Row> = { kind: "band"; group: number } | { kind: "row"; group: number; row: Row; position: number };

const learnedSizes = new Map<string, number>();
const firstGuess: Record<ItemKind, number> = { band: 34, row: 40 };

function useTableWindow<Row, Scroller extends Element | Window>(groups: readonly TableGroup<Row>[], rowId: (row: Row) => string, shape: string, windowed: boolean) {
  const { items, firsts, keys } = useMemo(() => {
    const items: ListItem<Row>[] = [];
    const firsts: number[] = [];
    groups.forEach((group, index) => {
      firsts.push(items.length);
      if (group.label !== null) items.push({ kind: "band", group: index });
      for (const [position, row] of group.rows.entries()) items.push({ kind: "row", group: index, row, position });
    });
    const keys = items.map((item) => {
      const group = groups[item.group]?.key ?? "";
      return item.kind === "band" ? `${group}\n` : `${group}\n${rowId(item.row)}`;
    });
    return { items, firsts, keys };
  }, [groups, rowId]);
  const kindAt = (index: number) => items[index]?.kind ?? "row";
  const { options, onFocus } = useFocusKeptWindow<Scroller>({
    keys,
    sizes: learnedSizes,
    sizeKey: (index) => `${shape}:${kindAt(index)}`,
    firstGuess: (index) => firstGuess[kindAt(index)],
    windowed,
  });
  return { items, firsts, options, onFocus };
}

type Gap = { gap: number; key: string };
interface GroupWindow {
  group: number;
  before: number;
  band: VirtualItem | undefined;
  bandGap: number;
  rows: (VirtualItem | Gap)[];
}

function windowOf<Row, Scroller extends Element | Window>(virtualizer: Virtualizer<Scroller, Element>, items: readonly ListItem<Row>[], firsts: readonly number[]) {
  const drawn = virtualizer.getVirtualItems();
  const at = virtualizer.measurementsCache;
  const start = (index: number) => at[index]?.start ?? 0;
  const end = (index: number) => at[index]?.end ?? 0;
  const groups: GroupWindow[] = [];
  let cursor = start(0);
  const close = (open: GroupWindow | undefined) => {
    if (!open) return;
    const groupEnd = end((firsts[open.group + 1] ?? items.length) - 1);
    if (groupEnd > cursor) open.rows.push({ gap: groupEnd - cursor, key: "end" });
    cursor = Math.max(cursor, groupEnd);
  };
  for (const item of drawn) {
    const entry = items[item.index];
    if (!entry) continue;
    let current = groups.at(-1);
    if (current?.group !== entry.group) {
      close(current);
      const first = firsts[entry.group] ?? 0;
      const banded = items[first]?.kind === "band";
      current = { group: entry.group, before: start(first) - cursor, band: undefined, bandGap: banded ? end(first) - start(first) : 0, rows: [] };
      groups.push(current);
      cursor = banded ? end(first) : start(first);
    }
    if (entry.kind === "band") {
      current.band = item;
      current.bandGap = 0;
      continue;
    }
    if (item.start > cursor) current.rows.push({ gap: item.start - cursor, key: `${item.key}\ngap` });
    current.rows.push(item);
    cursor = item.end;
  }
  close(groups.at(-1));
  return { groups, after: Math.max(0, end(items.length - 1) - cursor) };
}

const isGap = (part: VirtualItem | Gap): part is Gap => "gap" in part;

export function DataTable<Row extends RowData>({
  groups,
  columns,
  rowId,
  rowLink,
  errorTitle,
  empty,
  sort,
  onSort,
  groupedBy,
  days,
  selection,
  bar,
  stacked: narrow = false,
  windowed = true,
}: DataTableProps<Row>) {
  const stacked = useBelow("md") || narrow;
  const primary = columns.find((column) => column.primary) ?? columns[0];
  const [more, setMore] = useState("");
  const [barRoom, setBarRoom] = useState(false);
  if (selection && selection.all !== false && !barRoom) setBarRoom(true);
  const drawn = useMemo(() => groups.data?.filter((group) => group.rows.length > 0) ?? [], [groups.data]);
  const frame = useRef<HTMLDivElement>(null);
  const measure = useCallback(() => {
    const box = frame.current?.querySelector<HTMLElement>("[data-slot=table-container]");
    if (box) {
      frame.current?.style.setProperty("--table-gutter-x", `${box.offsetWidth - box.clientWidth}px`);
      frame.current?.style.setProperty("--table-gutter-y", `${box.offsetHeight - box.clientHeight}px`);
    }
    setMore(box ? scrollEdges(box) : "");
  }, []);
  useLayoutEffect(measure);
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);
  const scrolled = (event: UIEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).dataset.slot === "table-container") measure();
  };
  const root = useRef<HTMLDivElement>(null);
  useFocusOpenedRow(root);

  return (
    <div ref={root} className="flex flex-col md:min-h-0 md:flex-1">
      <div
        ref={frame}
        data-slot="table-frame"
        data-more={more || undefined}
        data-bar-room={barRoom || undefined}
        onScrollCapture={scrolled}
        className="relative md:flex md:min-h-0 md:flex-1 md:flex-col *:data-[slot=table-container]:scroll-pt-table-head"
      >
        <Loaded
          query={groups}
          title={errorTitle}
          loading={
            stacked || columns.length === 0 ? (
              <div role="status" aria-label={copy.common.loadingLabel} className="flex flex-col gap-rows px-edge py-rows">
                <Skeleton className="h-loading-row w-full" />
                <Skeleton className="h-loading-row w-full" />
                <Skeleton className="h-loading-row w-full" />
              </div>
            ) : (
              <TableRows groups={[]} primary={primary} columns={columns} rowId={rowId} rowLink={rowLink} groupedBy={null} sort={sort} onSort={onSort} selection={selection} loading />
            )
          }
        >
          {() => {
            const rowsProps = { groups: drawn, primary, columns, rowId, rowLink, groupedBy: drawn.some((group) => group.label !== null) ? groupedBy : null, selection, bar, windowed };
            const none = drawn.length === 0;
            if (stacked) return none ? empty : <StackedRows {...rowsProps} days={days} />;
            return (
              <>
                <TableRows {...rowsProps} sort={sort} onSort={onSort} />
                {none && empty}
              </>
            );
          }}
        </Loaded>
      </div>
    </div>
  );
}

const openedRowWait = 2000;

function useFocusOpenedRow(root: RefObject<HTMLElement | null>) {
  const from = useReturnedFrom();
  useEffect(() => {
    const box = root.current;
    if (!from || !box) return;
    const lost = () => document.activeElement === null || document.activeElement === document.body || document.activeElement === document.querySelector("main");
    const place = () => {
      if (!lost()) return true;
      const link = [...box.querySelectorAll<HTMLElement>("[data-kind=row] a[href]")].find((anchor) => anchor.getAttribute("href") === from);
      link?.focus({ preventScroll: true });
      return link !== undefined;
    };
    if (place()) return;
    const observer = new MutationObserver(() => {
      if (place()) stop();
    });
    const timer = setTimeout(() => stop(), openedRowWait);
    function stop() {
      observer.disconnect();
      clearTimeout(timer);
    }
    observer.observe(box, { childList: true, subtree: true });
    return stop;
  }, [from, root]);
}

function useOpenRow<Row>(rowLink: (row: Row) => string) {
  const navigate = useNavigate();
  return useCallback((row: Row): RowOpeners => {
    const opens = (event: MouseEvent<HTMLElement>) => {
      const own = (event.target as Element).closest("a, button, input, select, textarea, label, [role=button]");
      return !event.defaultPrevented && !(own && event.currentTarget.contains(own)) && !window.getSelection()?.toString();
    };
    return {
      onClick: (event: MouseEvent<HTMLElement>) => {
        if (!opens(event)) return;
        const to = rowLink(row);
        if (event.ctrlKey || event.metaKey || event.shiftKey) window.open(to, "_blank", "noopener");
        else void navigate({ to });
      },
      onAuxClick: (event: MouseEvent<HTMLElement>) => {
        if (event.button === 1 && opens(event)) window.open(rowLink(row), "_blank", "noopener");
      },
    };
  }, [navigate, rowLink]);
}

type RowOpeners = Pick<HTMLAttributes<HTMLElement>, "onClick" | "onAuxClick">;

interface RowPicking<Row> {
  toggle: (id: string) => void;
  name: (row: Row) => string;
  picking: () => boolean;
}

function useRowPicking<Row>(selection: TableSelection<Row> | undefined): RowPicking<Row> | undefined {
  const latest = useRef(selection);
  useLayoutEffect(() => {
    latest.current = selection;
  });
  const on = selection !== undefined;
  const name = selection?.name;
  return useMemo(
    () =>
      on && name
        ? {
            toggle: (id) => latest.current?.toggle(id),
            name,
            picking: () => latest.current !== undefined && latest.current.all !== false,
          }
        : undefined,
    [on, name],
  );
}

interface RowsProps<Row> {
  groups: readonly TableGroup<Row>[];
  primary: DataTableColumn<Row> | undefined;
  columns: readonly DataTableColumn<Row>[];
  rowId: (row: Row) => string;
  rowLink: (row: Row) => string;
  groupedBy: string | null | undefined;
  days?: readonly RowDay<Row>[] | undefined;
  selection: TableSelection<Row> | undefined;
  bar?: ReactNode;
  windowed?: boolean;
}

type SelectBoxKind = "all" | "row" | "bar";

export function focusSelectAll() {
  document.querySelector<HTMLElement>('[data-select="all"], [data-select="row"]')?.focus();
}

interface SelectBoxProps {
  kind: SelectBoxKind;
  label: string;
  checked: boolean | "some";
  onToggle: () => void;
  disabled?: boolean;
  className?: string;
}

export function SelectBox({ kind, label, checked, onToggle, disabled, className }: SelectBoxProps) {
  return (
    <Checkbox
      data-select={kind}
      aria-label={label}
      checked={checked === "some" ? "indeterminate" : checked}
      disabled={disabled}
      className={className}
      onClick={onToggle}
    />
  );
}

function SelectAllBox<Row>({ selection, disabled }: { selection: TableSelection<Row>; disabled: boolean }) {
  return <SelectBox kind="all" label={copy.common.components.selectAll} checked={selection.all} disabled={disabled} onToggle={() => selection.setAll(selection.all !== true)} />;
}

function RowBox<Row>({ picking, row, id, checked, className }: { picking: RowPicking<Row>; row: Row; id: string; checked: boolean; className?: string }) {
  return <SelectBox kind="row" label={copy.common.components.selectRow(picking.name(row))} checked={checked} className={className} onToggle={() => picking.toggle(id)} />;
}

const cellPadding = "px-cell-x first:pl-edge last:pr-edge";

const band = "h-table-head bg-panel-tint";

const pinned = "sticky left-0 z-1";

export function groupName(id: string) {
  return `${id}-label ${id}-count`;
}

export function GroupName({ id, label, count, color }: { id: string; label: string; count: number; color: string | undefined }) {
  return (
    <>
      {color !== undefined && <ColorDot hex={color} className="size-group-dot" />}
      <span id={`${id}-label`} className="truncate text-group">
        {label}
      </span>
      <span id={`${id}-count`} className="shrink-0 text-count text-faint">
        {count}
      </span>
    </>
  );
}

interface TableRowsProps<Row> extends RowsProps<Row> {
  sort: ListSort | undefined;
  onSort: ((column: string) => void) | undefined;
  loading?: boolean;
}

const loadingRows = ["first", "second", "third"];

const titleOf = (content: ReactNode) => (typeof content === "string" ? content : undefined);

const boxedCellPadding = "[&:has([role=checkbox])]:pr-cell-x [&:has([role=checkbox])]:last:pr-edge";

const boxedLine = "flex items-center gap-select-gap";

function BoxedLine({ box, children }: { box: ReactNode; children: ReactNode }) {
  if (!box) return children;
  return (
    <div className={boxedLine}>
      {box}
      {children}
    </div>
  );
}

function useBoxShare(table: RefObject<HTMLTableElement | null>, on: boolean) {
  const [share, setShare] = useState(0);
  useLayoutEffect(() => {
    const box = on ? table.current?.querySelector<HTMLElement>("thead [data-select]") : null;
    const line = box?.parentElement;
    setShare(box && line ? box.offsetWidth + Number.parseFloat(getComputedStyle(line).columnGap) || 0 : 0);
  }, [table, on]);
  return share;
}

function nameIfCut({ currentTarget: box }: PointerEvent<HTMLElement>) {
  const cut = [box, ...box.querySelectorAll<HTMLElement>("*")].some((part) => part.scrollWidth > part.clientWidth);
  if (cut && !box.querySelector("[title]")) box.title = box.textContent ?? "";
  else box.removeAttribute("title");
}

function TableRows<Row extends RowData>({ groups, primary, columns: all, rowId, rowLink, sort, onSort, groupedBy, selection, bar, windowed = true, loading = false }: TableRowsProps<Row>) {
  const columns = useMemo(() => all.filter((column) => column.id !== groupedBy || column === primary), [all, groupedBy, primary]);
  const definitions = useMemo<ColumnDef<typeof features, Row>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        header: column.header,
        cell: ({ row }) =>
          column === primary ? (
            <Link to={rowLink(row.original)} title={titleOf(column.cell(row.original))} className="block min-w-0 truncate text-row-title leading-(--spacing-line)">
              {column.cell(row.original)}
            </Link>
          ) : (
            column.cell(row.original)
          ),
      })),
    [columns, primary, rowLink],
  );
  const blank = useMemo(() => new Set(columns.filter((column) => column.none === "").map((column) => column.id)), [columns]);
  const data = useMemo(() => [...new Set(groups.flatMap((group) => group.rows))], [groups]);
  const table = useTable({ features, columns: definitions, data, getRowId: rowId });
  const rowModel = table.getRowModel();
  const tableRows = useMemo(() => new Map(rowModel.rows.map((row) => [row.id, row])), [rowModel]);
  const openRow = useOpenRow(rowLink);
  const picking = useRowPicking(selection);
  const tableRef = useRef<HTMLTableElement>(null);
  const boxShare = useBoxShare(tableRef, selection !== undefined);
  const widthOf = (column: DataTableColumn<Row>) => column.minWidth + (column === primary ? boxShare : 0);
  const widths = columns.reduce((sum, column) => sum + widthOf(column), 0);
  const fits = useFits(tableRef, widths);
  const id = useId();
  const isTitle = (columnId: string) => columnId === primary?.id;
  const boxed = (columnId: string) => selection !== undefined && isTitle(columnId);
  const { items, firsts, options, onFocus } = useTableWindow<Row, HTMLElement>(groups, rowId, "table", windowed);
  const head = useRef<HTMLTableSectionElement>(null);
  const [headHeight, setHeadHeight] = useState(0);
  useLayoutEffect(() => {
    const node = head.current;
    if (!node) return;
    const update = () => setHeadHeight(node.offsetHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node, { box: "border-box" });
    return () => observer.disconnect();
  }, []);
  const virtualizer = useVirtualizer({ ...options, getScrollElement: () => tableRef.current?.parentElement ?? null, scrollMargin: headHeight });
  const shown = windowOf(virtualizer, items, firsts);
  const spacer = (height: number, key: string) => (
    <tr key={key} aria-hidden style={{ height }}>
      <td colSpan={columns.length} className="p-0" />
    </tr>
  );

  return (
    <Table ref={tableRef} className="table-fixed [overflow-anchor:none]" style={{ minWidth: fits ? undefined : widths }} aria-rowcount={items.length + 1} onFocus={onFocus}>
      <colgroup>
        {columns.map((column) => (
          <col key={column.id} style={{ width: `${(widthOf(column) / widths) * 100}%` }} />
        ))}
      </colgroup>
      <TableHeader ref={head} className="sticky top-0 z-10 bg-background [&_tr]:border-b-0">
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} aria-rowindex={1} className="hover:bg-transparent has-aria-expanded:bg-transparent">
            {group.headers.map((header) => {
              const column = columns.find(({ id }) => id === header.column.id);
              const title = isTitle(header.column.id);
              const sortable = column?.sortable && onSort;
              const sorted = sortable && sort?.field === column.id ? sortDirectionFaces[sort.direction] : undefined;
              return (
                <TableHead
                  key={header.id}
                  aria-sort={sorted?.word}
                  aria-labelledby={boxed(header.column.id) ? `${id}-title` : undefined}
                  data-pinned={title || undefined}
                  className={cn("h-table-head text-field-label text-faint shadow-table-head", !sortable && "truncate", cellPadding, title && pinned, boxed(header.column.id) && boxedCellPadding)}
                >
                  <BoxedLine
                    box={
                      boxed(header.column.id) &&
                      selection && (
                        <>
                          <SelectAllBox selection={selection} disabled={loading || data.length === 0} />
                          {bar}
                        </>
                      )
                    }
                  >
                    {sortable ? (
                      <button
                        type="button"
                        id={boxed(header.column.id) ? `${id}-title` : undefined}
                        onClick={() => onSort(column.id)}
                        className={cn(
                          "-mx-choice-x flex min-w-0 cursor-pointer items-center gap-sort-gap rounded-item px-choice-x text-left transition-colors hover:text-foreground",
                          boxed(header.column.id) ? "flex-1" : "w-[calc(100%+2*var(--spacing-choice-x))]",
                        )}
                      >
                        <span className="truncate">
                          <table.FlexRender header={header} />
                        </span>
                        {sorted && <sorted.icon aria-hidden className="size-sort-arrow shrink-0" />}
                      </button>
                    ) : boxed(header.column.id) ? (
                      <span id={`${id}-title`} className="truncate">
                        <table.FlexRender header={header} />
                      </span>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </BoxedLine>
                </TableHead>
              );
            })}
          </TableRow>
        ))}
      </TableHeader>
      {loading && (
        <TableBody role="status" aria-label={copy.common.loadingLabel}>
          {loadingRows.map((row) => (
            <TableRow key={row} aria-hidden className="h-table-row hover:bg-transparent">
              {columns.map((column) => (
                <TableCell key={column.id} data-pinned={isTitle(column.id) || undefined} className={cn("py-0", cellPadding, isTitle(column.id) && pinned, boxed(column.id) && boxedCellPadding)}>
                  <div className={cn(oneLine, "flex items-center", boxed(column.id) && boxedLine)}>
                    {boxed(column.id) && <Checkbox disabled />}
                    <Skeleton className="h-loading-line w-loading-value max-w-full" />
                  </div>
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      )}
      {shown.groups.map(({ group: index, before, band: bandItem, bandGap, rows }) => {
        const group = groups[index];
        if (!group) return null;
        return (
          <Fragment key={group.key ?? ""}>
            {before > 0 && <tbody aria-hidden>{spacer(before, "before")}</tbody>}
            <TableBody>
              {bandItem && group.label !== null ? (
                <tr ref={virtualizer.measureElement} data-index={bandItem.index} data-kind="band" aria-rowindex={bandItem.index + 2} className={cn(index > 0 ? "border-y" : "border-b", band)}>
                  <th colSpan={columns.length} scope="rowgroup" aria-labelledby={groupName(`${id}${index}`)} className={cn("py-0 text-start", cellPadding)}>
                    <div className="sticky left-edge flex w-fit max-w-full min-w-0 items-center gap-group-gap">
                      <GroupName id={`${id}${index}`} label={group.label} count={countOf(group)} color={group.color} />
                    </div>
                  </th>
                </tr>
              ) : (
                bandGap > 0 && spacer(bandGap, "band")
              )}
              {rows.map((part) => {
                if (isGap(part)) return spacer(part.gap, part.key);
                const item = items[part.index];
                const row = item?.kind === "row" ? tableRows.get(rowId(item.row)) : undefined;
                return (
                  item?.kind === "row" &&
                  row && (
                    <BodyRow
                      key={row.id}
                      row={row}
                      index={part.index}
                      measure={virtualizer.measureElement}
                      columns={definitions}
                      original={item.row}
                      selected={selection?.has(row.id) ?? false}
                      titleId={primary?.id}
                      blank={blank}
                      picking={picking}
                      openRow={openRow}
                    />
                  )
                );
              })}
            </TableBody>
          </Fragment>
        );
      })}
      {shown.after > 0 && <tbody aria-hidden>{spacer(shown.after, "after")}</tbody>}
    </Table>
  );
}

interface BodyRowProps<Row extends RowData> {
  row: TableRowModel<typeof features, Row>;
  index: number;
  measure: (element: Element | null) => void;
  columns: readonly unknown[];
  original: Row;
  selected: boolean;
  titleId: string | undefined;
  blank: ReadonlySet<string>;
  picking: RowPicking<Row> | undefined;
  openRow: (row: Row) => RowOpeners;
}

function sameRow(before: BodyRowProps<RowData>, after: BodyRowProps<RowData>) {
  return (Object.keys(after) as (keyof BodyRowProps<RowData>)[]).every((key) => key === "row" || before[key] === after[key]);
}

const BodyRow = memo(function BodyRow<Row extends RowData>({ row, index, measure, original, selected, titleId, blank, picking, openRow }: BodyRowProps<Row>) {
  return (
    <TableRow
      ref={measure}
      data-index={index}
      data-kind="row"
      aria-rowindex={index + 2}
      data-row
      data-state={selected ? "selected" : undefined}
      className="h-table-row cursor-pointer"
      {...openRow(original)}
    >
      {row.getAllCells().map((cell) => {
        const title = cell.column.id === titleId;
        const box = title && picking && <RowBox picking={picking} row={original} id={row.id} checked={selected} />;
        return (
          <TableCell key={cell.id} data-pinned={title || undefined} className={cn("py-0 text-body", cellPadding, title && pinned, box && boxedCellPadding)}>
            <div
              data-blank={blank.has(cell.column.id) || undefined}
              className={cn(title ? oneLine : oneLineClipped, box && boxedLine)}
              onPointerEnter={title ? undefined : nameIfCut}
            >
              {box}
              <FlexRender cell={cell} />
            </div>
          </TableCell>
        );
      })}
    </TableRow>
  );
}, sameRow) as <Row extends RowData>(props: BodyRowProps<Row>) => ReactNode;

interface StackedRowProps<Row> {
  row: Row;
  id: string;
  index: number;
  position: number;
  of: number;
  measure: (element: Element | null) => void;
  selected: boolean;
  parts: {
    primary: DataTableColumn<Row> | undefined;
    subtitle: DataTableColumn<Row> | undefined;
    fact: DataTableColumn<Row> | undefined;
    fact2: DataTableColumn<Row> | undefined;
    day: RowDay<Row> | undefined;
  };
  rowLink: (row: Row) => string;
  openRow: (row: Row) => RowOpeners;
  picking: RowPicking<Row> | undefined;
}

const StackedRow = memo(function StackedRow<Row>({ row, id, index, position, of, measure, selected, parts: { primary, subtitle, fact, fact2, day }, rowLink, openRow, picking }: StackedRowProps<Row>) {
  const second = fact2?.cell(row, true);
  const dayText = day?.text(row) ?? null;
  const pickOnTap = (event: MouseEvent<HTMLElement>) => {
    if (!picking?.picking() || (event.target as Element).closest("[data-select]")) return;
    event.preventDefault();
    picking.toggle(id);
  };
  return (
    <li
      ref={measure}
      data-index={index}
      data-kind="row"
      aria-posinset={position}
      aria-setsize={of}
      data-slot="stacked-row"
      data-state={selected ? "selected" : undefined}
      className="flex cursor-pointer items-start gap-x-stacked-gap border-b px-edge py-stacked-y transition-colors hover:bg-row-hover active:bg-muted data-[state=selected]:bg-primary-tint"
      {...openRow(row)}
      onClickCapture={picking ? pickOnTap : undefined}
    >
      {picking && (
        <div className="flex h-stacked-line shrink-0 items-center">
          <RowBox picking={picking} row={row} id={id} checked={selected} />
        </div>
      )}
      <div data-slot="stacked-name" className="flex min-w-0 flex-auto flex-col">
        <Link to={rowLink(row)} className={cn("text-row-title", stackedLine)}>
          {primary?.cell(row)}
        </Link>
        {subtitle && (
          <div data-slot="stacked-subtitle" data-none={subtitle.none} className={cn("text-caption text-muted-foreground", stackedLine)}>
            {subtitle.cell(row, true)}
          </div>
        )}
      </div>
      {(fact || second || day) && (
        <div className="flex min-w-min flex-initial flex-col text-right">
          {(fact || day) && <div className={cn("ml-auto text-body", stackedValueLine)}>{fact?.cell(row, true)}</div>}
          {(second || day) && <div className={cn("text-caption text-muted-foreground", stackedSecondLine)}>{second}</div>}
          {day && (
            <div data-slot="stacked-day" className="flex h-stacked-line justify-end text-caption text-muted-foreground leading-(--spacing-stacked-line) [contain:inline-size]">
              {dayText && (
                <span className="flex min-w-0 max-w-stacked-fact shrink-0">
                  <span className="min-w-0 truncate">{day.label}</span>
                  <span className="shrink-0 whitespace-pre">
                    {" "}
                    {dayText}
                  </span>
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}) as <Row>(props: StackedRowProps<Row>) => ReactNode;

function StackedRows<Row extends RowData>({ groups, primary, columns, rowId, rowLink, groupedBy, days, selection, bar, windowed = true }: RowsProps<Row>) {
  const parts = useMemo(() => {
    const others = columns.filter((column) => column !== primary);
    const flagged = others.filter((column) => column.fact);
    const [subtitle, fact, fact2] = (flagged.length ? [others.find((column) => !column.fact), ...flagged] : others.slice(0, stackedSecondary)).map((column) =>
      column?.id === groupedBy ? undefined : column,
    );
    const shown = new Set([subtitle, fact, fact2].map((column) => column?.id));
    return { primary, subtitle, fact, fact2, day: days?.find((day) => !shown.has(day.id)) };
  }, [columns, primary, groupedBy, days]);
  const openRow = useOpenRow(rowLink);
  const picking = useRowPicking(selection);
  const id = useId();
  const { items, firsts, options, onFocus } = useTableWindow<Row, Window>(
    groups,
    rowId,
    [parts.subtitle, parts.fact, parts.fact2, parts.day].map((part) => (part ? 1 : 0)).join(""),
    windowed,
  );
  const top = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(0);
  const place = useCallback(() => {
    const at = (top.current?.getBoundingClientRect().top ?? 0) + window.scrollY;
    setOffset((before) => (before === at ? before : at));
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new render from above can move the list's top; a render from scrolling changes none of these props.
  useLayoutEffect(place, [place, groups, primary, columns, rowId, rowLink, groupedBy, days, selection, bar, windowed]);
  useEffect(() => {
    const observer = new ResizeObserver(place);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, [place]);
  const virtualizer = useWindowVirtualizer({ ...options, scrollMargin: offset });
  const shown = windowOf(virtualizer, items, firsts);
  const spacer = (height: number) => <div aria-hidden style={{ height }} />;

  return (
    <>
      {bar}
      <div ref={top} className="[overflow-anchor:none]">
        {shown.groups.map(({ group: index, before, band: bandItem, bandGap, rows }) => {
          const group = groups[index];
          if (!group) return null;
          const named = group.label !== null;
          return (
            <Fragment key={group.key ?? ""}>
              {before > 0 && spacer(before)}
              {bandItem && named ? (
                <div ref={virtualizer.measureElement} data-index={bandItem.index} data-kind="band" className={cn("flex items-center gap-group-gap border-b px-edge", band)}>
                  <GroupName id={`${id}${index}`} label={group.label ?? ""} count={countOf(group)} color={group.color} />
                </div>
              ) : (
                bandGap > 0 && spacer(bandGap)
              )}
              <ul aria-labelledby={named ? groupName(`${id}${index}`) : undefined} onFocus={onFocus}>
                {rows.map((part) => {
                  if (isGap(part)) return <li key={part.key} aria-hidden style={{ height: part.gap }} />;
                  const item = items[part.index];
                  if (item?.kind !== "row") return null;
                  const key = rowId(item.row);
                  return (
                    <StackedRow
                      key={key}
                      row={item.row}
                      id={key}
                      index={part.index}
                      position={item.position + 1}
                      of={countOf(group)}
                      measure={virtualizer.measureElement}
                      selected={selection?.has(key) ?? false}
                      parts={parts}
                      rowLink={rowLink}
                      openRow={openRow}
                      picking={picking}
                    />
                  );
                })}
              </ul>
            </Fragment>
          );
        })}
        {shown.after > 0 && spacer(shown.after)}
      </div>
    </>
  );
}
