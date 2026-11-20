import { asSaved, type EntityType, type SavedView, copy } from "@nextrole/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { LoadingQuery } from "../api/query-client";
import { useCreateView, useDeleteView, useUpdateView } from "../views/api";
import type { ListStateHandle } from "./use-list-state";

// The writes reject on failure, leaving the list as it was, so the caller can show why.
export interface ViewsHandle {
  views: LoadingQuery<readonly SavedView[]>;
  current: string | null;
  dirty: boolean;
  switchTo: (id: string | null) => void;
  save: () => Promise<void>;
  // Resolves with the new view, so its name can open for editing.
  saveAsNew: () => Promise<SavedView>;
  reset: () => void;
  rename: (id: string, name: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

const viewName = (n: number) => copy.lists.views.defaultName(n);

function freeViewName(views: readonly SavedView[]): string {
  const taken = new Set(views.map(({ name }) => name.toLowerCase()));
  let n = 1;
  while (taken.has(viewName(n).toLowerCase())) n++;
  return viewName(n);
}

export function useViews(type: EntityType, views: LoadingQuery<readonly SavedView[]>, list: ListStateHandle): ViewsHandle {
  const { mutateAsync: create } = useCreateView(type);
  const { mutateAsync: update } = useUpdateView(type);
  const { mutateAsync: deleteView } = useDeleteView(type);
  const { current, dirty, live, show, reset, settleAfter, forget } = list;
  const view = list.viewQuery.data;
  const loaded = views.data;

  const save = useCallback(async () => {
    if (!view) throw new Error("No view to save into.");
    const settle = settleAfter();
    const { data: saved } = await update({ id: view.id, patch: { state: asSaved(live) } });
    await settle(saved);
  }, [view, live, update, settleAfter]);

  const saveAsNew = useCallback(async () => {
    if (!loaded) throw new Error("The views are not loaded.");
    const settle = settleAfter();
    const { data: created } = await create({ name: freeViewName(loaded), state: asSaved(live) });
    await settle(created);
    return created;
  }, [loaded, live, create, settleAfter]);

  const rename = useCallback(
    async (id: string, name: string) => {
      await update({ id, patch: { name } });
    },
    [update],
  );

  // The current view just deleted: when an undo brings it back while the list is still on All, the list returns to it,
  // so Undo puts back what the delete took.
  const [deleted, setDeleted] = useState<string | null>(null);
  if (deleted !== null && current !== null) setDeleted(null);
  const restored = deleted !== null && current === null && loaded?.some((saved) => saved.id === deleted);
  useEffect(() => {
    if (!restored || deleted === null) return;
    setDeleted(null);
    show(deleted);
  }, [restored, deleted, show]);

  const remove = useCallback(
    async (id: string) => {
      await deleteView(id);
      await forget(id);
      if (id === current) setDeleted(id);
    },
    [deleteView, forget, current],
  );

  return useMemo(
    () => ({ views, current, dirty, switchTo: show, save, saveAsNew, reset, rename, remove }),
    [views, current, dirty, show, save, saveAsNew, reset, rename, remove],
  );
}
