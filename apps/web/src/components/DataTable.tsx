import { type ColumnDef, type RowData, tableFeatures, useTable } from "@tanstack/react-table";
import { Link, useNavigate } from "@tanstack/react-router";
import { type MouseEvent, type ReactNode, useMemo } from "react";
import { TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useBelow } from "../hooks/use-below";
import { EmptyState } from "./EmptyState";

export interface DataTableColumn<Row> {
  id: string;
  header: string;
  minWidth: number;
  primary?: boolean;
  fact?: boolean;
  cell: (row: Row, plain?: boolean) => ReactNode;
}

export interface DataTableProps<Row> {
  rows: readonly Row[];
  columns: readonly DataTableColumn<Row>[];
  rowId: (row: Row) => string;
  rowLink: (row: Row) => string;
  loading: boolean;
  error: string | null;
  errorTitle: string;
  onRetry: () => void;
  empty: ReactNode;
  toolbar?: ReactNode;
}

const line = "h-line truncate leading-(--spacing-line)";

const stackedSecondary = 3;

const stackedLine = "h-stacked-line truncate leading-(--spacing-stacked-line)";

// Registered once: the list toolkit adds sorting, filtering and grouping here.
const features = tableFeatures({});

export function DataTable<Row extends RowData>({ rows, columns, rowId, rowLink, loading, error, errorTitle, onRetry, empty, toolbar }: DataTableProps<Row>) {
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
          <div role="alert">
            <EmptyState icon={TriangleAlertIcon} title={errorTitle} description={error}>
              <Button variant="outline" size="sm" onClick={onRetry}>
                Retry
              </Button>
            </EmptyState>
          </div>
        ) : rows.length === 0 ? (
          empty
        ) : stacked ? (
          <StackedRows {...rowsProps} />
        ) : (
          <TableRows {...rowsProps} />
        )}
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
          <TableRow key={row.id} data-row className="h-table-row cursor-pointer" {...openRow(row.original)}>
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
          className="grid cursor-pointer grid-cols-[minmax(0,1fr)_var(--spacing-fact)] items-center gap-x-stacked-gap px-page py-stacked-y transition-colors hover:bg-row-hover"
          {...openRow(row)}
        >
          <div className="flex min-w-0 flex-col">
            <Link to={rowLink(row)} className={cn("text-row-title", stackedLine)}>
              {primary?.cell(row)}
            </Link>
            {subtitle && <div className={cn("text-caption text-muted-foreground", stackedLine)}>{subtitle.cell(row, true)}</div>}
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
