import type { ListGroup, ListSort, SortDirection } from "@nextrole/shared";
import { copy } from "@nextrole/shared";
import { type ColumnDef, FlexRender, type Row as TableRowModel, type RowData, tableFeatures, useTable } from "@tanstack/react-table";
import { Link, useNavigate } from "@tanstack/react-router";
import { defaultRangeExtractor, measureElement, type Range, useVirtualizer, useWindowVirtualizer, type VirtualItem, type Virtualizer } from "@tanstack/react-virtual";
import { ArrowDownIcon, ArrowUpIcon, type LucideIcon } from "lucide-react";
import {
  type FocusEvent,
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
import { Loaded } from "./LoadError";
import { scrollEdges } from "./scroll-edges";

export interface DataTableColumn<Row> {
  id: string;
  header: string;
  minWidth: number;
  primary?: boolean;
  fact?: boolean;
  sortable?: boolean;
  // What a phone's stacked row says for an empty value of this column under the title; blank without.
  none?: string;
  cell: (row: Row, plain?: boolean) => ReactNode;
}

// The header's arrow and the Sort menu's direction share these, so the two never disagree.
export const sortDirectionFaces: Record<SortDirection, { word: "ascending" | "descending"; label: string; icon: LucideIcon }> = {
  asc: { word: "ascending", label: copy.common.components.sortDirection.ascending, icon: ArrowUpIcon },
  desc: { word: "descending", label: copy.common.components.sortDirection.descending, icon: ArrowDownIcon },
};

// The color is the hex to draw, resolved by the caller, so the table only draws.
export type TableGroup<Row> = Omit<ListGroup<Row>, "color"> & { color?: string | undefined };

export interface TableSelection<Row> {
  has: (id: string) => boolean;
  toggle: (id: string, options: { range: boolean }) => void;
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
  toolbar?: ReactNode;
  sort?: ListSort;
  onSort?: (column: string) => void;
  // The field the groups are of: the band names it, so its column and value are left out of the rows.
  groupedBy?: string | null;
  selection?: TableSelection<Row> | undefined;
  // What acts on the selection (the bulk bar), placed in the page right after Select all so keys and screen readers
  // reach it next, not after every row: in the header's title cell from `md`, ahead of the rows on a phone, where the
  // bar holds Select all. It places itself on screen.
  bar?: ReactNode;
}

const oneLine = "h-line leading-(--spacing-line)";

const oneLineClipped = cn(oneLine, "truncate");

const shrinkBeforeScroll = 0.95;

// The width of the box a table scrolls in.
function useRoom(table: RefObject<HTMLTableElement | null>) {
  const [room, setRoom] = useState<number>();
  useLayoutEffect(() => {
    const box = table.current?.parentElement;
    if (!box) return;
    setRoom(box.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setRoom(box.clientWidth));
    observer.observe(box);
    return () => observer.disconnect();
  }, [table]);
  return room;
}

const stackedSecondary = 3;

const stackedLine = "h-stacked-line truncate leading-(--spacing-stacked-line)";

// A stacked row's right side gives way in proportion, but never below its first value (up to a cap), so a long name
// cannot squeeze a short Stage. Its second line breaks anywhere, so it adds nothing to that floor and still ends in "…".
const stackedValueLine = cn(stackedLine, "max-w-stacked-fact");
const stackedSecondLine = "h-stacked-line line-clamp-1 text-ellipsis leading-(--spacing-stacked-line) [overflow-wrap:anywhere]";

// Registered once: the list toolkit adds sorting, filtering and grouping here.
const features = tableFeatures({});

type ItemKind = "band" | "row";
type ListItem<Row> = { kind: "band"; group: number } | { kind: "row"; group: number; row: Row; position: number };

const overscan = 10;

// Module-wide so Back gets the full length at once; keyed by shape, as a phone row drops a line with its column.
const learnedSizes = new Map<string, number>();
const firstGuess: Record<ItemKind, number> = { band: 34, row: 40 };

function useListWindow<Row, Scroller extends Element | Window>(groups: readonly TableGroup<Row>[], rowId: (row: Row) => string, shape: string) {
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
  // The focused row stays drawn off screen, or focus would fall to the page.
  const [focused, setFocused] = useState<string | null>(null);
  const indexOf = useMemo(() => new Map(keys.map((key, index) => [key, index])), [keys]);
  const rangeExtractor = useCallback(
    (range: Range) => {
      const near = defaultRangeExtractor(range);
      const at = focused === null ? undefined : indexOf.get(focused);
      return at === undefined || near.includes(at) ? near : [...near, at].sort((a, b) => a - b);
    },
    [focused, indexOf],
  );
  // Stable, or the virtualizer rebuilds every row's measurement on each render.
  const getItemKey = useCallback((index: number) => keys[index] ?? index, [keys]);
  const options = {
    count: items.length,
    overscan,
    getItemKey,
    estimateSize: (index: number) => {
      const kind = items[index]?.kind ?? "row";
      return learnedSizes.get(`${shape}:${kind}`) ?? firstGuess[kind];
    },
    measureElement: (element: Element, entry: ResizeObserverEntry | undefined, instance: Virtualizer<Scroller, Element>) => {
      const size = measureElement(element, entry, instance);
      const key = `${shape}:${element.getAttribute("data-kind")}`;
      if (size > 0 && !learnedSizes.has(key)) {
        learnedSizes.set(key, size);
        queueMicrotask(() => instance.measure());
      }
      return size;
    },
    rangeExtractor,
    initialRect: { width: 0, height: typeof window === "undefined" ? 0 : window.innerHeight },
  };
  const onFocus = (event: FocusEvent<HTMLElement>) => {
    const index = (event.target as Element).closest("[data-index]")?.getAttribute("data-index");
    if (index) setFocused(keys[Number(index)] ?? null);
  };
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
  // Read first: it rebuilds the measurements, and the cache from before still holds the old starts.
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

export function DataTable<Row extends RowData>({ groups, columns, rowId, rowLink, errorTitle, empty, toolbar, sort, onSort, groupedBy, selection, bar }: DataTableProps<Row>) {
  const stacked = useBelow("md");
  const primary = columns.find((column) => column.primary) ?? columns[0];
  const [more, setMore] = useState("");
  // Once the bulk bar has shown, the room under the last row for it stays, so the list does not jump as the bar leaves.
  const [barRoom, setBarRoom] = useState(false);
  if (selection && selection.all !== false && !barRoom) setBarRoom(true);
  // Kept while the groups are, so the table's rows keep theirs (TanStack rebuilds every row on new data).
  const drawn = useMemo(() => groups.data?.filter((group) => group.rows.length > 0) ?? [], [groups.data]);
  const frame = useRef<HTMLDivElement>(null);
  // Measured on each render and resize too, not only on scroll, so a table wider than its frame says so before it is
  // scrolled. The gutters keep the edge's fade clear of the table's own scrollbars.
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

  return (
    // From `md` the list fills the page's frame and the table scrolls inside it both ways, so its sideways scrollbar
    // is on screen whatever the list's length; on a phone the page scrolls.
    <div className="flex flex-col md:min-h-0 md:flex-1">
      {toolbar && <div className="border-b px-edge">{toolbar}</div>}
      {/* The scroll padding keeps a row that takes focus clear of the sticky header row. `data-more` draws the
          pinned title column's edge and the fade at the right edge (`index.css`); scroll does not bubble, so it is
          caught on the way down. */}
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
              // In the table's own header and rows, so nothing moves when the records come in.
              <TableRows groups={[]} primary={primary} columns={columns} rowId={rowId} rowLink={rowLink} groupedBy={null} sort={sort} onSort={onSort} selection={selection} loading />
            )
          }
        >
          {() => {
            const rowsProps = { groups: drawn, primary, columns, rowId, rowLink, groupedBy: drawn.some((group) => group.label !== null) ? groupedBy : null, selection, bar };
            const none = drawn.length === 0;
            if (stacked) return none ? empty : <StackedRows {...rowsProps} />;
            // The header stays, as the design draws it, so a search that matches nothing leaves the columns in place.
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

// A click that ends a text selection does nothing.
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

// Stable, so a pick redraws one row; toggle reads the latest selection, as a range starts at the last row pressed.
interface RowPicking<Row> {
  toggle: (id: string, options: { range: boolean }) => void;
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
            toggle: (id, options) => latest.current?.toggle(id, options),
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
  selection: TableSelection<Row> | undefined;
  bar?: ReactNode;
}

type SelectBoxKind = "all" | "row" | "bar";

// Where focus goes once the bulk action bar leaves, so it never falls to the page: the header's Select all, or on a
// phone, which has no header, the first row's box.
export function focusSelectAll() {
  document.querySelector<HTMLElement>('[data-select="all"], [data-select="row"]')?.focus();
}

interface SelectBoxProps {
  kind: SelectBoxKind;
  label: string;
  checked: boolean | "some";
  onToggle: (range: boolean) => void;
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
      // Shift+click would also select the page's text between the two boxes.
      onMouseDown={(event) => event.shiftKey && event.preventDefault()}
      onClick={(event) => onToggle(event.shiftKey)}
    />
  );
}

function SelectAllBox<Row>({ selection, disabled }: { selection: TableSelection<Row>; disabled: boolean }) {
  return <SelectBox kind="all" label={copy.common.components.selectAll} checked={selection.all} disabled={disabled} onToggle={() => selection.setAll(selection.all !== true)} />;
}

function RowBox<Row>({ picking, row, id, checked, className }: { picking: RowPicking<Row>; row: Row; id: string; checked: boolean; className?: string }) {
  return <SelectBox kind="row" label={copy.common.components.selectRow(picking.name(row))} checked={checked} className={className} onToggle={(range) => picking.toggle(id, { range })} />;
}

const cellPadding = "px-cell-x first:pl-edge last:pr-edge";

const band = "h-table-head bg-panel-tint";

// The title column stays at the left while the table scrolls sideways, above the cells passing under it; the header's
// title cell sits above both (`index.css` gives it the row's opaque fill and its edge).
const pinned = "sticky left-0 z-1";

// Named by both parts through their ids, so the count is read with a space before it however the parts are laid out.
function groupName(id: string) {
  return `${id}-label ${id}-count`;
}

function GroupName({ id, label, count, color }: { id: string; label: string; count: number; color: string | undefined }) {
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

// The generated cell drops its right padding around a checkbox; the title cell holding the row's box keeps it.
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

// The room the box and its gap take in the title cell, so the title column grows by it and a name keeps the width it had
// without boxes, as if the box had a column of its own.
function useBoxShare(table: RefObject<HTMLTableElement | null>, on: boolean) {
  const [share, setShare] = useState(0);
  useLayoutEffect(() => {
    const box = on ? table.current?.querySelector<HTMLElement>("thead [data-select]") : null;
    const line = box?.parentElement;
    setShare(box && line ? box.offsetWidth + Number.parseFloat(getComputedStyle(line).columnGap) || 0 : 0);
  }, [table, on]);
  return share;
}

// A value cut by its column shows in full on hover, whatever its kind; one whose cell names itself keeps that name.
function nameIfCut({ currentTarget: box }: PointerEvent<HTMLElement>) {
  const cut = [box, ...box.querySelectorAll<HTMLElement>("*")].some((part) => part.scrollWidth > part.clientWidth);
  if (cut && !box.querySelector("[title]")) box.title = box.textContent ?? "";
  else box.removeAttribute("title");
}

function TableRows<Row extends RowData>({ groups, primary, columns: all, rowId, rowLink, sort, onSort, groupedBy, selection, bar, loading = false }: TableRowsProps<Row>) {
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
  // A record holding several options of the grouped field is a row in each of their groups; TanStack wants it once.
  const data = useMemo(() => [...new Set(groups.flatMap((group) => group.rows))], [groups]);
  const table = useTable({ features, columns: definitions, data, getRowId: rowId });
  const tableRows = new Map(table.getRowModel().rows.map((row) => [row.id, row]));
  const openRow = useOpenRow(rowLink);
  const picking = useRowPicking(selection);
  const tableRef = useRef<HTMLTableElement>(null);
  const boxShare = useBoxShare(tableRef, selection !== undefined);
  const widthOf = (column: DataTableColumn<Row>) => column.minWidth + (column === primary ? boxShare : 0);
  const widths = columns.reduce((sum, column) => sum + widthOf(column), 0);
  const room = useRoom(tableRef);
  // Columns give up a little of their widths before the table scrolls sideways, as a scroll of a few pixels, edge fade
  // and all, reads worse than every column a little narrower. Once it scrolls anyway, each takes its full width.
  const fits = room !== undefined && room >= widths * shrinkBeforeScroll;
  const id = useId();
  const isTitle = (columnId: string) => columnId === primary?.id;
  const boxed = (columnId: string) => selection !== undefined && isTitle(columnId);
  const { items, firsts, options, onFocus } = useListWindow<Row, HTMLElement>(groups, rowId, "table");
  // The sticky header stays in the scroller's flow, above the first row.
  const head = useRef<HTMLTableSectionElement>(null);
  const [headHeight, setHeadHeight] = useState(0);
  useLayoutEffect(() => {
    const height = head.current?.offsetHeight ?? 0;
    if (height !== headHeight) setHeadHeight(height);
  });
  const virtualizer = useVirtualizer({ ...options, getScrollElement: () => tableRef.current?.parentElement ?? null, scrollMargin: headHeight });
  const shown = windowOf(virtualizer, items, firsts);
  const spacer = (height: number, key: string) => (
    <tr key={key} aria-hidden style={{ height }}>
      <td colSpan={columns.length} className="p-0" />
    </tr>
  );

  return (
    // Fixed layout with each column's share as a percentage: widths come from the columns, never the content.
    // Rows off screen are not in the page, so the counts come from the list.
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
                  // Named by its label alone, not with the Select all box beside it.
                  aria-labelledby={boxed(header.column.id) ? `${id}-title` : undefined}
                  data-pinned={title || undefined}
                  // The button truncates its own label, so the cell does not clip the button's focus ring; it reaches into the
                  // cell's padding as a value edited in place does, so the ring clears the label.
                  className={cn("h-table-head text-field-label text-faint shadow-table-head", !sortable && "truncate", cellPadding, title && pinned, boxed(header.column.id) && boxedCellPadding)}
                >
                  {/* The bar is fixed, so it takes no room in the line. */}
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
                // A plain row, not `TableRow`: the band takes no hover fill, and its top border parts it from the group
                // above, whose last row has none. The first band has none, as the header draws its own line.
                <tr ref={virtualizer.measureElement} data-index={bandItem.index} data-kind="band" aria-rowindex={bandItem.index + 2} className={cn(index > 0 ? "border-y" : "border-b", band)}>
                  <th colSpan={columns.length} scope="rowgroup" aria-labelledby={groupName(`${id}${index}`)} className={cn("py-0 text-start", cellPadding)}>
                    {/* The name stays in view while the table scrolls sideways. */}
                    <div className="sticky left-edge flex w-fit max-w-full min-w-0 items-center gap-group-gap">
                      <GroupName id={`${id}${index}`} label={group.label} count={group.rows.length} color={group.color} />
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
  // Unread: a row outlives a column change (columns follow state at once, rows a beat later), so this redraws it.
  columns: readonly unknown[];
  original: Row;
  selected: boolean;
  titleId: string | undefined;
  picking: RowPicking<Row> | undefined;
  openRow: (row: Row) => RowOpeners;
}

// TanStack rebuilds every row object on any change, so the row object is left out of the comparison.
function sameRow(before: BodyRowProps<RowData>, after: BodyRowProps<RowData>) {
  return (Object.keys(after) as (keyof BodyRowProps<RowData>)[]).every((key) => key === "row" || before[key] === after[key]);
}

const BodyRow = memo(function BodyRow<Row extends RowData>({ row, index, measure, original, selected, titleId, picking, openRow }: BodyRowProps<Row>) {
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
            {/* The title link truncates itself, so its focus ring is not clipped. */}
            <div className={cn(title ? oneLine : oneLineClipped, box && boxedLine)} onPointerEnter={title ? undefined : nameIfCut}>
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
  parts: { primary: DataTableColumn<Row> | undefined; subtitle: DataTableColumn<Row> | undefined; fact: DataTableColumn<Row> | undefined; fact2: DataTableColumn<Row> | undefined };
  rowLink: (row: Row) => string;
  openRow: (row: Row) => RowOpeners;
  picking: RowPicking<Row> | undefined;
}

const StackedRow = memo(function StackedRow<Row>({ row, id, index, position, of, measure, selected, parts: { primary, subtitle, fact, fact2 }, rowLink, openRow, picking }: StackedRowProps<Row>) {
  const second = fact2?.cell(row, true);
  // Once a row is picked a tap on a row picks it, as a phone's own lists do while selecting, so a stray tap does not
  // leave the list and lose the selection.
  const pickOnTap = (event: MouseEvent<HTMLElement>) => {
    if (!picking?.picking() || (event.target as Element).closest("[data-select]")) return;
    event.preventDefault();
    picking.toggle(id, { range: false });
  };
  return (
    // Each side is as wide as its text; when they meet, both give way in proportion, so a short name leaves a long
    // email its room and neither is cut while the row has space. A lone value sits on the name's line, as the
    // design's phone list puts the Stage.
    // Its own line under it, not the list's dividers, so every row is one height for the window.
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
      {picking && <RowBox picking={picking} row={row} id={id} checked={selected} className="self-center" />}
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
      {(fact || second) && (
        // As the design: the first line reads as a value beside the name, the second as a caption.
        <div className="flex min-w-min flex-initial flex-col text-right">
          {fact && <div className={cn("ml-auto text-body", stackedValueLine)}>{fact.cell(row, true)}</div>}
          {second && <div className={cn("text-caption text-muted-foreground", stackedSecondLine)}>{second}</div>}
        </div>
      )}
    </li>
  );
}) as <Row>(props: StackedRowProps<Row>) => ReactNode;

function StackedRows<Row extends RowData>({ groups, primary, columns, rowId, rowLink, groupedBy, selection, bar }: RowsProps<Row>) {
  const parts = useMemo(() => {
    const others = columns.filter((column) => column !== primary);
    const flagged = others.filter((column) => column.fact);
    // Left out after the pick, so a grouped fact does not hand its place to a column that was not meant for it.
    const [subtitle, fact, fact2] = (flagged.length ? [others.find((column) => !column.fact), ...flagged] : others.slice(0, stackedSecondary)).map((column) =>
      column?.id === groupedBy ? undefined : column,
    );
    return { primary, subtitle, fact, fact2 };
  }, [columns, primary, groupedBy]);
  const openRow = useOpenRow(rowLink);
  const picking = useRowPicking(selection);
  const id = useId();
  const { items, firsts, options, onFocus } = useListWindow<Row, Window>(groups, rowId, [parts.subtitle, parts.fact, parts.fact2].map((part) => (part ? 1 : 0)).join(""));
  // The page scrolls on a phone, so the rows start where the list sits in it.
  const top = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(0);
  const place = useCallback(() => {
    const at = (top.current?.getBoundingClientRect().top ?? 0) + window.scrollY;
    setOffset((before) => (before === at ? before : at));
  }, []);
  useLayoutEffect(place);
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
      {/* Chrome's scroll anchoring would follow a row as the spacer above it grows, scrolling on without end. */}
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
                  <GroupName id={`${id}${index}`} label={group.label ?? ""} count={group.rows.length} color={group.color} />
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
                      of={group.rows.length}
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
