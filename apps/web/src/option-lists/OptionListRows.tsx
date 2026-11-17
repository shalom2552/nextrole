import type { OptionListDefinition, SettingDefinition } from "@nextrole/shared";
import { ListIcon, PaletteIcon, Trash2Icon } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactElement, type ReactNode, type Ref, useEffect, useId, useRef, useState } from "react";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { canHover } from "@/lib/can-hover";
import { cn } from "@/lib/utils";
import { EmptyState } from "../components/EmptyState";
import { InlineField } from "../components/InlineField";
import { LineInput } from "../components/LineInput";
import { RowDeleteButton } from "../components/RowDeleteButton";
import { focusFirst } from "../components/return-focus";
import { ruledRow as row, SortableRows, useSortableRow } from "../components/SortableRows";
import { inputName, nativeInput } from "../components/native-input";
import { controlByKind, saveOnByKind } from "../settings/controls/controls";
import type { ControlProps } from "../settings/controls/types";
import { DeleteOptionDialog } from "./DeleteOptionDialog";
import { ColorInput } from "./ColorInput";
import { OptionBadge } from "./OptionBadge";
import { PalettePicker } from "./PalettePicker";
import type { OptionListDraft, OptionRow as OptionRowData } from "./use-option-list-draft";
import { ErrorText } from "../components/ErrorText";
import { Loaded } from "../components/LoadError";

// The tracks after the extras: the readout, if any, then the delete button. Headers are placed counting from the
// grid's end, so they line up whether or not the badge column is there.
const tracksAfterExtras = (readout: boolean) => (readout ? ["auto", "auto"] : ["auto"]);

function gridColumns(definition: OptionListDefinition, colored: boolean, badge: boolean, readout: boolean): string {
  const extras = Object.keys(definition.extras).length;
  return [
    "auto",
    ...(colored ? ["auto"] : []),
    "minmax(var(--spacing-option-name-min), 1fr)",
    ...(badge ? ["var(--spacing-option-badge)"] : []),
    ...Array(extras).fill("auto"),
    ...tracksAfterExtras(readout),
  ].join(" ");
}

// Grid lines count from -1 at the end; a track's start line is one before the line it ends on.
const fromEnd = (tracksAfter: number) => -(tracksAfter + 2);

// A column the rows show but do not edit (how many Applications sit in each Stage), after the extras. A phone leaves it
// out: with it a Stage row no longer fits 360 wide.
export interface OptionReadout {
  header: string;
  cell: (optionId: string) => ReactNode;
}

