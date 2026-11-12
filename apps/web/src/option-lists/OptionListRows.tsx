import { type OptionListDefinition, type SettingDefinition, usageText } from "@jobtracker/shared";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon, PlusIcon, Trash2Icon, Undo2Icon } from "lucide-react";
import { type ReactElement, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { controlByKind } from "../settings/controls/controls";
import type { ControlProps } from "../settings/controls/types";
import { DeleteOptionDialog } from "./DeleteOptionDialog";
import { PalettePicker } from "./PalettePicker";
import type { OptionListDraft, OptionRowDraft } from "./use-option-list-draft";

// One grid for the whole list, every row on one line (wiki/ui.md): rows share its columns through `subgrid`, so a
// column is as wide as its widest cell in any row. An extra's label and help are its column header, shown once.
// Columns: move, color, name, status (a pending delete), each extra, delete. Too narrow for all, it scrolls sideways.
function gridColumns(definition: OptionListDefinition): string {
  const extras = Object.keys(definition.extras).length;
  return ["auto", "auto", "minmax(6rem, 1fr)", "auto", ...Array(extras).fill("auto"), "auto"].join(" ");
}

const row = "col-span-full grid grid-cols-subgrid items-center";

export function OptionListRows({ draft }: { draft: OptionListDraft }) {
  const { definition, list, rows } = draft;
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const extras = Object.entries(definition.extras);
  const singular = definition.labels.singular.toLowerCase();
  const helpIdBase = useId();
  const helpId = (key: string) => `${helpIdBase}-${key}-help`;

  if (list.isPending) return <Skeleton className="h-24" />;
  if (list.isError) return <p className="text-sm text-destructive">{list.error.message}</p>;

  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-min gap-x-2 gap-y-rows" style={{ gridTemplateColumns: gridColumns(definition) }}>
        {extras.length > 0 && (
          <div className={cn(row, "text-xs text-muted-foreground")}>
            {extras.map(([key, extra], index) => (
              <ExtraHeader key={key} extra={extra} helpId={helpId(key)} column={5 + index} />
            ))}
          </div>
        )}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={draft.move}>
          <SortableContext items={rows.map((option) => option.key)} strategy={verticalListSortingStrategy}>
            <ul className={cn(row, "gap-y-rows")}>
              {rows.map((option) => (
                <OptionRow key={option.key} draft={draft} option={option} helpId={helpId} />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
        <button
          type="button"
          disabled={!list.data}
          onClick={draft.add}
          className={cn(
            row,
            "mt-rows h-8 rounded-md border border-dashed text-body text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50",
          )}
        >
          <PlusIcon className="size-4 justify-self-center" />
          <span className="col-start-3 col-end-[-1] text-left">Add {singular}</span>
        </button>
      </div>
      {draft.deleting && (
        <DeleteOptionDialog
          definition={definition}
          name={draft.deleting.row.name}
          usages={draft.deleting.usages}
          candidates={draft.candidates}
          onCancel={draft.cancelDelete}
          onConfirm={draft.confirmDelete}
        />
      )}
    </div>
  );
}

// An extra's label over its column. Its help shows on hover, focus or tap (touch has no hover), and describes the
// column's controls to screen readers.
function ExtraHeader({ extra, helpId, column }: { extra: SettingDefinition; helpId: string; column: number }) {
  const [open, setOpen] = useState(false);
  const place = { gridColumnStart: column };
  if (!extra.description) {
    return (
      <span className="justify-self-center whitespace-nowrap" style={place}>
        {extra.label}
      </span>
    );
  }
  return (
    <>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="cursor-help justify-self-center whitespace-nowrap"
            style={place}
            onClick={(event) => {
              // Keeps Radix from closing it on click, so a tap opens it.
              event.preventDefault();
              setOpen(true);
            }}
          >
            {extra.label}
          </button>
        </TooltipTrigger>
        <TooltipContent>{extra.description}</TooltipContent>
      </Tooltip>
      <span id={helpId} className="sr-only">
        {extra.description}
      </span>
    </>
  );
}

function OptionRow({ draft, option, helpId }: { draft: OptionListDraft; option: OptionRowDraft; helpId: (key: string) => string }) {
  const { definition } = draft;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: option.key });
  const label = option.name || `new ${definition.labels.singular.toLowerCase()}`;
  const dropped = Boolean(option.drop);
  const onChange = (patch: Partial<OptionRowDraft>) => draft.editRow(option.key, patch);
  const status = option.drop
    ? option.drop.replacement
      ? `Moves ${usageText(option.drop.usages)} to ${draft.nameOf(option.drop.replacement)}`
      : "Deleted on save"
    : null;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(row, "rounded-md bg-card py-0.5", isDragging && "relative z-10 shadow-md")}
    >
      <Button
        variant="ghost"
        size="icon-sm"
        className="cursor-grab touch-none text-muted-foreground"
        aria-label={`Move ${label}`}
        disabled={dropped}
        {...attributes}
        {...listeners}
      >
        <GripVerticalIcon />
      </Button>
      {definition.color === "own" ? (
        <label className="flex items-center gap-2">
          <input
            type="color"
            aria-label={`Color of ${label}`}
            value={option.color}
            disabled={dropped}
            className="size-7 cursor-pointer rounded-md border-0 bg-transparent p-0.5"
            onChange={(event) => onChange({ color: event.target.value })}
          />
          <span className="hidden font-mono text-xs text-muted-foreground sm:inline">{option.color}</span>
        </label>
      ) : (
        <PalettePicker value={option.color} label={`Color of ${label}`} disabled={dropped} onChange={(color) => onChange({ color })} />
      )}
      <Input
        aria-label="Name"
        value={option.name}
        disabled={dropped}
        placeholder={`New ${definition.labels.singular.toLowerCase()}`}
        className={cn("h-8 min-w-0", dropped && "line-through")}
        onChange={(event) => onChange({ name: event.target.value })}
      />
      <span className="max-w-48 truncate text-xs text-muted-foreground" title={status ?? undefined}>
        {status}
      </span>
      {Object.entries(definition.extras).map(([key, extra]) => {
        const id = `${definition.slug}-${option.key}-${key}`;
        const Control = controlByKind[extra.kind] as (props: ControlProps<SettingDefinition>) => ReactElement;
        return (
          <span key={key} className={cn("flex justify-center", dropped && "invisible")}>
            <label htmlFor={id} className="sr-only">
              {extra.label}: {label}
            </label>
            <Control
              id={id}
              definition={extra}
              value={option.extras[key] as never}
              invalid={false}
              describedBy={extra.description ? helpId(key) : undefined}
              onChange={(value) => onChange({ extras: { ...option.extras, [key]: value } })}
            />
          </span>
        );
      })}
      {dropped ? (
        <IconAction label={`Keep ${label}`} hint="Keep" onClick={() => draft.keep(option.key)}>
          <Undo2Icon />
        </IconAction>
      ) : (
        <IconAction label={`Delete ${label}`} hint="Delete" onClick={() => draft.remove(option)}>
          <Trash2Icon />
        </IconAction>
      )}
    </li>
  );
}

function IconAction({ label, hint, onClick, children }: { label: string; hint: string; onClick: () => void; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClick}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}
