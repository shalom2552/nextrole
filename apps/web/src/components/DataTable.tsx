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
import { useExit } from "../hooks/use-exit";
import { RowBox, type RowPicking, type RowSelection, SelectAllBox } from "../lists/bulk/row-selection";
import { loadFailure, type LoadingQuery } from "../api/query-client";
import { useReturnedFrom } from "./history-trail";
import { useFocusKeptWindow, useListTop } from "./list-window";
import { Loaded } from "./LoadError";
import { MovingPlace, useMovingNode } from "./moving-node";
import { useInnerScrollsPage } from "./page-scroller";
import { SkeletonLines } from "./SkeletonLines";
import { bandFill, GroupBand, GroupName, groupName } from "./GroupBand";
import { focusLost } from "@/lib/focus-lost";
import { follows, tabStops } from "./picker/PickerSurface";
import { scrollEdges } from "./scroll-edges";

export interface DataTableColumn<Row> {
  id: string;
  header: string;
  minWidth: number;
  primary?: boolean;
  fact?: boolean;
  stacked?: false;
  sortable?: boolean;
  numeric?: boolean;
  none?: string;
  cell: (row: Row, plain?: boolean, dotless?: boolean) => ReactNode;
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

export type CellEditMode = "inline" | "toggle" | "popover";

export type CellCloseFocus = "refocus" | "next" | "prev" | "none";

export interface ActiveTableCell<Row> {
  row: Row;
  rowId: string;
  columnId: string;
  mode: "inline" | "popover";
  anchor: HTMLElement;
}

export interface DataTableCellEdit<Row> {
  mode: (row: Row, columnId: string) => CellEditMode | false;
  label: (row: Row, columnId: string) => string;
  checked?: (row: Row, columnId: string) => boolean;
  canSwitch?: () => boolean;
  onActive?: (rowId: string | null) => void;
  onToggle: (row: Row, columnId: string) => void;
  renderInline: (cell: ActiveTableCell<Row>, onDone: (focus: CellCloseFocus) => void) => ReactNode;
  renderPopover: (cell: ActiveTableCell<Row>, onDone: (focus: CellCloseFocus) => void) => ReactNode;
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
  selection?: RowSelection<Row> | undefined;
  bar?: ReactNode;
  stacked?: boolean;
  windowed?: boolean;
  lead?: ((row: Row) => ReactNode) | undefined;
  done?: ((row: Row) => boolean) | undefined;
  addRow?: ReactNode;
  cellEdit?: DataTableCellEdit<Row> | undefined;
}

const oneLine = "h-line leading-(--spacing-line)";

const oneLineClipped = cn(oneLine, "truncate");

function useMeasuredBox(table: RefObject<HTMLTableElement | null>, measure: (box: HTMLElement | null) => void) {
  useLayoutEffect(() => {
    const content = table.current;
    const box = content?.parentElement;
    if (!content || !box) return;
    const update = () => measure(box);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    observer.observe(content);
    return () => {
      observer.disconnect();
      measure(null);
    };
  }, [table, measure]);
}

const stackedSecondary = 3;

const stackedRow = "flex items-start gap-x-stacked-gap border-b px-edge py-stacked-y";

const stackedLine = "h-stacked-line truncate leading-(--spacing-stacked-line)";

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
  lead,
  done,
  addRow,
  cellEdit,
}: DataTableProps<Row>) {
  const stacked = useBelow("md") || narrow;
  const primary = columns.find((column) => column.primary) ?? columns[0];
  const add = useMovingNode(addRow);
  const hasAddRow = addRow !== undefined && addRow !== null && addRow !== false;
  const inTable = !stacked && !loadFailure(groups) && (groups.data !== undefined || columns.length > 0);
  const addInTable = hasAddRow && inTable && <MovingPlace node={add.node} className="sticky left-0 w-(--table-box,100%)" />;
  const [more, setMore] = useState("");
  const drawn = useMemo(() => groups.data?.filter((group) => group.rows.length > 0) ?? [], [groups.data]);
  const frame = useRef<HTMLDivElement>(null);
  const measured = useRef({ gx: "", gy: "", boxWidth: "" });
  const measure = useCallback((box: HTMLElement | null) => {
    const el = frame.current;
    const gx = box ? `${box.offsetWidth - box.clientWidth}px` : "";
    const gy = box ? `${box.offsetHeight - box.clientHeight}px` : "";
    const boxWidth = box ? `${box.clientWidth}px` : "";
    if (el) {
      if (measured.current.gx !== gx) {
        measured.current.gx = gx;
        el.style.setProperty("--table-gutter-x", gx || null);
      }
      if (measured.current.gy !== gy) {
        measured.current.gy = gy;
        el.style.setProperty("--table-gutter-y", gy || null);
      }
      const addBody = el.querySelector<HTMLElement>("[data-slot=table-add-body]");
      if (addBody && measured.current.boxWidth !== boxWidth) {
        measured.current.boxWidth = boxWidth;
        addBody.style.setProperty("--table-box", boxWidth || null);
      } else if (!addBody) {
        measured.current.boxWidth = "";
      }
    }
    setMore(box ? scrollEdges(box) : "");
  }, []);
  const scrolled = (event: UIEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (target.dataset.slot === "table-container") measure(target);
  };

  return (
    <div className="flex flex-col md:min-h-0 md:flex-1">
      <div
        ref={frame}
        data-slot="table-frame"
        data-more={more || undefined}
        data-quiet-boxes={selection !== undefined || undefined}
        data-picking={selection?.active || undefined}
        onScrollCapture={scrolled}
        className="relative md:flex md:min-h-0 md:flex-1 md:flex-col *:data-[slot=table-container]:scroll-pt-table-head *:data-[slot=table-container]:scroll-pe-scroll-fade"
      >
        {hasAddRow && !inTable && <MovingPlace node={add.node} className="border-b" />}
        <Loaded
          query={groups}
          title={errorTitle}
          loading={
            !inTable ? (
              <StackedLoading boxed={selection !== undefined && !selection.touch && lead === undefined} led={lead !== undefined} />
            ) : (
              <TableRows
                groups={[]}
                primary={primary}
                columns={columns}
                rowId={rowId}
                rowLink={rowLink}
                groupedBy={null}
                sort={sort}
                onSort={onSort}
                selection={selection}
                lead={lead}
                addRow={addInTable}
                measure={measure}
                loading
              />
            )
          }
        >
          {() => {
            const rowsProps = {
              groups: drawn,
              primary,
              columns,
              rowId,
              rowLink,
              groupedBy: drawn.some((group) => group.label !== null) ? groupedBy : null,
              selection,
              bar,
              windowed,
              lead,
              done,
            };
            const none = drawn.length === 0;
            if (stacked) return none ? empty : <StackedRows {...rowsProps} days={days} />;
            return (
              <>
                <TableRows {...rowsProps} addRow={addInTable} sort={sort} onSort={onSort} measure={measure} cellEdit={cellEdit} />
                {none && empty}
              </>
            );
          }}
        </Loaded>
      </div>
      {hasAddRow && add.mounted}
    </div>
  );
}

