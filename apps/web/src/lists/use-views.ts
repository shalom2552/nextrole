import { allViewKey, type EntityType, type ListState, type SavedView, copy, viewState } from "@nextrole/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { LoadingQuery } from "../api/query-client";
import { useCreateView, useDeleteView, useReorderViews, useUpdateView } from "../views/api";
import type { ListStateHandle } from "./use-list-state";

export interface ViewsHandle {
  views: LoadingQuery<readonly SavedView[]>;
  current: string | null;
  fixed: boolean;
  dirty: boolean;
  storable: boolean;
  loose: boolean;
  saving: ListState;
  switchTo: (id: string | null) => unknown;
  save: () => Promise<void>;
  saveAsNew: () => Promise<SavedView>;
  reset: () => void;
  rename: (id: string, name: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  reorder: (tabs: readonly (string | null)[], madeDefault?: boolean) => Promise<void>;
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
  const { mutateAsync: sendOrder } = useReorderViews(type);
  const { current, fixed, dirty, storable, loose, saving, show, pin, reset, settleAfter, forget } = list;
  const view = list.viewQuery.data;
  const loaded = views.data;

  const save = useCallback(async () => {
    if (!view) throw new Error("No view to save into.");
    const settle = settleAfter();
    const state = viewState({ ...view, state: saving });
    const filtered = JSON.stringify(state.filters) !== JSON.stringify(viewState(view).filters);
    const { data: saved } = await update({ id: view.id, patch: { state }, filtered });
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

  const reorder = useCallback(
    async (tabs: readonly (string | null)[], madeDefault = false) => {
      const all = loaded?.find(({ key }) => key === allViewKey)?.id;
      pin();
      await sendOrder({ ids: tabs.flatMap((id) => id ?? all ?? []), madeDefault });
    },
    [loaded, pin, sendOrder],
  );

  return useMemo(
    () => ({ views, current, fixed, dirty, storable, loose, saving, switchTo: show, save, saveAsNew, reset, rename, remove, reorder }),
    [views, current, fixed, dirty, storable, loose, saving, show, save, saveAsNew, reset, rename, remove, reorder],
  );
}
