import type { DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import type { EntityType, FieldDefinition } from "@jobtracker/shared";
import { ChevronRightIcon, Columns3Icon, LockIcon, type LucideIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { AddRow, RowsCard } from "../components/RowsCard";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { ruledRow, SortableRows, useSortableRow } from "../components/SortableRows";
import { type CustomFieldListing, useCustomFields, useReorderCustomFields } from "./api";
import { useListTitle } from "../option-lists/api";
import { NewFieldSheet } from "./NewFieldSheet";
import { builtInKindText, customKindText } from "./kind-labels";
import { errorMessage } from "../api/client";
import { webKindPart } from "../entities/fields/kinds";
import { ErrorText } from "../components/ErrorText";
import { LoadError } from "../components/LoadError";

export type OpenedField = FieldDefinition | CustomFieldListing;


const grid =
  "grid grid-cols-[auto_fit-content(60%)_minmax(0,1fr)_auto] gap-x-option-columns md:grid-cols-[auto_minmax(0,1fr)_minmax(0,auto)_auto_auto_auto]";
const row = cn(ruledRow, "relative max-md:min-h-picker-item-phone aria-[current=true]:bg-muted");
// The open button spans the row's columns so its marks, which sit above the overlay for their tooltips, still open the row.
const open = "grid grid-cols-subgrid items-center text-left outline-none after:absolute after:inset-0 focus-visible:after:rounded-control focus-visible:after:ring-3 focus-visible:after:ring-ring/50";
const kindText = "min-w-0 truncate text-field-label text-muted-foreground";

// Every field of a record type in record order: built-in ones first, locked, then the custom ones, which reorder.
export function FieldRows({ type, selected, onOpen }: { type: EntityType; selected?: string; onOpen: (field: OpenedField) => void }) {
  const list = useCustomFields(type);
  const reorder = useReorderCustomFields(type);
  const [order, setOrder] = useState<string[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saved = (list.data ?? []).toSorted((a, b) => a.position - b.position);
  const custom = order ? order.flatMap((id) => saved.filter((field) => field.id === id)) : saved;

  async function attempt(send: () => Promise<unknown>): Promise<string | null> {
    setError(null);
    try {
      await send();
      return null;
    } catch (failure) {
      return errorMessage(failure);
    }
  }

  async function move({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const ids = arrayMove(
      custom.map((field) => field.id),
      custom.findIndex((field) => field.id === active.id),
      custom.findIndex((field) => field.id === over.id),
    );
    setOrder(ids);
    const failure = await attempt(() => reorder.mutateAsync(ids));
    setOrder(null);
    if (failure) setError(failure);
  }

  return (
    <RowsCard>
      <div className={grid}>
        <ul className="col-span-full grid grid-cols-subgrid">
          {type.fields.map((field) => (
            <li key={field.key} aria-current={field.key === selected || undefined} className={row}>
              <OpenButton label={field.label} mark={<Mark label="Built-in" tip="Built-in field" icon={LockIcon} />} onClick={() => onOpen(field)}>
                <span className={kindText}>{builtInKindText(field)}</span>
                <span aria-hidden className="max-md:hidden" />
                {webKindPart(field).list ? shownInTable : <span aria-hidden className="max-md:hidden" />}
              </OpenButton>
            </li>
          ))}
        </ul>
        {list.isPending ? (
          <Skeleton className="col-span-full h-option-row" />
        ) : list.isError ? (
          <div className="col-span-full">
            <LoadError title="Couldn't load fields" error={list.error.message} onRetry={() => void list.refetch()} />
          </div>
        ) : (
          <SortableRows ids={custom.map((field) => field.id)} onMove={move}>
            {custom.map((field) => (
              <CustomRow key={field.id} field={field} selected={field.id === selected} onOpen={onOpen} />
            ))}
          </SortableRows>
        )}
      </div>
      <AddRow label="Add field" onClick={() => setAdding(true)} className="gap-option-columns pr-option-row-end pl-option-row-x" iconClassName="size-option-handle" />
      <NewFieldSheet
        type={type}
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={(field) => {
          setAdding(false);
          onOpen(field);
        }}
      />
      {error && (
        <ErrorText className="px-option-row-x pb-option-add-y">{error}</ErrorText>
      )}
    </RowsCard>
  );
}

function OpenButton({ label, mark, onClick, children }: { label: string; mark?: ReactNode; onClick: () => void; children: ReactNode }) {
  const id = useId();
  return (
    <button
      type="button"
      aria-labelledby={`${id}-label`}
      aria-describedby={mark ? `${id}-mark ${id}-details` : `${id}-details`}
      className={cn(open, mark ? "col-span-full" : "col-[2/-1]")}
      onClick={onClick}
    >
      {mark && <span id={`${id}-mark`} className="contents">{mark}</span>}
      <span id={`${id}-label`} className="min-w-0 truncate text-body">{label}</span>
      <span id={`${id}-details`} className="contents">{children}</span>
      <ChevronRightIcon aria-hidden className="size-icon text-faint" />
    </button>
  );
}

function Mark({ label, tip, icon: Icon, className }: { label: string; tip: string; icon: LucideIcon; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="img" aria-label={label} className={cn("relative z-10 grid size-option-handle place-items-center text-faint", className)}>
          <Icon className="size-icon" />
        </span>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}

const shownInTable = <Mark label="Shown in table" tip="Shown in table" icon={Columns3Icon} className="max-md:hidden" />;

function CustomRow({ field, selected, onOpen }: { field: CustomFieldListing; selected: boolean; onOpen: (field: OpenedField) => void }) {
  const { rowProps, isDragging, handle } = useSortableRow(field.id, field.label);
  const listTitle = useListTitle();
  return (
    <li {...rowProps} data-row aria-current={selected || undefined} className={cn(row, "bg-card", isDragging && "z-10 rounded-control shadow-md")}>
      <span className="relative z-10">{handle}</span>
      <OpenButton label={field.label} onClick={() => onOpen(field)}>
        <span className={kindText}>{customKindText(field, listTitle)}</span>
        <span className="whitespace-nowrap text-field-label text-muted-foreground max-md:hidden">{field.filled} filled</span>
        {field.showInTable ? shownInTable : <span aria-hidden className="max-md:hidden" />}
      </OpenButton>
    </li>
  );
}
