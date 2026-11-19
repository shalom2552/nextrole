import type { DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { copy, type EntityType, type FieldDefinition } from "@nextrole/shared";
import { ChevronRightIcon, Columns3Icon, LockIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { IconMark } from "../components/IconMark";
import { AddRow } from "../components/CardRow";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ruledRow, SortableRows, useSortableRow } from "../components/SortableRows";
import { type CustomFieldListing, useCustomFields, useReorderCustomFields } from "./api";
import { useListTitle } from "../option-lists/api";
import { NewFieldSheet } from "./NewFieldSheet";
import { builtInKindText, customKindText } from "./kind-labels";
import { errorMessage } from "../api/client";
import { listPart } from "../entities/fields/list-parts";
import { ErrorText } from "../components/ErrorText";
import { Loaded } from "../components/LoadError";

export type OpenedField = FieldDefinition | CustomFieldListing;


// On a phone the type goes under the name, since a column beside it left the type a few letters wide, in a row as tall as
// every two-line row there. From `md` the
// name, type and count columns share the room in fixed parts, so no column moves with what another holds (a long type,
// another record type's fields).
const grid =
  "grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-option-columns md:grid-cols-[auto_minmax(0,2fr)_minmax(0,2fr)_minmax(0,1fr)_auto_auto]";
// Ends on a chevron, a plain icon, so the card's own inset puts it on the same edge as text. Pointed at or pressed it
// fills, as every row does; a press on its move handle is a drag, not a press of the row.
const row = cn(ruledRow, "pr-card relative max-md:min-h-linked-row-min max-md:py-0 transition-colors hover:bg-row-hover has-[>button:active]:bg-muted aria-[current=true]:bg-muted");
// The open button spans the row's columns so its marks, which sit above the overlay for their tooltips, still open the row.
const open = "grid grid-cols-subgrid items-center text-left outline-none after:absolute after:inset-0";
const kindText = "min-w-0 truncate text-help text-muted-foreground";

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
    <>
      <div className={grid}>
        <ul className="col-span-full grid grid-cols-subgrid">
          {type.fields.map((field) => (
            <li key={field.key} aria-current={field.key === selected || undefined} className={row}>
              <OpenButton label={field.label} kind={builtInKindText(field)} mark={<IconMark label={copy.fields.sheet.builtInLabel} tip={copy.fields.sheet.builtInField} icon={LockIcon} className="relative z-10 size-option-handle" />} onClick={() => onOpen(field)}>
                <span aria-hidden className="max-md:hidden" />
                {listPart(field) ? shownInTable : <span aria-hidden className="max-md:hidden" />}
              </OpenButton>
            </li>
          ))}
        </ul>
        <Loaded query={list} title={copy.fields.rows.loadError} loading={<Skeleton className="col-span-full h-option-row" />} className="col-span-full">
          {() => (
            <SortableRows ids={custom.map((field) => field.id)} onMove={move}>
              {custom.map((field) => (
                <CustomRow key={field.id} field={field} selected={field.id === selected} onOpen={onOpen} />
              ))}
            </SortableRows>
          )}
        </Loaded>
      </div>
      <AddRow label={copy.fields.rows.newLabel} onClick={() => setAdding(true)} />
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
        <ErrorText className="px-card pb-option-add-y">{error}</ErrorText>
      )}
    </>
  );
}

function OpenButton({ label, kind, mark, onClick, children }: { label: string; kind: string; mark?: ReactNode; onClick: () => void; children: ReactNode }) {
  const id = useId();
  return (
    <button
      type="button"
      aria-labelledby={`${id}-label`}
      aria-describedby={mark ? `${id}-mark ${id}-kind ${id}-details` : `${id}-kind ${id}-details`}
      className={cn(open, mark ? "col-span-full" : "col-[2/-1]")}
      onClick={onClick}
    >
      {mark && <span id={`${id}-mark`} className="contents">{mark}</span>}
      <span className="flex min-w-0 flex-col md:contents">
        <span id={`${id}-label`} className="min-w-0 truncate text-body">{label}</span>
        <span id={`${id}-kind`} className={kindText}>{kind}</span>
      </span>
      <span id={`${id}-details`} className="contents">{children}</span>
      <ChevronRightIcon aria-hidden className="size-icon text-faint" />
    </button>
  );
}

const shownInTable = <IconMark label={copy.fields.rows.shownInTable} icon={Columns3Icon} className="relative z-10 size-option-handle max-md:hidden" />;

function CustomRow({ field, selected, onOpen }: { field: CustomFieldListing; selected: boolean; onOpen: (field: OpenedField) => void }) {
  const { rowProps, isDragging, handle } = useSortableRow(field.id, field.label);
  const listTitle = useListTitle();
  return (
    <li {...rowProps} data-row aria-current={selected || undefined} className={cn(row, "bg-card", isDragging && "z-10 rounded-control shadow-md")}>
      <span className="relative z-10">{handle}</span>
      <OpenButton label={field.label} kind={customKindText(field, listTitle)} onClick={() => onOpen(field)}>
        <span className="min-w-0 truncate text-help text-muted-foreground tabular-nums max-md:hidden">{field.filled} {copy.fields.sheet.filled}</span>
        {field.showInTable ? shownInTable : <span aria-hidden className="max-md:hidden" />}
      </OpenButton>
    </li>
  );
}
