import type { OptionListDefinition, SettingDefinition } from "@jobtracker/shared";
import { closestCenter, DndContext, KeyboardSensor, type Modifier, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon, PaletteIcon, Trash2Icon } from "lucide-react";
import { type KeyboardEvent, type ReactElement, type Ref, useId, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { InlineField } from "../components/InlineField";
import { inputName, nativeInput } from "../components/native-input";
import { controlByKind, saveOnByKind } from "../settings/controls/controls";
import type { ControlProps } from "../settings/controls/types";
import { DeleteOptionDialog } from "./DeleteOptionDialog";
import { ColorDot, OptionBadge } from "./OptionBadge";
import { PalettePicker } from "./PalettePicker";
import type { OptionListDraft, OptionRow as OptionRowData } from "./use-option-list-draft";

// One grid for the whole list, every row on one line: rows share its columns through `subgrid`, so a column is as wide
// as its widest cell in any row. An extra's label and help are its column header, shown once.
// Columns: move, color (while the list has color), name, badge preview, each extra, delete. Too narrow for all, it
// scrolls sideways.
function gridColumns(definition: OptionListDefinition, colored: boolean): string {
  const extras = Object.keys(definition.extras).length;
  return [
    "auto",
    ...(colored ? ["auto"] : []),
    "minmax(var(--spacing-option-name-min), 1fr)",
    "var(--spacing-option-badge)",
    ...Array(extras).fill("auto"),
    "auto",
  ].join(" ");
}

// Rows run edge to edge, each ruled off below; the subgrid's padding widens the first and last columns.
const row = "col-span-full grid min-h-option-row grid-cols-subgrid items-center border-b py-option-row-y pr-option-row-end pl-option-row-x";

// Rows only reorder, so a drag never moves one sideways (which would scroll the list's frame and shift the other rows).
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

// Every edit saves at once. With a mouse a row's delete shows while the row is pointed at or focused; on a touch screen
// it always shows, dimmed until the row is tapped. A long press (or a right click) opens a menu of the row's actions.
export function OptionListRows({ draft }: { draft: OptionListDraft }) {
  const { definition, list, rows } = draft;
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const extras = Object.entries(definition.extras);
  const helpIdBase = useId();
  const helpId = (key: string) => `${helpIdBase}-${key}-help`;

  if (list.isPending) return <Skeleton className="h-loading-list" />;
  if (list.isError) return <p className="text-body text-destructive">{list.error.message}</p>;

  return (
    <div className="flex flex-col">
      <div className="-my-focus-ring overflow-x-auto py-focus-ring">
        <div className="grid min-w-min gap-x-option-columns" style={{ gridTemplateColumns: gridColumns(definition, draft.colored) }}>
          {extras.length > 0 && (
            <div className={cn(row, "text-field-label text-muted-foreground")}>
              {extras.map(([key, extra], index) => (
                <ExtraHeader key={key} extra={extra} helpId={helpId(key)} column={(draft.colored ? 5 : 4) + index} />
              ))}
            </div>
          )}
          <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[verticalOnly]} onDragEnd={draft.move}>
            <SortableContext items={rows.map((option) => option.id)} strategy={verticalListSortingStrategy}>
              <ul className="col-span-full grid grid-cols-subgrid">
                {rows.map((option) => (
                  <OptionRow key={option.id} draft={draft} option={option} helpId={helpId} />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        </div>
      </div>
      <AddOption draft={draft} />
      {draft.error && (
        <p role="alert" className="px-option-row-x pb-option-add-y text-body text-destructive">
          {draft.error}
        </p>
      )}
      {draft.deleting && (
        <DeleteOptionDialog
          definition={definition}
          name={draft.deleting.option.name}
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

function OptionRow({ draft, option, helpId }: { draft: OptionListDraft; option: OptionRowData; helpId: (key: string) => string }) {
  const { definition } = draft;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: option.id, disabled: option.adding });
  const [editingName, setEditingName] = useState(false);
  const colorControl = useRef<HTMLElement>(null);
  const changeColor = useRef(false);
  const label = option.name;
  const colorLabel = `Color of ${label}`;
  const adding = Boolean(option.adding);

  return (
    <ContextMenu>
      {/* While its name is being typed, the row leaves long press and right click to the text. */}
      <ContextMenuTrigger asChild disabled={editingName || adding}>
        <li
          ref={setNodeRef}
          style={{ transform: CSS.Transform.toString(transform), transition }}
          data-row
          // A tap focuses the row, which shows its delete on a touch screen.
          tabIndex={-1}
          className={cn(row, "bg-card outline-none", isDragging && "relative z-10 rounded-control shadow-md")}
        >
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-hit cursor-grab touch-none text-muted-foreground row-idle:opacity-idle"
            aria-label={`Move ${label}`}
            disabled={adding}
            {...attributes}
            {...listeners}
            // A press held on the handle drags; it never opens the row's menu.
            onPointerDown={(event) => {
              listeners?.onPointerDown?.(event);
              event.stopPropagation();
            }}
            onContextMenu={(event) => event.stopPropagation()}
          >
            <GripVerticalIcon />
          </Button>
          {!draft.colored ? null : definition.color === "own" ? (
            <ColorInput
              ref={colorControl as Ref<HTMLInputElement>}
              value={option.color}
              label={colorLabel}
              disabled={adding}
              onSave={(color) => draft.update(option.id, { color })}
            />
          ) : (
            <PalettePicker
              ref={colorControl as Ref<HTMLButtonElement>}
              value={option.color}
              label={colorLabel}
              disabled={adding}
              onChange={(color) => draft.setColor(option.id, color)}
            />
          )}
          <InlineField value={option.name} onSave={(name) => draft.update(option.id, { name })}>
            {(field) => (
              <Input
                id={field.id}
                {...nativeInput.text}
                name={inputName(definition.slug, "option-name")}
                aria-label="Name"
                value={field.value}
                disabled={adding}
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                className="h-hit max-w-option-name"
                onChange={(event) => field.onChange(event.target.value)}
                onFocus={() => setEditingName(true)}
                onBlur={() => setEditingName(false)}
              />
            )}
          </InlineField>
          {/* The badge as it shows elsewhere (left out on a phone, see `--spacing-option-badge`). */}
          <span className="flex min-w-0 justify-end">
            <OptionBadge aria-hidden name={option.name} hex={draft.hexOf(option.color)} className="min-w-0 shrink max-sm:hidden" />
          </span>
          {Object.entries(definition.extras).map(([key, extra]) => (
            <ExtraCell key={key} draft={draft} option={option} extraKey={key} extra={extra} helpId={helpId(key)} />
          ))}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-hit hover:text-destructive! row-idle:invisible row-rest:opacity-idle"
                aria-label={`Delete ${label}`}
                disabled={adding}
                onClick={() => draft.remove(option)}
              >
                <Trash2Icon />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Delete</TooltipContent>
          </Tooltip>
        </li>
      </ContextMenuTrigger>
      <ContextMenuContent
        onCloseAutoFocus={(event) => {
          if (!changeColor.current) return;
          // The color picker opens once the menu has let go of focus, so the menu's return of focus cannot close it.
          changeColor.current = false;
          event.preventDefault();
          colorControl.current?.click();
        }}
      >
        {draft.colored && (
          <ContextMenuItem
            onSelect={() => {
              changeColor.current = true;
            }}
          >
            <PaletteIcon />
            Change color
          </ContextMenuItem>
        )}
        <ContextMenuItem variant="destructive" onSelect={() => draft.remove(option)}>
          <Trash2Icon />
          Delete
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

interface ExtraCellProps {
  draft: OptionListDraft;
  option: OptionRowData;
  extraKey: string;
  extra: SettingDefinition;
  helpId: string;
}

function ExtraCell({ draft, option, extraKey, extra, helpId }: ExtraCellProps) {
  const id = `${draft.definition.slug}-${option.id}-${extraKey}`;
  const Control = controlByKind[extra.kind] as (props: ControlProps<SettingDefinition>) => ReactElement;
  return (
    <InlineField
      id={id}
      value={option.extras[extraKey]}
      saveOn={saveOnByKind[extra.kind]}
      className="flex justify-center"
      onSave={(value) => draft.update(option.id, { extras: { ...option.extras, [extraKey]: value } })}
    >
      {(field) => (
        <>
          <label htmlFor={field.id} className="sr-only">
            {extra.label}: {option.name}
          </label>
          <Control
            id={field.id}
            name={inputName(draft.definition.slug, extraKey)}
            definition={extra}
            value={field.value as never}
            invalid={field.invalid}
            describedBy={[extra.description ? helpId : undefined, field.describedBy].filter(Boolean).join(" ") || undefined}
            onChange={field.onChange}
          />
        </>
      )}
    </InlineField>
  );
}

// A new option's name: Enter adds it, with the next color; Escape clears it.
function AddOption({ draft }: { draft: OptionListDraft }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const singular = draft.definition.labels.singular.toLowerCase();

  async function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      setName("");
      setError(null);
      return;
    }
    if (event.key !== "Enter" || !name.trim()) return;
    event.preventDefault();
    const typed = name;
    setName("");
    const failure = await draft.add(typed);
    if (!failure) return;
    setName((current) => current || typed);
    setError(failure);
  }

  return (
    // While it holds text, Escape clears it rather than closing a dialog around it.
    <div data-slot="option-add" className="px-option-row-x py-option-add-y" data-editing={name ? "" : undefined}>
      <Input
        {...nativeInput.text}
        name={inputName(draft.definition.slug, "new-option")}
        aria-label={`New ${singular}`}
        placeholder="Option, Enter to add"
        value={name}
        disabled={!draft.list.data}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="max-w-option-add"
        onChange={(event) => {
          setName(event.target.value);
          setError(null);
        }}
        onKeyDown={onKeyDown}
      />
      {error && (
        <p id={errorId} role="alert" className="mt-label text-caption text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

// A Palette color's own value, picked natively: a ghost button's look, holding the color as a dot. The input lies
// invisible over the whole hit area, so a click anywhere on it opens the picker there. It saves when the picker closes.
function ColorInput({
  value,
  label,
  disabled,
  onSave,
  ref,
}: {
  value: string;
  label: string;
  disabled: boolean;
  onSave: (color: string) => Promise<string | null>;
  ref: Ref<HTMLInputElement>;
}) {
  return (
    <InlineField value={value} onSave={onSave}>
      {(field) => (
        <span
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon-sm" }),
            "relative size-hit has-disabled:pointer-events-none has-disabled:opacity-disabled has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
          )}
        >
          <ColorDot hex={field.value} className="size-dot" />
          <input
            ref={(input) => {
              if (typeof ref === "function") ref(input);
              else if (ref) ref.current = input;
              if (!input) return;
              // React's onChange follows every move inside the picker; the native change event is the choice.
              const choose = () => field.commit(input.value);
              input.addEventListener("change", choose);
              return () => input.removeEventListener("change", choose);
            }}
            type="color"
            aria-label={label}
            value={field.value}
            disabled={disabled}
            className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
            onChange={(event) => field.onChange(event.target.value)}
          />
        </span>
      )}
    </InlineField>
  );
}
