import {
  extrasDefaults,
  newColorHex,
  nextColor,
  type Option,
  type OptionListDefinition,
  type OptionListSave,
  parseOptionListSave,
  type SettingDefinition,
  usageText,
} from "@jobtracker/shared";
import { closestCenter, DndContext, type DragEndEvent, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon, PlusIcon, Trash2Icon, Undo2Icon } from "lucide-react";
import { type ReactElement, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { CardSaveFooter } from "../components/CardSaveFooter";
import { controlByKind } from "../settings/controls/controls";
import type { ControlProps } from "../settings/controls/types";
import { fetchOptionUsages, useOptionList, usePalette, useSaveOptionList } from "./api";
import { useOptionHex } from "./colors";
import { DeleteOptionDialog } from "./DeleteOptionDialog";
import { PalettePicker } from "./PalettePicker";

interface Drop {
  usages: number;
  replacement?: string;
}

interface Row {
  key: string;
  id?: string;
  name: string;
  color: string;
  extras: Record<string, unknown>;
  drop?: Drop;
}

function rowsFrom(options: readonly Option[]): Row[] {
  return options.map(({ id, name, color, extras }) => ({ key: id, id, name, color, extras }));
}

function toSave(rows: readonly Row[]): OptionListSave {
  return {
    options: rows
      .filter((row) => !row.drop)
      .map(({ id, name, color, extras }) => (id ? { id, name, color, extras } : { name, color, extras })),
    deleted: rows.flatMap((row) => (row.id && row.drop ? [row.id] : [])),
    replacements: Object.fromEntries(
      rows.flatMap((row) => (row.id && row.drop?.replacement ? [[row.id, row.drop.replacement]] : [])),
    ),
  };
}

interface OptionListEditorProps {
  definition: OptionListDefinition;
  onDirtyChange?: (slug: string, dirty: boolean) => void;
}

export function OptionListEditor({ definition, onDirtyChange }: OptionListEditorProps) {
  const list = useOptionList(definition);
  const palette = usePalette();
  const saveList = useSaveOptionList(definition);
  const hexOf = useOptionHex(definition);
  const [draft, setDraft] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ row: Row; usages: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const newRows = useRef(0);
  const headingId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const saved = rowsFrom(list.data ?? []);
  const rows = draft ?? saved;
  const latestSaved = useRef(saved);
  latestSaved.current = saved;
  const dirty = draft !== null && JSON.stringify(toSave(draft)) !== JSON.stringify(toSave(saved));
  const singular = definition.labels.singular.toLowerCase();
  const { slug } = definition;

  useEffect(() => {
    onDirtyChange?.(slug, dirty);
  }, [slug, dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(slug, false), [slug, onDirtyChange]);

  // Builds on the latest draft, so an edit made while another awaits the server is kept.
  function edit(change: (current: Row[]) => Row[]) {
    setDraft((current) => change(current ?? latestSaved.current));
    setError(null);
  }

  function editRow(key: string, patch: Partial<Row>) {
    edit((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function add() {
    const paletteIds = (palette.data ?? []).map((color) => color.id);
    newRows.current += 1;
    const key = `new-${newRows.current}`;
    edit((current) => {
      const kept = current.filter((row) => !row.drop).length;
      const color = definition.color === "own" ? newColorHex : (nextColor(paletteIds, kept) ?? "");
      return [...current, { key, name: "", color, extras: extrasDefaults(definition) }];
    });
  }

  async function remove(row: Row) {
    if (!row.id) return edit((current) => current.filter((other) => other.key !== row.key));
    const movedHere = rows.find((other) => other.drop?.replacement === row.id);
    if (movedHere) {
      return setError(`"${row.name}" takes the records of "${movedHere.name}". Keep that one, or delete it with another replacement, first.`);
    }
    try {
      const usages = await fetchOptionUsages(definition, row.id);
      if (usages === 0) editRow(row.key, { drop: { usages } });
      else setDeleting({ row, usages });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not check where it is used.");
    }
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    edit((current) => {
      const from = current.findIndex((row) => row.key === active.id);
      const to = current.findIndex((row) => row.key === over.id);
      return arrayMove(current, from, to);
    });
  }

  function cancel() {
    setDraft(null);
    setError(null);
  }

  async function save() {
    const parsed = parseOptionListSave(definition, toSave(rows));
    if (!parsed.ok) return setError(parsed.message);
    setSaving(true);
    try {
      await saveList.mutateAsync(parsed.value);
      setDraft(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  const candidates = rows
    .filter((row) => row.id && !row.drop && row.key !== deleting?.row.key)
    .map((row) => ({ id: row.id as string, name: row.name, hex: hexOf(row.color) }));
  const nameOf = (id: string | undefined) => rows.find((row) => row.id === id)?.name;

  return (
    <Card role="region" aria-labelledby={headingId}>
      <CardHeader>
        <CardTitle id={headingId} role="heading" aria-level={3}>
          {definition.title}
        </CardTitle>
        <CardDescription>{definition.description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        {list.isPending && <Skeleton className="h-24" />}
        {list.isError && <p className="text-sm text-destructive">{list.error.message}</p>}
        {list.data && (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={rows.map((row) => row.key)} strategy={verticalListSortingStrategy}>
              <ul className="flex flex-col gap-1">
                {rows.map((row) => (
                  <OptionRow
                    key={row.key}
                    definition={definition}
                    row={row}
                    replacementName={nameOf(row.drop?.replacement)}
                    onChange={(patch) => editRow(row.key, patch)}
                    onDelete={() => remove(row)}
                    onKeep={() => editRow(row.key, { drop: undefined })}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
        <Button variant="ghost" size="sm" className="self-start" disabled={!list.data} onClick={add}>
          <PlusIcon /> Add {singular}
        </Button>
      </CardContent>
      <CardSaveFooter dirty={dirty} saving={saving} error={error} onCancel={cancel} onSave={save} />
      {deleting && (
        <DeleteOptionDialog
          definition={definition}
          name={deleting.row.name}
          usages={deleting.usages}
          candidates={candidates}
          onCancel={() => setDeleting(null)}
          onConfirm={(replacement) => {
            editRow(deleting.row.key, { drop: { usages: deleting.usages, replacement } });
            setDeleting(null);
          }}
        />
      )}
    </Card>
  );
}

interface OptionRowProps {
  definition: OptionListDefinition;
  row: Row;
  replacementName: string | undefined;
  onChange: (patch: Partial<Row>) => void;
  onDelete: () => void;
  onKeep: () => void;
}

function OptionRow({ definition, row, replacementName, onChange, onDelete, onKeep }: OptionRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: row.key });
  const label = row.name || `new ${definition.labels.singular.toLowerCase()}`;
  const dropped = Boolean(row.drop);

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-card py-1",
        isDragging && "relative z-10 shadow-md",
      )}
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
            value={row.color}
            disabled={dropped}
            className="size-7 cursor-pointer rounded-md border-0 bg-transparent p-0.5"
            onChange={(event) => onChange({ color: event.target.value })}
          />
          <span className="hidden w-16 font-mono text-xs text-muted-foreground sm:inline">{row.color}</span>
        </label>
      ) : (
        <PalettePicker
          value={row.color}
          label={`Color of ${label}`}
          disabled={dropped}
          onChange={(color) => onChange({ color })}
        />
      )}
      <Input
        aria-label="Name"
        value={row.name}
        disabled={dropped}
        placeholder={`New ${definition.labels.singular.toLowerCase()}`}
        className={cn("h-8 min-w-24 flex-1", dropped && "line-through")}
        onChange={(event) => onChange({ name: event.target.value })}
      />
      {row.drop && (
        <span className="order-last basis-full text-xs text-muted-foreground">
          {row.drop.replacement ? `Moves ${usageText(row.drop.usages)} to ${replacementName}` : "Deleted on save"}
        </span>
      )}
      {/* Wraps as one group on narrow screens, so each button stays beside its label. */}
      <div className="ml-auto flex items-center gap-2">
        {!dropped && <OptionExtras definition={definition} row={row} onChange={onChange} />}
        {dropped ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Keep ${label}`} title="Keep" onClick={onKeep}>
            <Undo2Icon />
          </Button>
        ) : (
          <Button variant="ghost" size="icon-sm" aria-label={`Delete ${label}`} title="Delete" onClick={onDelete}>
            <Trash2Icon />
          </Button>
        )}
      </div>
    </li>
  );
}

interface OptionExtrasProps {
  definition: OptionListDefinition;
  row: Row;
  onChange: (patch: Partial<Row>) => void;
}

function OptionExtras({ definition, row, onChange }: OptionExtrasProps) {
  return Object.entries(definition.extras).map(([key, extra]) => {
    const id = `${definition.slug}-${row.key}-${key}`;
    const Control = controlByKind[extra.kind] as (props: ControlProps<SettingDefinition>) => ReactElement;
    return (
      <span key={key} className="flex items-center gap-2">
        <label htmlFor={id} className="text-xs whitespace-nowrap text-muted-foreground">
          {extra.label}
        </label>
        <Control
          id={id}
          definition={extra}
          value={row.extras[key] as never}
          invalid={false}
          onChange={(value) => onChange({ extras: { ...row.extras, [key]: value } })}
        />
      </span>
    );
  });
}
