import type { ListGroup, ListSort, SortDirection } from "@nextrole/shared";
import { type ColumnDef, type RowData, tableFeatures, useTable } from "@tanstack/react-table";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowDownIcon, ArrowUpIcon, type LucideIcon } from "lucide-react";
import { Fragment, type MouseEvent, type PointerEvent, type ReactNode, type RefObject, type UIEvent, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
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
  asc: { word: "ascending", label: "Ascending", icon: ArrowUpIcon },
  desc: { word: "descending", label: "Descending", icon: ArrowDownIcon },
};

// The color is the hex to draw, resolved by the caller, so the table only draws.
export type TableGroup<Row> = Omit<ListGroup<Row>, "color"> & { color?: string | undefined };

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

export function DataTable<Row extends RowData>({ groups, columns, rowId, rowLink, errorTitle, empty, toolbar, sort, onSort, groupedBy }: DataTableProps<Row>) {
  const stacked = useBelow("md");
  const primary = columns.find((column) => column.primary) ?? columns[0];
  const [more, setMore] = useState("");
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
        onScrollCapture={scrolled}
        className="relative md:flex md:min-h-0 md:flex-1 md:flex-col *:data-[slot=table-container]:scroll-pt-table-head"
      >
        <Loaded
          query={groups}
          title={errorTitle}
          loading={
            stacked || columns.length === 0 ? (
              <div role="status" aria-label="Loading" className="flex flex-col gap-rows px-edge py-rows">
                <Skeleton className="h-loading-row w-full" />
                <Skeleton className="h-loading-row w-full" />
                <Skeleton className="h-loading-row w-full" />
              </div>
            ) : (
              // In the table's own header and rows, so nothing moves when the records come in.
              <TableRows groups={[]} primary={primary} columns={columns} rowId={rowId} rowLink={rowLink} groupedBy={null} sort={sort} onSort={onSort} loading />
            )
          }
        >
          {(groups) => {
            const drawn = groups.filter((group) => group.rows.length > 0);
            const rowsProps = { groups: drawn, primary, columns, rowId, rowLink, groupedBy: drawn.some((group) => group.label !== null) ? groupedBy : null };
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
  return (row: Row) => {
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
  };
}

interface RowsProps<Row> {
  groups: readonly TableGroup<Row>[];
  primary: DataTableColumn<Row> | undefined;
  columns: readonly DataTableColumn<Row>[];
  rowId: (row: Row) => string;
  rowLink: (row: Row) => string;
  groupedBy: string | null | undefined;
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

// A value cut by its column shows in full on hover, whatever its kind; one whose cell names itself keeps that name.
function nameIfCut({ currentTarget: box }: PointerEvent<HTMLElement>) {
  const cut = [box, ...box.querySelectorAll<HTMLElement>("*")].some((part) => part.scrollWidth > part.clientWidth);
  if (cut && !box.querySelector("[title]")) box.title = box.textContent ?? "";
  else box.removeAttribute("title");
}

function TableRows<Row extends RowData>({ groups, primary, columns: all, rowId, rowLink, sort, onSort, groupedBy, loading = false }: TableRowsProps<Row>) {
  const columns = useMemo(() => all.filter((column) => column.id !== groupedBy || column === primary), [all, groupedBy, primary]);
  const definitions = useMemo<ColumnDef<typeof features, Row>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        header: column.header,
        cell: ({ row }) =>
          column === primary ? (
            <Link to={rowLink(row.original)} title={titleOf(column.cell(row.original))} className="block truncate text-row-title leading-(--spacing-line)">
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
  const widths = columns.reduce((sum, column) => sum + column.minWidth, 0);
  const tableRef = useRef<HTMLTableElement>(null);
  const room = useRoom(tableRef);
  // Columns give up a little of their widths before the table scrolls sideways, as a scroll of a few pixels, edge fade
  // and all, reads worse than every column a little narrower. Once it scrolls anyway, each takes its full width.
  const fits = room !== undefined && room >= widths * shrinkBeforeScroll;
  const id = useId();
  const isTitle = (columnId: string) => columnId === primary?.id;

  return (
    // Fixed layout with each column's share as a percentage: widths come from the columns, never the content.
    <Table ref={tableRef} className="table-fixed" style={{ minWidth: fits ? undefined : widths }}>
      <colgroup>
        {columns.map((column) => (
          <col key={column.id} style={{ width: `${(column.minWidth / widths) * 100}%` }} />
        ))}
      </colgroup>
      <TableHeader className="sticky top-0 z-10 bg-background [&_tr]:border-b-0">
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="hover:bg-transparent">
            {group.headers.map((header) => {
              const column = columns.find(({ id }) => id === header.column.id);
              const title = isTitle(header.column.id);
              const sortable = column?.sortable && onSort;
              const sorted = sortable && sort?.field === column.id ? sortDirectionFaces[sort.direction] : undefined;
              return (
                <TableHead
                  key={header.id}
                  aria-sort={sorted?.word}
                  data-pinned={title || undefined}
                  // The button truncates its own label, so the cell does not clip the button's focus ring; it reaches into the
                  // cell's padding as a value edited in place does, so the ring clears the label.
                  className={cn("h-table-head text-field-label text-faint shadow-table-head", !sortable && "truncate", cellPadding, title && pinned)}
                >
                  {sortable ? (
                    <button
                      type="button"
                      onClick={() => onSort(column.id)}
                      className="-mx-choice-x flex w-[calc(100%+2*var(--spacing-choice-x))] min-w-0 cursor-pointer items-center gap-sort-gap rounded-item px-choice-x text-left transition-colors hover:text-foreground"
                    >
                      <span className="truncate">
                        <table.FlexRender header={header} />
                      </span>
                      {sorted && <sorted.icon aria-hidden className="size-sort-arrow shrink-0" />}
                    </button>
                  ) : (
                    <table.FlexRender header={header} />
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        ))}
      </TableHeader>
      {loading && (
        <TableBody role="status" aria-label="Loading">
          {loadingRows.map((row) => (
            <TableRow key={row} aria-hidden className="h-table-row hover:bg-transparent">
              {columns.map((column) => (
                <TableCell key={column.id} data-pinned={isTitle(column.id) || undefined} className={cn("py-0", cellPadding, isTitle(column.id) && pinned)}>
                  <div className={cn(oneLine, "flex items-center")}>
                    <Skeleton className="h-loading-line w-loading-value max-w-full" />
                  </div>
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      )}
      {groups.map((group, index) => (
        <TableBody key={group.key ?? ""}>
          {group.label !== null && (
            // A plain row, not `TableRow`: the band takes no hover fill, and its top border parts it from the group above,
            // whose last row has none. The first band has none, as the header draws its own line.
            <tr className={cn(index > 0 ? "border-y" : "border-b", band)}>
              <th colSpan={columns.length} scope="rowgroup" aria-labelledby={groupName(`${id}${index}`)} className={cn("py-0 text-start", cellPadding)}>
                {/* The name stays in view while the table scrolls sideways. */}
                <div className="sticky left-edge flex w-fit max-w-full min-w-0 items-center gap-group-gap">
                  <GroupName id={`${id}${index}`} label={group.label} count={group.rows.length} color={group.color} />
                </div>
              </th>
            </tr>
          )}
          {group.rows.map((original) => {
            const row = tableRows.get(rowId(original));
            return (
              row && (
                <TableRow key={row.id} data-row className="h-table-row cursor-pointer" {...openRow(original)}>
                  {row.getAllCells().map((cell) => {
                    const title = isTitle(cell.column.id);
                    return (
                      <TableCell key={cell.id} data-pinned={title || undefined} className={cn("py-0 text-body", cellPadding, title && pinned)}>
                        {/* The title link truncates itself, so its focus ring is not clipped. */}
                        <div className={title ? oneLine : oneLineClipped} onPointerEnter={title ? undefined : nameIfCut}>
                          <table.FlexRender cell={cell} />
                        </div>
                      </TableCell>
                    );
                  })}
                </TableRow>
              )
            );
          })}
        </TableBody>
      ))}
    </Table>
  );
}

function StackedRows<Row extends RowData>({ groups, primary, columns, rowId, rowLink, groupedBy }: RowsProps<Row>) {
  const others = columns.filter((column) => column !== primary);
  const flagged = others.filter((column) => column.fact);
  // Left out after the pick, so a grouped fact does not hand its place to a column that was not meant for it.
  const [subtitle, fact, fact2] = (flagged.length ? [others.find((column) => !column.fact), ...flagged] : others.slice(0, stackedSecondary)).map((column) =>
    column?.id === groupedBy ? undefined : column,
  );
  const openRow = useOpenRow(rowLink);
  const id = useId();

  const list = (rows: readonly Row[], name?: string) => (
    <ul aria-labelledby={name} className="divide-y border-b">
      {rows.map((row) => {
        const second = fact2?.cell(row, true);
        return (
          // Each side is as wide as its text; when they meet, both give way in proportion, so a short name leaves a long
          // email its room and neither is cut while the row has space. A lone value sits on the name's line, as the
          // design's phone list puts the Stage.
          <li
            key={rowId(row)}
            className="flex cursor-pointer items-start gap-x-stacked-gap px-edge py-stacked-y transition-colors hover:bg-row-hover active:bg-muted"
            {...openRow(row)}
          >
            <div className="flex min-w-0 flex-auto flex-col">
              <Link to={rowLink(row)} className={cn("text-row-title", stackedLine)}>
                {primary?.cell(row)}
              </Link>
              {subtitle && (
                <div data-none={subtitle.none} className={cn("text-caption text-muted-foreground", stackedLine)}>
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
      })}
    </ul>
  );

  return groups.map((group, index) =>
    group.label === null ? (
      <Fragment key={group.key ?? ""}>{list(group.rows)}</Fragment>
    ) : (
      <Fragment key={group.key ?? ""}>
        <div className={cn("flex items-center gap-group-gap border-b px-edge", band)}>
          <GroupName id={`${id}${index}`} label={group.label} count={group.rows.length} color={group.color} />
        </div>
        {list(group.rows, groupName(`${id}${index}`))}
      </Fragment>
    ),
  );
}
