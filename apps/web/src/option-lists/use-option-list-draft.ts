import {
  extrasDefaults,
  newColorHex,
  nextColor,
  type Option,
  type OptionListDefinition,
  type OptionListSave,
  parseOptionListSave,
} from "@jobtracker/shared";
import type { DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { useEffect, useRef, useState } from "react";
import type { MarkDirty } from "../hooks/use-dirty-set";
import { fetchOptionUsages, useOptionList, usePalette, useSaveOptionList } from "./api";
import { useOptionHex } from "./colors";
import type { ReplacementCandidate } from "./DeleteOptionDialog";

interface Drop {
  usages: number;
  replacement?: string;
}

export interface OptionRowDraft {
  key: string;
  id?: string;
  name: string;
  color: string;
  extras: Record<string, unknown>;
  drop?: Drop;
}

function rowsFrom(options: readonly Option[]): OptionRowDraft[] {
  return options.map(({ id, name, color, extras }) => ({ key: id, id, name, color, extras }));
}

function toSave(rows: readonly OptionRowDraft[]): OptionListSave {
  return {
    options: rows
      .filter((row) => !row.drop)
      .map(({ id, name, color, extras }) => (id ? { id, name, color, extras } : { name, color, extras })),
    deleted: rows.flatMap((row) => (row.id && row.drop ? [row.id] : [])),
    replacements: Object.fromEntries(rows.flatMap((row) => (row.id && row.drop?.replacement ? [[row.id, row.drop.replacement]] : []))),
  };
}

// A list's staged edits (adds, renames, colors, order, deletes) until one Save sends them all (decisions D29).
// Used by every shell of the editor: the card on the Customize page and the view in a dialog.
export function useOptionListDraft(definition: OptionListDefinition, onDirtyChange?: MarkDirty) {
  const list = useOptionList(definition);
  const palette = usePalette();
  const saveList = useSaveOptionList(definition);
  const hexOf = useOptionHex(definition);
  const [draft, setDraft] = useState<OptionRowDraft[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ row: OptionRowDraft; usages: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const newRows = useRef(0);

  const saved = rowsFrom(list.data ?? []);
  const rows = draft ?? saved;
  const latestSaved = useRef(saved);
  latestSaved.current = saved;
  const dirty = draft !== null && JSON.stringify(toSave(draft)) !== JSON.stringify(toSave(saved));
  const { slug } = definition;

  useEffect(() => {
    onDirtyChange?.(slug, dirty);
  }, [slug, dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(slug, false), [slug, onDirtyChange]);

  // Builds on the latest draft, so an edit made while another awaits the server is kept.
  function edit(change: (current: OptionRowDraft[]) => OptionRowDraft[]) {
    setDraft((current) => change(current ?? latestSaved.current));
    setError(null);
  }

  function editRow(key: string, patch: Partial<OptionRowDraft>) {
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

  async function remove(row: OptionRowDraft) {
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

  function move({ active, over }: DragEndEvent) {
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

  // True once saved; false leaves the edits and shows why.
  async function save(): Promise<boolean> {
    const parsed = parseOptionListSave(definition, toSave(rows));
    if (!parsed.ok) {
      setError(parsed.message);
      return false;
    }
    setSaving(true);
    try {
      await saveList.mutateAsync(parsed.value);
      setDraft(null);
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  const candidates: ReplacementCandidate[] = rows
    .filter((row) => row.id && !row.drop && row.key !== deleting?.row.key)
    .map((row) => ({ id: row.id as string, name: row.name, hex: hexOf(row.color) }));

  return {
    definition,
    list,
    rows,
    dirty,
    error,
    saving,
    deleting,
    candidates,
    nameOf: (id: string | undefined) => rows.find((row) => row.id === id)?.name,
    editRow,
    keep: (key: string) => editRow(key, { drop: undefined }),
    add,
    remove,
    move,
    cancel,
    save,
    cancelDelete: () => setDeleting(null),
    confirmDelete: (replacement: string) => {
      if (!deleting) return;
      editRow(deleting.row.key, { drop: { usages: deleting.usages, replacement } });
      setDeleting(null);
    },
  };
}

export type OptionListDraft = ReturnType<typeof useOptionListDraft>;