function RowLink({ to, ...props }: { to: string; title?: string; className: string; children: ReactNode }) {
  const returned = useReturnedFrom() === to;
  const focusIfReturned = useCallback(
    (link: HTMLAnchorElement | null) => {
      if (link && returned && focusLost()) link.focus({ preventScroll: true });
    },
    [returned],
  );
  return <Link ref={focusIfReturned} to={to} {...props} />;
}

const opensAside = (event: MouseEvent<HTMLElement>) => event.ctrlKey || event.metaKey || event.shiftKey;

function useOpenRow<Row>(rowLink: (row: Row) => string) {
  const navigate = useNavigate();
  return useCallback(
    (row: Row): RowOpeners => {
      const opens = (event: MouseEvent<HTMLElement>) => {
        const target = event.target as Element;
        const own = target.closest("a, button:not([data-slot=cell-edit]), input, select, textarea, label, [role=button], [data-slot=table-cell-input]");
        if (event.defaultPrevented || (own && event.currentTarget.contains(own)) || window.getSelection()?.toString()) return false;
        const editButton = target.closest("td")?.querySelector<HTMLButtonElement>("[data-slot=cell-edit]");
        if (!editButton || event.button === 1 || opensAside(event)) return true;
        if (event.target !== editButton) editButton.click();
        return false;
      };
      return {
        onClick: (event: MouseEvent<HTMLElement>) => {
          if (!opens(event)) return;
          const to = rowLink(row);
          if (opensAside(event)) window.open(to, "_blank", "noopener");
          else void navigate({ to });
        },
        onAuxClick: (event: MouseEvent<HTMLElement>) => {
          if (event.button === 1 && opens(event)) window.open(rowLink(row), "_blank", "noopener");
        },
      };
    },
    [navigate, rowLink],
  );
}

type RowOpeners = Pick<HTMLAttributes<HTMLElement>, "onClick" | "onAuxClick">;