export function OptionListRows({ draft, readout }: { draft: OptionListDraft; readout?: OptionReadout }) {
  const { definition, list, rows } = draft;
  const extras = Object.entries(definition.extras);
  const helpIdBase = useId();
  const helpId = (key: string) => `${helpIdBase}-${key}-help`;
  const root = useRef<HTMLDivElement>(null);
  // The row the user is deleting, and where it stood: once it is gone, focus goes to the row now in its place (else the
  // one before), so a keyboard user keeps their place instead of landing on the page. With none left, adding one is
  // all there is to do.
  const deleting = useRef<{ id: string; index: number } | null>(null);
  const remove = (option: OptionRowData) => {
    deleting.current = { id: option.id, index: rows.findIndex((row) => row.id === option.id) };
    void draft.remove(option);
  };
  useEffect(() => {
    const gone = deleting.current;
    if (!gone || rows.some((row) => row.id === gone.id)) return;
    deleting.current = null;
    const left = root.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [];
    const next = left[Math.min(gone.index, left.length - 1)];
    if (!next) {
      // The add box would raise a phone's keyboard over the Undo toast, so a touch device gets the empty list itself.
      if (canHover()) root.current?.querySelector<HTMLElement>("[data-slot='option-add'] textarea")?.focus({ preventScroll: true });
      else focusFirst([root.current]);
      return;
    }
    // A row's delete shows only while the row is pointed at or holds focus, and a hidden button takes none.
    next.focus({ preventScroll: true });
    focusFirst([next.querySelector("[data-row-delete]"), next]);
  }, [rows]);
  // A delete that failed or was cancelled leaves the row, and focus with it.
  useEffect(() => {
    if (draft.error) deleting.current = null;
  }, [draft.error]);

  return (
    <Loaded query={list} title={`Couldn't load ${definition.labels.plural.toLowerCase()}`} loading={<Skeleton className="h-loading-list" />}>
      {() => (
        <div ref={root} data-slot="option-rows" tabIndex={-1} className="flex flex-col outline-none">
          {rows.length === 0 ? (
            <EmptyState icon={ListIcon} title={`No ${definition.labels.plural.toLowerCase()} yet`} description={`${definition.labels.plural} you add show up here.`} />
          ) : (
            <div className="-my-focus-ring overflow-x-auto py-focus-ring">
              <div
                className="grid min-w-min grid-cols-(--option-grid) gap-x-option-columns max-sm:grid-cols-(--option-grid-phone)"
                style={
                  {
                    "--option-grid": gridColumns(definition, draft.colored, draft.colored, readout !== undefined),
                    // A phone has no badge preview, and an empty track would still cost a gap.
                    "--option-grid-phone": gridColumns(definition, draft.colored, false, readout !== undefined),
                  } as CSSProperties
                }
              >
                {(extras.length > 0 || readout) && (
                  <div className={cn(row, "text-field-label text-faint")}>
                    {extras.map(([key, extra], index) => (
                      <ExtraHeader key={key} extra={extra} helpId={helpId(key)} column={fromEnd(extras.length - 1 - index + tracksAfterExtras(readout !== undefined).length)} />
                    ))}
                    {readout && (
                      <span aria-hidden className="justify-self-start whitespace-nowrap max-sm:hidden" style={{ gridColumnStart: fromEnd(1) }}>
                        {readout.header}
                      </span>
                    )}
                  </div>
                )}
                <SortableRows ids={rows.map((option) => option.id)} onMove={draft.move}>
                  {rows.map((option) => (
                    <OptionRow key={option.id} draft={draft} option={option} helpId={helpId} readout={readout} onDelete={remove} />
                  ))}
                </SortableRows>
              </div>
            </div>
          )}
          <AddOption draft={draft} />
          {draft.error && (
            <ErrorText className="px-option-row-x pb-option-add-y">{draft.error}</ErrorText>
          )}
          {draft.deleting && (
            <DeleteOptionDialog
              definition={definition}
              name={draft.deleting.option.name}
              usages={draft.deleting.usages}
              clearable={draft.deleting.clearable}
              candidates={draft.candidates}
              onCancel={() => {
                deleting.current = null;
                draft.cancelDelete();
              }}
              onConfirm={draft.confirmDelete}
            />
          )}
        </div>
      )}
    </Loaded>
  );
}

// A menu's value starts at its column's edge, under its header; a switch sits in its column's middle.
const startsAtEdge = (extra: SettingDefinition) => extra.kind === "select";

// A tip never opens where the device cannot hover (`TooltipTrigger`), so there the header is plain text; each control still names the description.
function ExtraHeader({ extra, helpId, column }: { extra: SettingDefinition; helpId: string; column: number }) {
  const place = { gridColumnStart: column };
  const align = startsAtEdge(extra) ? "justify-self-start" : "justify-self-center";
  const help = extra.description ? (
    <span id={helpId} className="sr-only">
      {extra.description}
    </span>
  ) : null;
  if (!extra.description || !canHover()) {
    return (
      <>
        <span className={cn(align, "whitespace-nowrap")} style={place}>
          {extra.label}
        </span>
        {help}
      </>
    );
  }
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" className={cn(align, "cursor-help whitespace-nowrap")} style={place}>
            {extra.label}
          </button>
        </TooltipTrigger>
        <TooltipContent>{extra.description}</TooltipContent>
      </Tooltip>
      {help}
    </>
  );
}

