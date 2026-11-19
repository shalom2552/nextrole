import { type Option, type OptionListDefinition, type OptionListSave, type OptionUsers, parseOptionListSave, parseOptionName } from "@nextrole/shared";
import type { DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { fetchOptionUsages, optionListKey, useAddOption, useOptionList, useSaveOptionList } from "./api";
import { isColored, useOptionHex } from "./colors";
import type { DeleteChoice, ReplacementCandidate } from "./DeleteOptionDialog";
import { errorMessage } from "../api/client";

export interface OptionRow extends Option {
  adding?: boolean;
}

type OptionEdit = Partial<Pick<Option, "name" | "color" | "extras">>;

interface Pending {
  key: number;
  preview: (rows: OptionRow[]) => OptionRow[];
}

function toSave(options: readonly Option[], deleted: string[] = [], replacements: Record<string, string> = {}, cleared: string[] = []): OptionListSave {
  const kept = options.map(({ id, name, color, extras }) => ({ id, name, color, extras }));
  return cleared.length > 0 ? { options: kept, deleted, replacements, cleared } : { options: kept, deleted, replacements };
}


// A list as its editor shows it: the saved list with every edit applied the moment it is made. Each edit (add, rename,
// color, extra, reorder, delete) is its own save and undo step. Saves go one at a time, each built on the list as the
// one before left it, so quick edits never undo each other. Used by the card on the Fields & lists page and the dialog view.
export function useOptionListDraft(definition: OptionListDefinition) {
  const list = useOptionList(definition);
  const saveList = useSaveOptionList(definition);
  const addOption = useAddOption(definition);
  const queryClient = useQueryClient();
  const hexOf = useOptionHex(definition);
  const colored = isColored(definition);
  const [pending, setPending] = useState<Pending[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ option: Option; users: OptionUsers; clearable: boolean } | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const nextKey = useRef(0);

  const rows = pending.reduce<OptionRow[]>((current, edit) => edit.preview(current), list.data ?? []);
  const saved = rows.filter((row) => !row.adding);

  // A save resolves with its answer in the cache, so the next save builds on the list as the server holds it. It
  // rejects with its failure, for the caller to show: an edit made in place shows it at its control.
  function enqueue(preview: Pending["preview"], send: (options: Option[]) => Promise<unknown>): Promise<void> {
    nextKey.current += 1;
    const key = nextKey.current;
    setPending((current) => [...current, { key, preview }]);
    setError(null);
    const done = queue.current.then(async () => {
      try {
        await send(queryClient.getQueryData<Option[]>(optionListKey(definition)) ?? []);
      } finally {
        setPending((current) => current.filter((edit) => edit.key !== key));
      }
    });
    queue.current = done.catch(() => {});
    return done;
  }

  // For an edit with no control of its own to show why it failed: the line under the list does.
  const report = (done: Promise<unknown>) =>
    done.then(
      (message) => typeof message === "string" && setError(message),
      (failure: unknown) => setError(errorMessage(failure)),
    );

  const editing = (id: string, edit: OptionEdit) => <O extends Option>(options: O[]) =>
    options.map((option) => (option.id === id ? { ...option, ...edit } : option));

  // Why the list as it stands would refuse the edit, or null.
  function refusal(id: string, edit: OptionEdit): string | null {
    const checked = parseOptionListSave(definition, toSave(editing(id, edit)(saved)));
    return checked.ok ? null : checked.message;
  }

  function update(id: string, edit: OptionEdit): Promise<string | null> {
    const refused = refusal(id, edit);
    if (refused) return Promise.resolve(refused);
    const apply = editing(id, edit);
    return enqueue(apply, (options) => saveList.mutateAsync(toSave(apply(options)))).then(() => null);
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

  function drop(id: string, choice?: DeleteChoice) {
    const without = <O extends Option>(options: O[]) => options.filter((option) => option.id !== id);
    const replacements = choice?.replacement ? { [id]: choice.replacement } : {};
    const cleared = choice?.clear ? [id] : [];
    void report(enqueue(without, (options) => saveList.mutateAsync(toSave(without(options), [id], replacements, cleared))));
  }

  async function remove(option: Option) {
    setError(null);
    try {
      const { clearable, ...users } = await fetchOptionUsages(definition, option.id);
      if (users.records + users.links === 0) drop(option.id);
      else setDeleting({ option, users, clearable });
    } catch (failure) {
      setError(errorMessage(failure));
    }
  }

  function add(input: string): Promise<string | null> {
    // A name added since in another tab still reaches the api, which refuses it with the same words.
    const name = parseOptionName(
      definition,
      { name: input },
      rows.map((row) => row.name),
    );
    if (!name.ok) return Promise.resolve(name.message);
    const row: OptionRow = { id: `adding-${nextKey.current + 1}`, name: name.value, position: rows.length, color: "", extras: {}, adding: true };
    return enqueue(
      (current) => [...current, row],
      () => addOption.mutateAsync(name.value),
    ).then(
      () => null,
      (failure: unknown) => errorMessage(failure),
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
    refusal,
    update,
    setColor: (id: string, color: string) => void report(update(id, { color })),
    move,
    remove,
    add,
    cancelDelete: () => setDeleting(null),
    confirmDelete: (choice: DeleteChoice) => {
      if (!deleting) return;
      drop(deleting.option.id, choice);
      setDeleting(null);
    },
  };
}

export type OptionListDraft = ReturnType<typeof useOptionListDraft>;
