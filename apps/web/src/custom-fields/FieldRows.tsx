import type { DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { copy, type CustomFieldDefinition, type EntityType, type FieldDefinition, managedFields } from "@nextrole/shared";
import { ChevronRightIcon, GalleryVerticalEndIcon, LockIcon } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { IconMark } from "../components/IconMark";
import { CardFootRow } from "../components/CardRow";
import { focusLost } from "@/lib/focus-lost";
import { cn } from "@/lib/utils";
import { ruledRow, SortableRows, useSortableRow } from "../components/SortableRows";
import { useCustomFields, useFieldsOnCards, useFilledCounts, useReorderCustomFields } from "./api";
import { useListTitle } from "../option-lists/api";
import { NewFieldSheet } from "./NewFieldSheet";
import { builtInKindText, customKindText } from "./kind-labels";
import { errorMessage } from "../api/client";
import { listPart } from "../entities/fields/list-parts";
import { ErrorText } from "../components/ErrorText";
import { Loaded, LoadError, LoadingBlock } from "../components/LoadError";
import { loadFailure } from "../api/query-client";
import { viewTypeIcons } from "../lists/ViewTypeSwitch";

export type OpenedField = FieldDefinition | CustomFieldDefinition;

const grid = "grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-option-columns md:grid-cols-[auto_minmax(0,2fr)_minmax(0,2fr)_minmax(0,1fr)_auto_auto_auto]";
const row = cn(ruledRow, "rule-start-led pr-card relative max-md:min-h-linked-row-min max-md:py-0 transition-colors hover:bg-row-hover has-[>button:active]:bg-muted aria-[current=true]:bg-muted");
const open = "grid grid-cols-subgrid items-center text-start outline-none after:absolute after:inset-0";
const kindText = "min-w-0 truncate text-help text-muted-foreground";
const handBackWait = 1000;

export function FieldRows({ type, selected, onOpen }: { type: EntityType; selected?: string; onOpen: (field: OpenedField) => void }) {
  const list = useCustomFields(type);
  const counts = useFilledCounts(type);
  const countsFailure = list.data === undefined ? null : loadFailure(counts);
  const reorder = useReorderCustomFields(type);
  const onCards = useFieldsOnCards(type).byDefault;
  const [order, setOrder] = useState<string[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const shown = useRef({ slug: type.slug, ids: [] as string[] });

  const saved = (list.data ?? []).toSorted((a, b) => a.position - b.position);
  const custom = order ? order.flatMap((id) => saved.filter((field) => field.id === id)) : saved;
  const ids = custom.map((field) => field.id).join(" ");

  useEffect(() => {
    const was = shown.current;
    const now = ids === "" ? [] : ids.split(" ");
    shown.current = { slug: type.slug, ids: now };
    const gone = was.slug === type.slug ? was.ids.findIndex((id) => !now.includes(id)) : -1;
    if (gone < 0) return;
    const place = () => {
      const rows = root.current?.querySelectorAll<HTMLElement>("li > button") ?? [];
      rows[Math.min(managedFields(type).length + gone, rows.length - 1)]?.focus({ preventScroll: true });
    };
    if (focusLost()) {
      place();
      return;
    }
    if (!document.activeElement?.closest("[role=dialog]")) return;
    const later = (event: FocusEvent) => {
      if (focusLost(event.target)) place();
    };
    document.addEventListener("focusin", later, { once: true });
    const timer = setTimeout(() => document.removeEventListener("focusin", later), handBackWait);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("focusin", later);
    };
  }, [ids, type]);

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
      <div ref={root} className={grid}>
        <ul className="col-span-full grid grid-cols-subgrid">
          {managedFields(type).map((field) => (
            <li key={field.key} aria-current={field.key === selected || undefined} className={row}>
              <OpenButton
                label={field.label}
                kind={builtInKindText(field)}
                mark={<IconMark label={copy.fields.sheet.builtInLabel} tip={copy.fields.sheet.builtInField} icon={LockIcon} className="relative z-10 size-option-handle" />}
                onClick={() => onOpen(field)}
              >
                {blank}
                {listPart(field) ? shownInTable : blank}
                {onCards.has(field.key) ? shownOnCards : blank}
              </OpenButton>
            </li>
          ))}
        </ul>
        <Loaded query={list} title={copy.fields.rows.loadError} loading={<LoadingBlock size="row" className="col-span-full h-option-row" />} className="col-span-full">
          {() => (
            <SortableRows ids={custom.map((field) => field.id)} onMove={move}>
              {custom.map((field) => (
                <CustomRow key={field.id} field={field} filled={counts.data?.[field.id]} onCards={onCards.has(field.id)} selected={field.id === selected} onOpen={onOpen} />
              ))}
            </SortableRows>
          )}
        </Loaded>
      </div>
      {countsFailure && <LoadError inline title={copy.fields.rows.countsLoadError} error={countsFailure} onRetry={() => void counts.refetch()} className="px-card pb-option-add-y" />}
      <CardFootRow label={copy.fields.rows.newLabel} onClick={() => setAdding(true)} />
      <NewFieldSheet
        type={type}
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={(field) => {
          setAdding(false);
          onOpen(field);
        }}
      />
      {error && <ErrorText className="px-card pb-option-add-y">{error}</ErrorText>}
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
      {mark && (
        <span id={`${id}-mark`} className="contents">
          {mark}
        </span>
      )}
      <span className="flex min-w-0 flex-col md:contents">
        <span id={`${id}-label`} className="min-w-0 truncate text-body">
          {label}
        </span>
        <span id={`${id}-kind`} className={kindText}>
          {kind}
        </span>
      </span>
      <span id={`${id}-details`} className="contents">
        {children}
      </span>
      <ChevronRightIcon aria-hidden className="size-icon text-faint" />
    </button>
  );
}

const blank = <span aria-hidden className="max-md:hidden" />;
const markClass = "relative z-10 size-option-handle max-md:hidden";
const shownInTable = <IconMark label={copy.fields.rows.shownInTable} icon={viewTypeIcons.table} className={markClass} />;
const shownOnCards = <IconMark label={copy.fields.rows.shownOnCards} icon={GalleryVerticalEndIcon} className={markClass} />;

function CustomRow({
  field,
  filled,
  onCards,
  selected,
  onOpen,
}: {
  field: CustomFieldDefinition;
  filled: number | undefined;
  onCards: boolean;
  selected: boolean;
  onOpen: (field: OpenedField) => void;
}) {
  const { rowProps, isDragging, handle } = useSortableRow(field.id, field.label);
  const listTitle = useListTitle();
  return (
    <li {...rowProps} data-row aria-current={selected || undefined} className={cn(row, "bg-card", isDragging && "z-10 rounded-control shadow-md")}>
      <span className="relative z-10">{handle}</span>
      <OpenButton label={field.label} kind={customKindText(field, listTitle)} onClick={() => onOpen(field)}>
        <span className="min-w-0 truncate text-help text-muted-foreground tabular-nums max-md:hidden">{filled !== undefined && copy.fields.sheet.filled(filled)}</span>
        {field.showInTable ? shownInTable : blank}
        {onCards ? shownOnCards : blank}
      </OpenButton>
    </li>
  );
}
