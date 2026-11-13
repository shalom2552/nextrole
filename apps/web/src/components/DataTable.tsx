import { type ColumnDef, type RowData, tableFeatures, useTable } from "@tanstack/react-table";
import { Link, useNavigate } from "@tanstack/react-router";
import { type MouseEvent, type ReactNode, useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useBelow } from "../hooks/use-below";

export interface DataTableColumn<Row> {
  id: string;
  header: string;
  // The narrowest the column gets, in pixels. Columns share the table's width in proportion to it, so the table
  // fills its space; it scrolls sideways only when the space is narrower than every minimum together.
  minWidth: number;
  // The row's name: a real link to the row, and each row's title below `md`.
  primary?: boolean;
  // Below `md`, shown at the right of the row. Without any, the first columns after the title are used.
  fact?: boolean;
  // `plain` is set for the right-hand facts of a phone row, where option values show as plain text.
  cell: (row: Row, plain?: boolean) => ReactNode;
}

export interface DataTableProps<Row> {
  rows: readonly Row[];
  columns: readonly DataTableColumn<Row>[];
  rowId: (row: Row) => string;
  rowLink: (row: Row) => string;
  loading: boolean;
  error: string | null;
  emptyMessage: string;
  // Above the rows: the list toolkit (search, sort, filter, views).
  toolbar?: ReactNode;
}

// Every cell is one line of one height, whatever it holds (text, badges, nothing), so every row matches.
const line = "h-line truncate leading-(--spacing-line)";

// Columns besides the primary one shown with each row's title below `md`.
const stackedSecondary = 3;

const stackedLine = "h-stacked-line truncate leading-(--spacing-stacked-line)";

// Registered once: the list toolkit adds sorting, filtering and grouping here.
const features = tableFeatures({});

// Rows of records, one line each, edge to edge in the page with a rule between rows: a table from `md`, a stacked list
// below. A click anywhere on a row opens it. Cells never wrap; content that does not fit truncates (text) or collapses
// (OverflowList). It brings its own side padding, so it sits in a page section without any.
export function DataTable<Row extends RowData>({ rows, columns, rowId, rowLink, loading, error, emptyMessage, toolbar }: DataTableProps<Row>) {
  const stacked = useBelow("md");
  const primary = columns.find((column) => column.primary) ?? columns[0];
  const rowsProps = { rows, primary, columns, rowId, rowLink };

  return (
    <div className="flex flex-col">
      {toolbar && <div className="border-b px-page py-rows">{toolbar}</div>}
      <div>
        {loading ? (
          <div role="status" aria-label="Loading" className="flex flex-col gap-rows px-page py-rows">
            <Skeleton className="h-loading-row w-full" />
            <Skeleton className="h-loading-row w-full" />
            <Skeleton className="h-loading-row w-full" />
          </div>
        ) : error ? (
          <p className="px-page py-message-y text-center text-body text-destructive">{error}</p>
        ) : rows.length === 0 ? (
          <p className="px-page py-message-y text-center text-body text-muted-foreground">{emptyMessage}</p>
        ) : stacked ? (
          <StackedRows {...rowsProps} />
        ) : (
          <TableRows {...rowsProps} />
        )}
      </div>
    </div>
  );
}

// Clicks on a row that land on nothing of their own (a link, a button) open the row; with Ctrl, Cmd, Shift or the
// middle button, in a new tab, as a link would. A click that ends a text selection does nothing.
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
  rows: readonly Row[];
  primary: DataTableColumn<Row> | undefined;
  columns: readonly DataTableColumn<Row>[];
  rowId: (row: Row) => string;
  rowLink: (row: Row) => string;
}

const cellPadding = "px-cell-x first:pl-page last:pr-page";

function TableRows<Row extends RowData>({ rows, primary, columns, rowId, rowLink }: RowsProps<Row>) {
  const definitions = useMemo<ColumnDef<typeof features, Row>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        header: column.header,
        cell: ({ row }) =>
          column === primary ? (
            <Link to={rowLink(row.original)} className="block truncate text-row-title leading-(--spacing-line) underline-offset-4 hover:underline">
              {column.cell(row.original)}
            </Link>
          ) : (
            column.cell(row.original)
          ),
      })),
    [columns, primary, rowLink],
  );
  const data = useMemo(() => [...rows], [rows]);
  const table = useTable({ features, columns: definitions, data, getRowId: rowId });
  const openRow = useOpenRow(rowLink);
  const minWidth = columns.reduce((sum, column) => sum + column.minWidth, 0);

  return (
    // Fixed layout with each column's share as a percentage: widths come from the columns, never the content.
    <Table className="table-fixed" style={{ minWidth }}>
      <colgroup>
        {columns.map((column) => (
          <col key={column.id} style={{ width: `${(column.minWidth / minWidth) * 100}%` }} />
        ))}
      </colgroup>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="hover:bg-transparent">
            {group.headers.map((header) => (
              <TableHead key={header.id} className={cn("h-table-head truncate text-field-label text-faint", cellPadding)}>
                <table.FlexRender header={header} />
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id} className="h-table-row cursor-pointer" {...openRow(row.original)}>
            {row.getAllCells().map((cell) => (
              <TableCell key={cell.id} className={cn("py-0 text-body", cellPadding)}>
                <div className={line}>
                  <table.FlexRender cell={cell} />
                </div>
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

// Below `md`: the title with the first other column under it, the next two at the right, as a phone list reads.
function StackedRows<Row extends RowData>({ rows, primary, columns, rowId, rowLink }: RowsProps<Row>) {
  const others = columns.filter((column) => column !== primary);
  const flagged = others.filter((column) => column.fact);
  const [subtitle, fact, fact2] = flagged.length
    ? [others.find((column) => !column.fact), ...flagged]
    : others.slice(0, stackedSecondary);
  const openRow = useOpenRow(rowLink);

  return (
    <ul className="divide-y border-b">
      {rows.map((row) => (
        <li
          key={rowId(row)}
          className="grid cursor-pointer grid-cols-[minmax(0,1fr)_var(--spacing-fact)] items-center gap-x-stacked-gap px-page py-stacked-y transition-colors hover:bg-muted/50"
          {...openRow(row)}
        >
          <div className="flex min-w-0 flex-col">
            <Link to={rowLink(row)} className={cn("text-row-title", stackedLine)}>
              {primary?.cell(row)}
            </Link>
            {subtitle && <div className={cn("text-caption text-muted-foreground", stackedLine)}>{subtitle.cell(row)}</div>}
          </div>
          {fact && (
            <div className="flex min-w-0 flex-col text-right text-caption text-muted-foreground">
              <div className={stackedLine}>{fact.cell(row, true)}</div>
              {fact2 && <div className={stackedLine}>{fact2.cell(row, true)}</div>}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
