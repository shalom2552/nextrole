import type { ListGroup, ListSort, SortDirection } from "@jobtracker/shared";
import { type ColumnDef, type RowData, tableFeatures, useTable } from "@tanstack/react-table";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowDownIcon, ArrowUpIcon, type LucideIcon } from "lucide-react";
import { type MouseEvent, type ReactNode, useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useBelow } from "../hooks/use-below";
import type { LoadingQuery } from "../api/query-client";
import { Loaded } from "./LoadError";

export interface DataTableColumn<Row> {
  id: string;
  header: string;
  minWidth: number;
  primary?: boolean;
  fact?: boolean;
  sortable?: boolean;
  cell: (row: Row, plain?: boolean) => ReactNode;
}

// The header's arrow and the Sort menu's direction share these, so the two never disagree.
export const sortDirectionFaces: Record<SortDirection, { word: "ascending" | "descending"; label: string; icon: LucideIcon }> = {
  asc: { word: "ascending", label: "Ascending", icon: ArrowUpIcon },
  desc: { word: "descending", label: "Descending", icon: ArrowDownIcon },
};

export interface DataTableProps<Row> {
  groups: LoadingQuery<readonly ListGroup<Row>[]>;
  columns: readonly DataTableColumn<Row>[];
  rowId: (row: Row) => string;
  rowLink: (row: Row) => string;
  errorTitle: string;
  empty: ReactNode;
  toolbar?: ReactNode;
  sort?: ListSort;
  onSort?: (column: string) => void;
}

const line = "h-line truncate leading-(--spacing-line)";

const stackedSecondary = 3;

const stackedLine = "h-stacked-line truncate leading-(--spacing-stacked-line)";

// Registered once: the list toolkit adds sorting, filtering and grouping here.
const features = tableFeatures({});

export function DataTable<Row extends RowData>({ groups, columns, rowId, rowLink, errorTitle, empty, toolbar, sort, onSort }: DataTableProps<Row>) {
  const stacked = useBelow("md");
  const primary = columns.find((column) => column.primary) ?? columns[0];

  return (
    <div className="flex flex-col">
      {toolbar && <div className="border-b px-page">{toolbar}</div>}
      <div>
        <Loaded
          query={groups}
          title={errorTitle}
          loading={
            <div role="status" aria-label="Loading" className="flex flex-col gap-rows px-page py-rows">
              <Skeleton className="h-loading-row w-full" />
              <Skeleton className="h-loading-row w-full" />
              <Skeleton className="h-loading-row w-full" />
            </div>
          }
        >
          {(groups) => {
            const rowsProps = { groups, primary, columns, rowId, rowLink };
            const none = groups.every((group) => group.rows.length === 0);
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
  groups: readonly ListGroup<Row>[];
  primary: DataTableColumn<Row> | undefined;
  columns: readonly DataTableColumn<Row>[];
  rowId: (row: Row) => string;
  rowLink: (row: Row) => string;
}

const cellPadding = "px-cell-x first:pl-page last:pr-page";

interface TableRowsProps<Row> extends RowsProps<Row> {
  sort: ListSort | undefined;
  onSort: ((column: string) => void) | undefined;
}

function TableRows<Row extends RowData>({ groups, primary, columns, rowId, rowLink, sort, onSort }: TableRowsProps<Row>) {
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
  const data = useMemo(() => groups.flatMap((group) => group.rows), [groups]);
  const table = useTable({ features, columns: definitions, data, getRowId: rowId });
  const tableRows = new Map(table.getRowModel().rows.map((row) => [row.id, row]));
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
            {group.headers.map((header) => {
              const column = columns.find(({ id }) => id === header.column.id);
              const sorted = column?.sortable && onSort && sort?.field === column.id ? sortDirectionFaces[sort.direction] : undefined;
              return (
                <TableHead
                  key={header.id}
                  aria-sort={sorted?.word}
                  className={cn("h-table-head truncate text-field-label text-faint", cellPadding)}
                >
                  {column?.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(column.id)}
                      className="flex w-full min-w-0 cursor-pointer items-center gap-sort-gap text-left transition-colors hover:text-foreground"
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
      {groups.map((group) => (
        <TableBody key={group.key ?? ""}>
          {group.rows.map((original) => {
            const row = tableRows.get(rowId(original));
            return (
              row && (
                <TableRow key={row.id} data-row className="h-table-row cursor-pointer" {...openRow(original)}>
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id} className={cn("py-0 text-body", cellPadding)}>
                      <div className={line}>
                        <table.FlexRender cell={cell} />
                      </div>
                    </TableCell>
                  ))}
                </TableRow>
              )
            );
          })}
        </TableBody>
      ))}
    </Table>
  );
}

function StackedRows<Row extends RowData>({ groups, primary, columns, rowId, rowLink }: RowsProps<Row>) {
  const others = columns.filter((column) => column !== primary);
  const flagged = others.filter((column) => column.fact);
  const [subtitle, fact, fact2] = flagged.length
    ? [others.find((column) => !column.fact), ...flagged]
    : others.slice(0, stackedSecondary);
  const openRow = useOpenRow(rowLink);

  return (
    <ul className="divide-y border-b">
      {groups.flatMap((group) => group.rows).map((row) => (
        // Each side is as wide as its text; when they meet, both give way in proportion, so a short name leaves a long
        // email its room and neither is cut while the row has space.
        <li
          key={rowId(row)}
          className="flex cursor-pointer items-center gap-x-stacked-gap px-page py-stacked-y transition-colors hover:bg-row-hover"
          {...openRow(row)}
        >
          <div className="flex min-w-0 flex-auto flex-col">
            <Link to={rowLink(row)} className={cn("text-row-title", stackedLine)}>
              {primary?.cell(row)}
            </Link>
            {subtitle && <div className={cn("text-caption text-muted-foreground", stackedLine)}>{subtitle.cell(row, true)}</div>}
          </div>
          {fact && (
            <div className="flex min-w-0 flex-initial flex-col text-right text-caption text-muted-foreground">
              <div className={stackedLine}>{fact.cell(row, true)}</div>
              {fact2 && <div className={stackedLine}>{fact2.cell(row, true)}</div>}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
