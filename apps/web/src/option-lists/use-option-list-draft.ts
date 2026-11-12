import { type Option, type OptionListDefinition, type OptionListSave, parseOptionListSave, parseOptionName } from "@jobtracker/shared";
import type { DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { fetchOptionUsages, optionListKey, useAddOption, useOptionList, useSaveOptionList } from "./api";
import { useListColored, useOptionHex } from "./colors";
import type { ReplacementCandidate } from "./DeleteOptionDialog";

// An option as the editor shows it; `adding` until its quick-add is saved.
export interface OptionRow extends Option {
  adding?: boolean;
}

type OptionEdit = Partial<Pick<Option, "name" | "color" | "extras">>;

interface Pending {
  key: number;
  preview: (rows: OptionRow[]) => OptionRow[];
}

function toSave(options: readonly Option[], deleted: string[] = [], replacements: Record<string, string> = {}): OptionListSave {
  return { options: options.map(({ id, name, color, extras }) => ({ id, name, color, extras })), deleted, replacements };
}

const messageOf = (failure: unknown) => (failure instanceof Error ? failure.message : "Could not save.");

// A list as its editor shows it: the saved list with every edit applied the moment it is made. Each edit (add, rename,
// color, extra, reorder, delete) is its own save and undo step. Saves go one at a time, each built on the list as the
// one before left it, so quick edits never undo each other. Used by the card on the Fields & lists page and the dialog view.
export function useOptionListDraft(definition: OptionListDefinition) {
  const list = useOptionList(definition);
  const saveList = useSaveOptionList(definition);
  const addOption = useAddOption(definition);
  const queryClient = useQueryClient();
  const hexOf = useOptionHex(definition);
  const colored = useListColored(definition);
  const [pending, setPending] = useState<Pending[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ option: Option; usages: number } | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const nextKey = useRef(0);

  const rows = pending.reduce<OptionRow[]>((current, edit) => edit.preview(current), list.data ?? []);
  const saved = rows.filter((row) => !row.adding);

  // A save resolves once its list has refetched, so the cache holds what the next save builds on.
  function enqueue(preview: Pending["preview"], send: (options: Option[]) => Promise<unknown>): Promise<string | null> {
    nextKey.current += 1;
    const key = nextKey.current;
    setPending((current) => [...current, { key, preview }]);
    setError(null);
    const done = queue.current.then(async () => {
      try {
        await send(queryClient.getQueryData<Option[]>(optionListKey(definition)) ?? []);
        return null;
      } catch (failure) {
        return messageOf(failure);
      } finally {
        setPending((current) => current.filter((edit) => edit.key !== key));
      }
    });
    queue.current = done;
    return done;
  }

  const report = (done: Promise<string | null>) => done.then((message) => message && setError(message));

  // Resolves to why it was not saved, or null once saved.
  function update(id: string, edit: OptionEdit): Promise<string | null> {
    const apply = <O extends Option>(options: O[]) => options.map((option) => (option.id === id ? { ...option, ...edit } : option));
    const checked = parseOptionListSave(definition, toSave(apply(saved)));
    if (!checked.ok) return Promise.resolve(checked.message);
    return enqueue(apply, (options) => saveList.mutateAsync(toSave(apply(options))));
  }

  function move({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = rows.findIndex((row) => row.id === active.id);
    const to = rows.findIndex((row) => row.id === over.id);
    const order = arrayMove(rows, from, to).map((row) => row.id);
    // An option the order does not know (added since) keeps its place at the end.
    const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
    const sort = <O extends Option>(options: O[]) => options.toSorted((a, b) => rank(a.id) - rank(b.id));
    void report(enqueue(sort, (options) => saveList.mutateAsync(toSave(sort(options)))));
  }

  function drop(id: string, replacement?: string) {
    const without = <O extends Option>(options: O[]) => options.filter((option) => option.id !== id);
    void report(enqueue(without, (options) => saveList.mutateAsync(toSave(without(options), [id], replacement ? { [id]: replacement } : {}))));
  }

  // Deletes at once when nothing uses it; otherwise asks what replaces it first.
  async function remove(option: Option) {
    setError(null);
    try {
      const usages = await fetchOptionUsages(definition, option.id);
      if (usages === 0) drop(option.id);
      else setDeleting({ option, usages });
    } catch (failure) {
      setError(messageOf(failure));
    }
  }

  // Adds an option with the next color; resolves to why it was not added, or null.
  function add(input: string): Promise<string | null> {
    const name = parseOptionName(definition, { name: input });
    if (!name.ok) return Promise.resolve(name.message);
    if (rows.some((row) => row.name.toLowerCase() === name.value.toLowerCase())) {
      return Promise.resolve(`A ${definition.labels.singular.toLowerCase()} named "${name.value}" exists.`);
    }
    const row: OptionRow = { id: `adding-${nextKey.current + 1}`, name: name.value, position: rows.length, color: "", extras: {}, adding: true };
    return enqueue(
      (current) => [...current, row],
      () => addOption.mutateAsync(name.value),
    );
  }

  const candidates: ReplacementCandidate[] = saved
    .filter((row) => row.id !== deleting?.option.id)
    .map((row) => ({ id: row.id, name: row.name, hex: hexOf(row.color) }));

  return {
    definition,
    list,
    rows,
    error,
    deleting,
    candidates,
    hexOf,
    colored,
    update,
    setColor: (id: string, color: string) => void report(update(id, { color })),
    move,
    remove,
    add,
    cancelDelete: () => setDeleting(null),
    confirmDelete: (replacement: string) => {
      if (!deleting) return;
      drop(deleting.option.id, replacement);
      setDeleting(null);
    },
  };
}

export type OptionListDraft = ReturnType<typeof useOptionListDraft>;
