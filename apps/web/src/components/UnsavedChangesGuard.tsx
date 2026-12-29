import { type RegisteredRouter, type ShouldBlockFn, useBlocker } from "@tanstack/react-router";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { DiscardChangesDialog } from "./DiscardChangesDialog";

interface UnsavedDraft {
  unsaved: () => boolean;
  save: () => Promise<boolean>;
  asks?: boolean;
}

const DraftsContext = createContext<Set<UnsavedDraft> | null>(null);
const SavingToLeaveContext = createContext(false);
const KeptContext = createContext<Set<() => void> | null>(null);

export function useSavingToLeave(): boolean {
  return useContext(SavingToLeaveContext);
}

export function useUnsavedDraft(draft: UnsavedDraft) {
  const drafts = useContext(DraftsContext);
  const current = useRef(draft);
  current.current = draft;
  useEffect(() => {
    if (!drafts) return;
    const entry: UnsavedDraft = {
      unsaved: () => current.current.unsaved(),
      save: () => current.current.save(),
      get asks() {
        return current.current.asks === true;
      },
    };
    drafts.add(entry);
    return () => {
      drafts.delete(entry);
    };
  }, [drafts]);
}

export function useLeaveKept(kept: () => void) {
  const listeners = useContext(KeptContext);
  const current = useRef(kept);
  current.current = kept;
  useEffect(() => {
    if (!listeners) return;
    const entry = () => current.current();
    listeners.add(entry);
    return () => {
      listeners.delete(entry);
    };
  }, [listeners]);
}

interface UnsavedChangesGuardProps {
  when?: boolean;
  saveOnLeave?: boolean;
  children?: ReactNode;
}

export function UnsavedChangesGuard({ when = false, saveOnLeave = false, children }: UnsavedChangesGuardProps) {
  const [drafts] = useState(() => new Set<UnsavedDraft>());
  const [keptListeners] = useState(() => new Set<() => void>());
  const [saving, setSaving] = useState(false);
  const pageDirty = useRef(when);
  pageDirty.current = when;

  const pending = useCallback(() => [...drafts].filter((draft) => draft.unsaved()), [drafts]);
  const unsaved = useCallback(() => pageDirty.current || pending().length > 0, [pending]);
  const lost = useCallback(() => pageDirty.current || pending().some((draft) => draft.asks), [pending]);

  const shouldBlockFn = useCallback<ShouldBlockFn>(
    async ({ current, next }) => {
      if (current.pathname === next.pathname) return false;
      if (!saveOnLeave) return unsaved();
      const toSave = pending();
      if (toSave.length === 0) return pageDirty.current;
      setSaving(true);
      try {
        const saved = await Promise.all(toSave.map((draft) => draft.save()));
        return saved.includes(false) || pageDirty.current;
      } finally {
        setSaving(false);
      }
    },
    [saveOnLeave, unsaved, pending],
  );

  const blocker = useBlocker<RegisteredRouter, true>({ shouldBlockFn, enableBeforeUnload: saveOnLeave ? lost : unsaved, withResolver: true });
  const open = blocker.status === "blocked";

  useEffect(() => {
    if (!saveOnLeave) return;
    function onHide() {
      if (document.visibilityState === "hidden") for (const draft of pending()) void draft.save();
    }
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [saveOnLeave, pending]);

  const keepEditing = () => {
    if (!open) return;
    blocker.reset();
    for (const kept of keptListeners) kept();
  };
  const guarded = (
    <DraftsContext.Provider value={drafts}>
      <KeptContext.Provider value={keptListeners}>
        {children}
        <DiscardChangesDialog open={open} onKeepEditing={keepEditing} onDiscard={() => open && blocker.proceed()} />
      </KeptContext.Provider>
    </DraftsContext.Provider>
  );
  return saveOnLeave ? <SavingToLeaveContext.Provider value={saving}>{guarded}</SavingToLeaveContext.Provider> : guarded;
}