// A menu a row's control opens (a Stage's category) sits in a portal, but React still bubbles its events to the row:
// a tap on its choice would start the row's long press, whose menu then opens once the choice's menu has closed.
function outsideRowOnly(event: PointerEvent | MouseEvent) {
  if (!event.currentTarget.contains(event.target as Node)) event.preventDefault();
}

interface OptionRowProps {
  draft: OptionListDraft;
  option: OptionRowData;
  helpId: (key: string) => string;
  readout: OptionReadout | undefined;
  onDelete: (option: OptionRowData) => void;
}

function OptionRow({ draft, option, helpId, readout, onDelete }: OptionRowProps) {
  const { definition } = draft;
  const { rowProps, isDragging, handle } = useSortableRow(option.id, option.name, option.adding);
  const [editingName, setEditingName] = useState(false);
  const colorControl = useRef<HTMLElement>(null);
  const changeColor = useRef(false);
  const label = option.name;
  const colorLabel = `Color of ${label}`;
  const adding = Boolean(option.adding);

  return (
    <ContextMenu>
      {/* While its name is being typed, the row leaves long press and right click to the text. */}
      <ContextMenuTrigger asChild disabled={editingName || adding} onPointerDown={outsideRowOnly} onContextMenu={outsideRowOnly}>
        <li
          {...rowProps}
          data-row
          data-slot="option-row"
          // A tap focuses the row, which shows its delete on a touch screen.
          tabIndex={-1}
          className={cn(row, "bg-card outline-none", isDragging && "relative z-10 rounded-control shadow-md")}
        >
          {handle}
          {!draft.colored ? null : (
            <span className="flex max-md:ml-option-columns">
              {definition.color === "own" ? (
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
            </span>
          )}
          <InlineField value={option.name} check={(name) => draft.refusal(option.id, { name })} onSave={(name) => draft.update(option.id, { name })}>
            {(field) => (
              <LineInput
                id={field.id}
                {...nativeInput.text}
                name={inputName(definition.slug, "option-name")}
                aria-label="Name"
                value={field.value}
                disabled={adding}
                aria-invalid={field.invalid || undefined}
                aria-describedby={field.describedBy}
                onChange={(event) => field.onChange(event.target.value)}
                onFocus={() => setEditingName(true)}
                onBlur={() => setEditingName(false)}
              />
            )}
          </InlineField>
          {draft.colored && (
            <span className="flex min-w-0 justify-end max-sm:hidden">
              <OptionBadge aria-hidden name={option.name} hex={draft.hexOf(option.color)} className="min-w-0 shrink" />
            </span>
          )}
          {Object.entries(definition.extras).map(([key, extra]) => (
            <ExtraCell key={key} draft={draft} option={option} extraKey={key} extra={extra} helpId={helpId(key)} />
          ))}
          {readout && <span className="flex min-w-0 items-center text-body text-muted-foreground tabular-nums max-sm:hidden">{readout.cell(option.id)}</span>}
          <RowDeleteButton label={label} disabled={adding} onClick={() => onDelete(option)} />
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
        <ContextMenuItem variant="destructive" onSelect={() => onDelete(option)}>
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
      className={cn("flex", startsAtEdge(extra) ? "justify-start" : "justify-center")}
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
            compact
            onChange={field.onChange}
          />
        </>
      )}
    </InlineField>
  );
}

function AddOption({ draft }: { draft: OptionListDraft }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const singular = draft.definition.labels.singular.toLowerCase();

  async function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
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
    <div data-slot="option-add" className={cn("py-option-add-y pr-option-row-x", draft.colored ? "pl-option-add-colored-x" : "pl-option-add-x")} data-editing={name ? "" : undefined}>
      <LineInput
        {...nativeInput.text}
        enterKeyHint="enter"
        name={inputName(draft.definition.slug, "new-option")}
        aria-label={`New ${singular}`}
        placeholder={`Add ${singular}`}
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
        <ErrorText id={errorId} className="mt-label">{error}</ErrorText>
      )}
    </div>
  );
}