interface RowsProps<Row> {
  groups: readonly TableGroup<Row>[];
  primary: DataTableColumn<Row> | undefined;
  columns: readonly DataTableColumn<Row>[];
  rowId: (row: Row) => string;
  rowLink: (row: Row) => string;
  groupedBy: string | null | undefined;
  days?: readonly RowDay<Row>[] | undefined;
  selection: RowSelection<Row> | undefined;
  bar?: ReactNode;
  windowed?: boolean;
  lead?: ((row: Row) => ReactNode) | undefined;
  done?: ((row: Row) => boolean) | undefined;
}

const cellPadding = (boxed = false) => cn("px-cell-x last:pr-edge", boxed ? "first:pl-table-select" : "first:pl-edge");

const pinned = "sticky left-0 z-1";

interface TableRowsProps<Row> extends RowsProps<Row> {
  addRow?: ReactNode;
  sort: ListSort | undefined;
  onSort: ((column: string) => void) | undefined;
  measure: (box: HTMLElement | null) => void;
  loading?: boolean;
  cellEdit?: DataTableCellEdit<Row> | undefined;
}

const headIndex = 1;

const loadingRows = ["first", "second", "third"];

const titleOf = (content: ReactNode) => (typeof content === "string" ? content : undefined);

const boxedLine = "flex items-center gap-select-gap";

export const doneTitle = "text-faint line-through";

const leadSlot = "flex w-row-lead shrink-0 items-center justify-center";

const gutterBox = "absolute inset-y-0 start-0 flex w-table-select items-center justify-center";

function LeadLine({ lead, children }: { lead: ReactNode; children: ReactNode }) {
  if (!lead) return children;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-lead-title">
      {lead}
      {children}
    </div>
  );
}

function shareOf(part: HTMLElement | null | undefined) {
  const line = part?.parentElement;
  if (!part || !line) return 0;
  return part.offsetWidth + Number.parseFloat(getComputedStyle(line).columnGap) || 0;
}

function useLeadShare(table: RefObject<HTMLTableElement | null>, on: boolean) {
  const [share, setShare] = useState(0);
  useLayoutEffect(() => {
    const head = on ? table.current?.querySelector("thead") : null;
    setShare(head ? shareOf(head.querySelector<HTMLElement>("[data-row-lead]")) : 0);
  }, [table, on]);
  return share;
}

function contentWidths(table: HTMLTableElement): Map<string, number> {
  const scroller = table.parentElement;
  const scrolled = scroller?.scrollLeft ?? 0;
  const { tableLayout, width, minWidth } = table.style;
  const shares = table.querySelector("colgroup");
  Object.assign(table.style, { tableLayout: "auto", width: "max-content", minWidth: "0" });
  if (shares) shares.style.display = "none";
  const heads = [...table.querySelectorAll<HTMLElement>("thead [data-column]")];
  const found = new Map(heads.map((head) => [head.dataset.column ?? "", Math.ceil(head.getBoundingClientRect().width)]));
  Object.assign(table.style, { tableLayout, width, minWidth });
  if (shares) shares.style.display = "";
  if (scroller) scroller.scrollLeft = scrolled;
  return found;
}

interface ContentWidths {
  shape: string;
  found: ReadonlyMap<string, number>;
}

function useContentWidths(table: RefObject<HTMLTableElement | null>, shape: string, rows: unknown, still: boolean): ReadonlyMap<string, number> | undefined {
  const [widths, setWidths] = useState<ContentWidths>();
  // biome-ignore lint/correctness/useExhaustiveDependencies: rows are measured again when they change.
  useLayoutEffect(() => {
    if (still || !table.current) return;
    const found = contentWidths(table.current);
    setWidths((was) => {
      const before = was?.shape === shape ? was.found : undefined;
      if (before && [...found].every(([column, width]) => width <= (before.get(column) ?? 0))) return was;
      return { shape, found: new Map([...found].map(([column, width]) => [column, Math.max(width, before?.get(column) ?? 0)])) };
    });
  }, [table, shape, rows, still]);
  return widths?.shape === shape ? widths.found : undefined;
}

function nameIfCut({ currentTarget: box }: PointerEvent<HTMLElement>) {
  const cut = [box, ...box.querySelectorAll<HTMLElement>("*")].some((part) => part.scrollWidth > part.clientWidth);
  if (cut && !box.querySelector("[title]")) box.title = box.textContent ?? "";
  else box.removeAttribute("title");
}

function nameIfCutButton({ currentTarget: button }: PointerEvent<HTMLButtonElement>) {
  const content = button.nextElementSibling;
  if (!(content instanceof HTMLElement)) return;
  const cut = [content, ...content.querySelectorAll<HTMLElement>("*")].some((part) => part.scrollWidth > part.clientWidth);
  if (cut && !content.querySelector("[title]")) button.title = content.textContent ?? "";
  else button.removeAttribute("title");
}

