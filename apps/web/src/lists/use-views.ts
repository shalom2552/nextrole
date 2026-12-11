import { type EntityType, type ListState, type SavedView, copy, viewState } from "@nextrole/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { LoadingQuery } from "../api/query-client";
import { useCreateView, useDeleteView, useUpdateView } from "../views/api";
import type { ListStateHandle } from "./use-list-state";

export interface ViewsHandle {
  views: LoadingQuery<readonly SavedView[]>;
  current: string | null;
  fixed: boolean;
  dirty: boolean;
  storable: boolean;
  loose: boolean;
  saving: ListState;
  switchTo: (id: string | null) => void;
  save: () => Promise<void>;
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
  const { current, fixed, dirty, storable, loose, saving, show, reset, settleAfter, forget } = list;
  const view = list.viewQuery.data;
  const loaded = views.data;

  const save = useCallback(async () => {
    if (!view) throw new Error("No view to save into.");
    const settle = settleAfter();
    const state = viewState({ ...view, state: saving });
    const filtered = JSON.stringify(state.filters) !== JSON.stringify(viewState(view).filters);
    const { data: saved } = await update({ id: view.id, patch: { state }, ...(filtered && { said: copy.lists.views.filtersChanged(view.key === null ? view.name : copy.lists.views.all) }) });
    await settle(saved);
  }, [view, saving, update, settleAfter]);

  const saveAsNew = useCallback(async () => {
    if (!loaded) throw new Error("The views are not loaded.");
    const settle = settleAfter();
    const { data: created } = await create({ name: freeViewName(loaded), state: saving });
    await settle(created);
    return created;
  }, [loaded, saving, create, settleAfter]);

  const rename = useCallback(
    async (id: string, name: string) => {
      await update({ id, patch: { name } });
    },
    [update],
  );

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
    () => ({ views, current, fixed, dirty, storable, loose, saving, switchTo: show, save, saveAsNew, reset, rename, remove }),
    [views, current, fixed, dirty, storable, loose, saving, show, save, saveAsNew, reset, rename, remove],
  );
}
