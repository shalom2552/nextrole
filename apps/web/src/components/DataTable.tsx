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
  cell: (row: Row) => ReactNode;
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
const line = "h-6 truncate leading-6";

// Columns besides the primary one shown under each row's title below `md`.
const stackedSecondary = 2;

// Registered once: the list toolkit adds sorting, filtering and grouping here.
const features = tableFeatures({});

// Rows of records, one line each, in a bordered frame: a table from `md`, a stacked list below. A click anywhere on
// a row opens it. Cells never wrap; content that does not fit truncates (text) or collapses (OverflowList).
export function DataTable<Row extends RowData>({ rows, columns, rowId, rowLink, loading, error, emptyMessage, toolbar }: DataTableProps<Row>) {
  const stacked = useBelow("md");
  const primary = columns.find((column) => column.primary) ?? columns[0];
  const rowsProps = { rows, primary, columns, rowId, rowLink };

  return (
    <div className="flex flex-col gap-4">
      {toolbar}
      <div className="overflow-hidden rounded-lg border">
        {loading ? (
          <div role="status" aria-label="Loading" className="flex flex-col gap-2 p-3">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : error ? (
          <p className="px-4 py-10 text-center text-sm text-destructive">{error}</p>
        ) : rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">{emptyMessage}</p>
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

const cellPadding = "px-3 first:pl-4 last:pr-4";

function TableRows<Row extends RowData>({ rows, primary, columns, rowId, rowLink }: RowsProps<Row>) {
  const definitions = useMemo<ColumnDef<typeof features, Row>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        header: column.header,
        cell: ({ row }) =>
          column === primary ? (
            <Link to={rowLink(row.original)} className="block truncate font-medium underline-offset-4 hover:underline">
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
      <TableHeader className="bg-muted/40">
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="hover:bg-transparent">
            {group.headers.map((header) => (
              <TableHead key={header.id} className={`truncate text-muted-foreground ${cellPadding}`}>
                <table.FlexRender header={header} />
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id} className="cursor-pointer" {...openRow(row.original)}>
            {row.getAllCells().map((cell) => (
              <TableCell key={cell.id} className={cellPadding}>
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

function StackedRows<Row extends RowData>({ rows, primary, columns, rowId, rowLink }: RowsProps<Row>) {
  const secondary = columns.filter((column) => column !== primary).slice(0, stackedSecondary);
  const openRow = useOpenRow(rowLink);

  return (
    <ul className="divide-y">
      {rows.map((row) => (
        <li key={rowId(row)} className="flex cursor-pointer flex-col gap-1 px-4 py-2.5 transition-colors hover:bg-muted/50" {...openRow(row)}>
          <Link to={rowLink(row)} className={cn(line, "font-medium")}>
            {primary?.cell(row)}
          </Link>
          {secondary.length > 0 && (
            <div
              className="grid h-6 gap-3 text-sm text-muted-foreground"
              style={{ gridTemplateColumns: `repeat(${secondary.length}, minmax(0, 1fr))` }}
            >
              {secondary.map((column) => (
                <div key={column.id} className={line}>
                  {column.cell(row)}
                </div>
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
