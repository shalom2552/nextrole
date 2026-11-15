import type { DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import type { EntityType, FieldDefinition } from "@jobtracker/shared";
import { ChevronRightIcon, Columns3Icon, LockIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { ruledRow, SortableRows, useSortableRow } from "../components/SortableRows";
import { type CustomFieldListing, useCustomFields, useReorderCustomFields } from "./api";
import { useListTitle } from "../option-lists/api";
import { NewFieldSheet } from "./NewFieldSheet";
import { builtInKindText, customKindText } from "./kind-labels";

export type OpenedField = FieldDefinition | CustomFieldListing;

const messageOf = (failure: unknown) => (failure instanceof Error ? failure.message : "Couldn't save.");

const grid =
  "grid grid-cols-[auto_minmax(0,1fr)_minmax(0,auto)_auto_auto] gap-x-option-columns md:grid-cols-[auto_minmax(0,1fr)_minmax(0,auto)_auto_auto_auto]";
const row = cn(ruledRow, "relative max-md:min-h-picker-item-phone");
const open = "min-w-0 truncate text-left text-body outline-none after:absolute after:inset-0 focus-visible:after:rounded-control focus-visible:after:ring-3 focus-visible:after:ring-ring/50";
const kindText = "min-w-0 max-w-28 truncate md:max-w-none text-field-label text-muted-foreground";

// Every field of a record type in record order: built-in ones first, locked, then the custom ones, which reorder.
export function FieldRows({ type, onOpen }: { type: EntityType; onOpen: (field: OpenedField) => void }) {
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
      return messageOf(failure);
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
    <div className="flex flex-col">
      <div className={grid}>
        <ul className="col-span-full grid grid-cols-subgrid">
          {type.fields.map((field) => (
            <li key={field.key} className={row}>
              <BuiltInMark />
              <button type="button" className={open} onClick={() => onOpen(field)}>
                {field.label}
              </button>
              <span className={kindText}>{builtInKindText(field)}</span>
              <span aria-hidden className="max-md:hidden" />
              <span aria-hidden />
              <ChevronRightIcon aria-hidden className="size-icon text-faint" />
            </li>
          ))}
        </ul>
        {list.isPending ? (
          <Skeleton className="col-span-full h-option-row" />
        ) : list.isError ? (
          <div className="col-span-full">
            <p role="alert" className="flex items-center justify-between gap-icon-label px-option-row-x py-option-add-y text-body text-destructive">
              {list.error.message}
              <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
                Retry
              </Button>
            </p>
          </div>
        ) : (
          <SortableRows ids={custom.map((field) => field.id)} onMove={move}>
            {custom.map((field) => (
              <CustomRow key={field.id} field={field} onOpen={onOpen} />
            ))}
          </SortableRows>
        )}
      </div>
      <div className="py-option-add-y pr-option-row-x pl-option-add-x">
        <Button variant="ghost" size="sm" onClick={() => setAdding(true)}>
          <PlusIcon data-icon="inline-start" />
          Add field
        </Button>
      </div>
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
        <p role="alert" className="px-option-row-x pb-option-add-y text-body text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function BuiltInMark() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label="Built-in" className="relative z-10 grid size-8 cursor-default place-items-center text-faint outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <LockIcon className="size-icon" />
        </button>
      </TooltipTrigger>
      <TooltipContent>Built-in field</TooltipContent>
    </Tooltip>
  );
}

function ShownInTable() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="img" aria-label="Shown in table" className="relative z-10 grid size-8 place-items-center text-faint">
          <Columns3Icon className="size-icon" />
        </span>
      </TooltipTrigger>
      <TooltipContent>Shown in table</TooltipContent>
    </Tooltip>
  );
}

function CustomRow({ field, onOpen }: { field: CustomFieldListing; onOpen: (field: OpenedField) => void }) {
  const { rowProps, isDragging, handle } = useSortableRow(field.id, field.label);
  const listTitle = useListTitle();
  return (
    <li {...rowProps} data-row className={cn(row, "bg-card", isDragging && "z-10 rounded-control shadow-md")}>
      <span className="relative z-10">{handle}</span>
      <button type="button" className={open} onClick={() => onOpen(field)}>
        {field.label}
      </button>
      <span className={kindText}>{customKindText(field, listTitle)}</span>
      <span className="whitespace-nowrap text-field-label text-muted-foreground max-md:hidden">{field.filled} filled</span>
      {field.showInTable ? <ShownInTable /> : <span aria-hidden />}
      <ChevronRightIcon aria-hidden className="size-icon text-faint" />
    </li>
  );
}