type ActiveCellState = Omit<ActiveTableCell<RowData>, "row">;

interface RefocusRequest {
  rowId: string;
  columnId: string;
  step: -1 | 0 | 1;
}

function TableRows<Row extends RowData>({
  groups,
  primary,
  columns: all,
  rowId,
  rowLink,
  sort,
  onSort,
  groupedBy,
  selection,
  bar,
  windowed = true,
  lead,
  done,
  addRow,
  measure,
  loading = false,
  cellEdit,
}: TableRowsProps<Row>) {
  const columns = useMemo(() => all.filter((column) => column.id !== groupedBy || column === primary), [all, groupedBy, primary]);
  const definitions = useMemo<ColumnDef<typeof features, Row>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        header: column.header,
        cell: ({ row }) => column.cell(row.original),
      })),
    [columns],
  );
  const blank = useMemo(() => new Set(columns.filter((column) => column.none === "").map((column) => column.id)), [columns]);
  const numeric = useMemo(() => new Set(columns.filter((column) => column.numeric).map((column) => column.id)), [columns]);
  const data = useMemo(() => [...new Set(groups.flatMap((group) => group.rows))], [groups]);
  const table = useTable({ features, columns: definitions, data, getRowId: rowId });
  const rowModel = table.getRowModel();
  const tableRows = useMemo(() => new Map(rowModel.rows.map((row) => [row.id, row])), [rowModel]);
  const openRow = useOpenRow(rowLink);
  const picking = selection?.picking;
  const tableRef = useRef<HTMLTableElement>(null);
  const [active, setActive] = useState<ActiveCellState | null>(null);
  const refocus = useRef<RefocusRequest | null>(null);
  const activeRow = active && cellEdit ? tableRows.get(active.rowId)?.original : undefined;
  const activeValid =
    active !== null && cellEdit !== undefined && activeRow !== undefined && cellEdit.mode(activeRow, active.columnId) === active.mode && (active.mode === "inline" || active.anchor.isConnected);
  const shownActive = activeValid ? active : null;
  const activeId = shownActive?.rowId;
  const onActive = cellEdit?.onActive;
  useEffect(() => {
    if (activeId === undefined || !onActive) return;
    onActive(activeId);
    return () => onActive(null);
  }, [activeId, onActive]);
  useLayoutEffect(() => {
    if (active === null || activeValid) return;
    if (document.activeElement === document.body) refocus.current = { rowId: active.rowId, columnId: active.columnId, step: 0 };
    setActive(null);
  }, [active, activeValid]);
  const focused = useRef<RefocusRequest | null>(null);
  useLayoutEffect(() => {
    if (shownActive !== null) return;
    const target = refocus.current ?? (document.activeElement === document.body ? focused.current : null);
    if (!target) return;
    refocus.current = null;
    focused.current = null;
    const buttons = tableRef.current?.querySelectorAll<HTMLButtonElement>("[data-slot=cell-edit]") ?? [];
    let found: HTMLButtonElement | null = null;
    for (const button of buttons) {
      if (button.dataset.rowId === target.rowId && button.dataset.colId === target.columnId) {
        found = button;
        break;
      }
    }
    if (!found) {
      tableRef.current?.querySelector<HTMLElement>("[data-slot=cell-edit], tbody a[href], thead button:not(:disabled), thead [data-select=all]:not(:disabled)")?.focus({ preventScroll: true });
      return;
    }
    if (target.step === 0) {
      found.focus({ preventScroll: true });
      return;
    }
    const stops = tabStops(document.body);
    const next = target.step > 0 ? stops.find((stop) => follows(found, stop)) : stops.findLast((stop) => follows(stop, found));
    (next ?? found).focus({ preventScroll: true });
  });
  const closeCell = useCallback((id: string, columnId: string, focus: CellCloseFocus) => {
    setActive((was) => {
      if (!was || was.rowId !== id || was.columnId !== columnId) return was;
      if (focus !== "none") {
        refocus.current = { rowId: was.rowId, columnId: was.columnId, step: focus === "next" ? 1 : focus === "prev" ? -1 : 0 };
      }
      return null;
    });
  }, []);
  const activateCell = useCallback(
    (row: Row, id: string, columnId: string, mode: CellEditMode, button: HTMLButtonElement) => {
      if (!cellEdit || cellEdit.canSwitch?.() === false) return;
      if (mode === "toggle") {
        setActive(null);
        cellEdit.onToggle(row, columnId);
        return;
      }
      setActive((was) => (was?.rowId === id && was.columnId === columnId && was.mode === "popover" ? null : { rowId: id, columnId, mode, anchor: button }));
    },
    [cellEdit],
  );
  const leadShare = useLeadShare(tableRef, lead !== undefined);
  const contents = useContentWidths(tableRef, columns.map((column) => column.id).join("\n"), data, loading || data.length === 0 || shownActive !== null);
  const widthOf = (column: DataTableColumn<Row>) => {
    const most = column.minWidth + (column === primary ? leadShare : 0);
    return Math.min(contents?.get(column.id) || most, most);
  };
  const widths = columns.reduce((sum, column) => sum + widthOf(column), 0);
  useMeasuredBox(tableRef, measure);
  const id = useId();
  const isTitle = (columnId: string) => columnId === primary?.id;
  const boxes = selection !== undefined && (!selection.touch || selection.active);
  const boxed = (columnId: string) => selection !== undefined && isTitle(columnId);
  const led = (columnId: string) => lead !== undefined && isTitle(columnId);
  const { items, firsts, options, onFocus } = useTableWindow<Row, HTMLElement>(groups, rowId, "table", windowed);
  const head = useRef<HTMLTableSectionElement>(null);
  const addBody = useRef<HTMLTableSectionElement>(null);
  const hasAddRow = Boolean(addRow);
  const addIndex = headIndex + (hasAddRow ? 1 : 0);
  const firstIndex = addIndex + 1;
  const [topHeight, setTopHeight] = useState(0);
  useLayoutEffect(() => {
    const headNode = head.current;
    const addNode = hasAddRow ? addBody.current : null;
    if (!headNode && !addNode) return;
    const update = () => setTopHeight((headNode?.offsetHeight ?? 0) + (addNode?.offsetHeight ?? 0));
    update();
    const observer = new ResizeObserver(update);
    if (headNode) observer.observe(headNode, { box: "border-box" });
    if (addNode) observer.observe(addNode, { box: "border-box" });
    return () => observer.disconnect();
  }, [hasAddRow]);
  const virtualizer = useVirtualizer({ ...options, getScrollElement: () => tableRef.current?.parentElement ?? null, scrollMargin: topHeight });
  const scrollsPage = useInnerScrollsPage(windowed);
  const shown = windowOf(virtualizer, items, firsts);
  const spacer = (height: number, key: string) => (
    <tr key={key} aria-hidden style={{ height }}>
      <td colSpan={columns.length} className="p-0" />
    </tr>
  );

  return (
    <>
      <Table
        ref={tableRef}
        container={scrollsPage}
        className="table-fixed [overflow-anchor:none]"
        style={{ minWidth: widths }}
        aria-rowcount={addIndex + items.length}
        onFocus={(event) => {
          onFocus(event);
          const { rowId, colId } = event.target.dataset;
          focused.current = rowId !== undefined && colId !== undefined ? { rowId, columnId: colId, step: 0 } : null;
        }}
        onBlur={() => {
          focused.current = null;
        }}
      >
        <colgroup>
          {columns.map((column) => (
            <col key={column.id} style={{ width: `${(widthOf(column) / widths) * 100}%` }} />
          ))}
        </colgroup>
        <TableHeader ref={head} className="sticky top-0 z-10 bg-background [&_tr]:border-b-0">
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} aria-rowindex={headIndex} className="hover:bg-transparent has-aria-expanded:bg-transparent">
              {group.headers.map((header) => {
                const column = columns.find(({ id }) => id === header.column.id);
                const title = isTitle(header.column.id);
                const sortable = column?.sortable && onSort;
                const sorted = sortable && sort?.field === column.id ? sortDirectionFaces[sort.direction] : undefined;
                return (
                  <TableHead
                    key={header.id}
                    data-column={header.column.id}
                    aria-sort={sorted?.word}
                    aria-labelledby={boxed(header.column.id) ? `${id}-title` : undefined}
                    data-pinned={title || undefined}
                    className={cn("h-table-head text-field-label text-faint shadow-rule-under", !sortable && "truncate", column?.numeric && "text-end", cellPadding(boxes), title && pinned)}
                  >
                    {boxed(header.column.id) && (
                      <>
                        {boxes && (
                          <span data-select-gutter className={gutterBox}>
                            <SelectAllBox selection={selection} disabled={loading || data.length === 0} />
                          </span>
                        )}
                        {bar}
                      </>
                    )}
                    <LeadLine lead={led(header.column.id) && <span aria-hidden data-row-lead className={leadSlot} />}>
                      {sortable ? (
                        <button
                          type="button"
                          id={boxed(header.column.id) ? `${id}-title` : undefined}
                          onClick={() => onSort(column.id)}
                          className={cn(
                            "-mx-choice-x flex min-w-0 cursor-pointer items-center gap-sort-gap rounded-item px-choice-x text-start transition-colors hover:text-foreground",
                            boxed(header.column.id) || led(header.column.id) ? "flex-1" : "w-[calc(100%+2*var(--spacing-choice-x))]",
                            column.numeric && "flex-row-reverse",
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
                    </LeadLine>
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        {hasAddRow && (
          <tbody ref={addBody} data-slot="table-add-body">
            <tr aria-rowindex={addIndex} className="border-b">
              <td colSpan={columns.length} className="p-0">
                {addRow}
              </td>
            </tr>
          </tbody>
        )}
        {loading && (
          <TableBody role="status" aria-label={copy.common.loadingLabel}>
            {loadingRows.map((row) => (
              <TableRow key={row} aria-hidden className="h-table-row hover:bg-transparent">
                {columns.map((column) => (
                  <TableCell key={column.id} data-pinned={isTitle(column.id) || undefined} className={cn("py-0", cellPadding(boxes), isTitle(column.id) && pinned)}>
                    <div className={cn(oneLine, "flex items-center", led(column.id) && boxedLine)}>
                      <LeadLine lead={led(column.id) && <span aria-hidden data-row-lead className={leadSlot} />}>
                        <Skeleton className="h-loading-line w-loading-value max-w-full" />
                      </LeadLine>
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
                  <tr
                    ref={virtualizer.measureElement}
                    data-index={bandItem.index}
                    data-kind="band"
                    aria-rowindex={firstIndex + bandItem.index}
                    className={cn(index > 0 ? "border-y" : "border-b", bandFill)}
                  >
                    <th colSpan={columns.length} scope="rowgroup" aria-labelledby={groupName(`${id}${index}`)} className={cn("py-0 text-start", cellPadding())}>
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
                        firstIndex={firstIndex}
                        measure={virtualizer.measureElement}
                        columns={definitions}
                        original={item.row}
                        done={done?.(item.row) ?? false}
                        selected={selection?.has(row.id) ?? false}
                        primary={primary}
                        rowLink={rowLink}
                        blank={blank}
                        numeric={numeric}
                        picking={picking}
                        openRow={openRow}
                        lead={lead}
                        boxed={boxes}
                        cellEdit={cellEdit}
                        editing={shownActive?.rowId === row.id ? shownActive : undefined}
                        onActivate={activateCell}
                        onCloseCell={closeCell}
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
      {cellEdit &&
        shownActive &&
        shownActive.mode === "popover" &&
        activeRow &&
        cellEdit.renderPopover({ ...shownActive, row: activeRow }, (focus) => closeCell(shownActive.rowId, shownActive.columnId, focus))}
    </>
  );
}

interface BodyRowProps<Row extends RowData> {
  row: TableRowModel<typeof features, Row>;
  index: number;
  firstIndex: number;
  measure: (element: Element | null) => void;
  columns: readonly unknown[];
  original: Row;
  done: boolean;
  selected: boolean;
  primary: DataTableColumn<Row> | undefined;
  rowLink: (row: Row) => string;
  blank: ReadonlySet<string>;
  numeric: ReadonlySet<string>;
  picking: RowPicking<Row> | undefined;
  openRow: (row: Row) => RowOpeners;
  lead: ((row: Row) => ReactNode) | undefined;
  boxed: boolean;
  cellEdit: DataTableCellEdit<Row> | undefined;
  editing: ActiveCellState | undefined;
  onActivate: (row: Row, id: string, columnId: string, mode: CellEditMode, button: HTMLButtonElement) => void;
  onCloseCell: (id: string, columnId: string, focus: CellCloseFocus) => void;
}

function sameRow(before: BodyRowProps<RowData>, after: BodyRowProps<RowData>) {
  return (Object.keys(after) as (keyof BodyRowProps<RowData>)[]).every((key) => key === "row" || before[key] === after[key]);
}

const BodyRow = memo(function BodyRow<Row extends RowData>({
  row,
  index,
  firstIndex,
  measure,
  original,
  done,
  selected,
  primary,
  rowLink,
  blank,
  numeric,
  picking,
  openRow,
  lead,
  boxed,
  cellEdit,
  editing,
  onActivate,
  onCloseCell,
}: BodyRowProps<Row>) {
  return (
    <TableRow
      ref={measure}
      data-index={index}
      data-kind="row"
      aria-rowindex={firstIndex + index}
      data-row
      data-state={selected ? "selected" : undefined}
      className="h-table-row cursor-pointer"
      {...openRow(original)}
      {...picking?.press(row.id)}
    >
      {row.getAllCells().map((cell) => {
        const title = cell.column.id === primary?.id;
        const led = title && lead && (
          <span data-row-lead className={leadSlot}>
            {lead(original)}
          </span>
        );
        const editMode = !title && cellEdit ? cellEdit.mode(original, cell.column.id) : false;
        const isEditing = editMode !== false && editing?.columnId === cell.column.id;
        const isInline = isEditing && editing.mode === "inline";
        const isPopoverOpen = isEditing && editing.mode === "popover";
        return (
          <TableCell key={cell.id} data-pinned={title || undefined} className={cn("py-0 text-body", cellPadding(boxed), title ? pinned : editMode && "relative")}>
            {title && picking && boxed && (
              <span data-select-gutter className={gutterBox}>
                <RowBox picking={picking} row={original} id={row.id} checked={selected} />
              </span>
            )}
            {isInline && cellEdit ? (
              cellEdit.renderInline({ ...editing, row: original }, (focus) => onCloseCell(row.id, cell.column.id, focus))
            ) : (
              <>
                {editMode && cellEdit && (
                  <button
                    type="button"
                    data-slot="cell-edit"
                    data-cursor={editMode === "inline" ? "text" : "pointer"}
                    data-row-id={row.id}
                    data-col-id={cell.column.id}
                    aria-label={cellEdit.label(original, cell.column.id)}
                    aria-pressed={editMode === "toggle" ? cellEdit.checked?.(original, cell.column.id) : undefined}
                    aria-expanded={editMode === "popover" ? isPopoverOpen : undefined}
                    onPointerEnter={nameIfCutButton}
                    onClick={(event) => {
                      if (opensAside(event)) return;
                      event.stopPropagation();
                      onActivate(original, row.id, cell.column.id, editMode, event.currentTarget);
                    }}
                  />
                )}
                <div
                  data-blank={blank.has(cell.column.id) || undefined}
                  className={cn(
                    title ? oneLine : oneLineClipped,
                    led && boxedLine,
                    numeric.has(cell.column.id) && "text-end",
                    editMode && "pointer-events-none relative [&_a]:pointer-events-auto [&_[data-more-count]]:pointer-events-auto",
                  )}
                  onPointerEnter={title || editMode ? undefined : nameIfCut}
                >
                  <LeadLine lead={led}>
                    {title && primary ? (
                      <RowLink
                        to={rowLink(original)}
                        title={titleOf(primary.cell(original))}
                        className={cn("block min-w-0 truncate text-row-title leading-(--spacing-line) transition-colors", done && doneTitle)}
                      >
                        {primary.cell(original)}
                      </RowLink>
                    ) : (
                      <FlexRender cell={cell} />
                    )}
                  </LeadLine>
                </div>
              </>
            )}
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
  lead: ((row: Row) => ReactNode) | undefined;
  done: boolean;
  boxed: boolean;
}

const StackedRow = memo(function StackedRow<Row>({
  row,
  id,
  index,
  position,
  of,
  measure,
  selected,
  parts: { primary, subtitle, fact, fact2, day },
  rowLink,
  openRow,
  picking,
  lead,
  done,
  boxed,
}: StackedRowProps<Row>) {
  const dayText = day?.text(row) ?? null;
  const selectExit = useExit(picking && boxed && !lead ? true : null);
  const [swapped, setSwapped] = useState(false);
  const [wasBoxed, setWasBoxed] = useState(boxed);
  if (boxed !== wasBoxed) {
    setWasBoxed(boxed);
    setSwapped(true);
  }
  const name = (
    <RowLink to={rowLink(row)} className={cn("text-row-title transition-colors", stackedLine, done && doneTitle)}>
      {primary?.cell(row)}
    </RowLink>
  );
  const under = (subtitle || fact2) && (
    <div data-slot="stacked-subtitle" className="flex h-stacked-second text-caption text-muted-foreground leading-(--spacing-stacked-second)">
      {subtitle && (
        <span data-slot="stacked-part" data-none={subtitle.none} className="max-w-full shrink-0 truncate">
          {subtitle.cell(row, true, true)}
        </span>
      )}
      {fact2 && (
        <span data-slot="stacked-part" className="min-w-0 truncate">
          {fact2.cell(row, true, true)}
        </span>
      )}
    </div>
  );
  const status = fact && (
    <div data-slot="stacked-fact" className={cn("text-body", stackedLine)}>
      {fact.cell(row, true)}
    </div>
  );
  return (
    <li
      ref={measure}
      data-index={index}
      data-kind="row"
      aria-posinset={position}
      aria-setsize={of}
      data-slot="stacked-row"
      data-state={selected ? "selected" : undefined}
      className={cn(stackedRow, "cursor-pointer transition-colors hover:bg-row-hover active:not-has-[button:active]:bg-muted data-[state=selected]:bg-primary-tint")}
      {...openRow(row)}
      {...picking?.press(id)}
    >
      {lead ? (
        <div className="flex h-stacked-line shrink-0 items-center">
          {picking && boxed ? (
            <span key="box" data-slot="stacked-lead-swap" data-animated={swapped || undefined} className={leadSlot}>
              <RowBox picking={picking} row={row} id={id} checked={selected} />
            </span>
          ) : (
            <span key="lead" data-row-lead data-slot="stacked-lead-swap" data-animated={swapped || undefined} className={leadSlot}>
              {lead(row)}
            </span>
          )}
        </div>
      ) : (
        picking &&
        selectExit.value !== null && (
          <div {...selectExit.props} data-slot="stacked-select" data-animated={swapped || undefined} className="flex h-stacked-line shrink-0 items-center">
            <RowBox picking={picking} row={row} id={id} checked={selected} />
          </div>
        )
      )}
      {day ? (
        <div data-slot="stacked-lines" className="flex min-w-0 flex-1 flex-col">
          <div className="flex gap-x-stacked-gap">
            <div className="flex min-w-0 shrink-0 grow basis-stacked-name flex-col">{name}</div>
            <div className="min-w-0 max-w-stacked-fact flex-initial text-right">{status}</div>
          </div>
          <div className="flex gap-x-stacked-gap">
            <div className="flex min-w-0 flex-1 flex-col">{under}</div>
            {dayText && (
              <div data-slot="stacked-day" className="flex h-stacked-second max-w-stacked-fact shrink-0 text-caption text-muted-foreground leading-(--spacing-stacked-second)">
                <span className="min-w-0 truncate">{day.label}</span>
                <span className="shrink-0 whitespace-pre tabular-nums"> {dayText}</span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div data-slot="stacked-name" className="flex min-w-0 shrink-0 grow basis-stacked-name flex-col">
            {name}
            {under}
          </div>
          {status && <div className="flex min-w-0 max-w-stacked-fact flex-initial flex-col self-center text-right">{status}</div>}
        </>
      )}
    </li>
  );
}) as <Row>(props: StackedRowProps<Row>) => ReactNode;

function StackedLoading({ boxed, led }: { boxed: boolean; led: boolean }) {
  return (
    <ul role="status" aria-label={copy.common.loadingLabel} data-slot="stacked-loading">
      {loadingRows.map((row) => (
        <li key={row} aria-hidden className={stackedRow}>
          {(boxed || led) && (
            <div className="flex h-stacked-line shrink-0 items-center">
              {boxed && <Checkbox disabled />}
              {led && <span data-row-lead className={leadSlot} />}
            </div>
          )}
          <SkeletonLines stacked className="flex-auto" />
        </li>
      ))}
    </ul>
  );
}

function StackedRows<Row extends RowData>({ groups, primary, columns, rowId, rowLink, groupedBy, days, selection, bar, windowed = true, lead, done }: RowsProps<Row>) {
  const parts = useMemo(() => {
    const others = columns.filter((column) => column !== primary && column.stacked !== false);
    const flagged = others.filter((column) => column.fact);
    const [subtitle, fact, fact2] = (flagged.length ? [others.find((column) => !column.fact), ...flagged] : others.slice(0, stackedSecondary)).map((column) =>
      column?.id === groupedBy ? undefined : column,
    );
    const shown = new Set([subtitle, fact, fact2].map((column) => column?.id));
    return { primary, subtitle, fact, fact2, day: days?.find((day) => !shown.has(day.id)) };
  }, [columns, primary, groupedBy, days]);
  const openRow = useOpenRow(rowLink);
  const picking = selection?.picking;
  const boxed = selection !== undefined && (selection.active || (lead === undefined && !selection.touch));
  const id = useId();
  const { items, firsts, options, onFocus } = useTableWindow<Row, Window>(groups, rowId, [parts.subtitle, parts.fact, parts.fact2, parts.day].map((part) => (part ? 1 : 0)).join(""), windowed);
  const top = useRef<HTMLDivElement>(null);
  const offset = useListTop(top, window, [groups, primary, columns, rowId, rowLink, groupedBy, days, selection, bar, windowed, lead, done]);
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
                <GroupBand ref={virtualizer.measureElement} data-index={bandItem.index} data-kind="band" className="px-edge">
                  <GroupName id={`${id}${index}`} label={group.label ?? ""} count={countOf(group)} color={group.color} />
                </GroupBand>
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
                      lead={lead}
                      done={done?.(item.row) ?? false}
                      boxed={boxed}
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
