import { type RegisteredRouter, type ShouldBlockFn, useBlocker } from "@tanstack/react-router";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { DiscardChangesDialog } from "./DiscardChangesDialog";

// A value typed into a field and not saved yet, as the nearest guard sees it. Read when the user leaves, not on render,
// so a draft typed a moment ago counts.
export interface UnsavedDraft {
  unsaved: () => boolean;
  // Saves it; true once saved.
  save: () => Promise<boolean>;
}

const DraftsContext = createContext<Set<UnsavedDraft> | null>(null);
const SavingToLeaveContext = createContext(false);

// True while leaving waits for a value still being typed to save, so the page can say so.
export function useSavingToLeave(): boolean {
  return useContext(SavingToLeaveContext);
}

// Puts a draft under the nearest guard. `save` answers false for one that cannot save itself (a dialog's form), so
// leaving asks.
export function useUnsavedDraft(draft: UnsavedDraft) {
  const drafts = useContext(DraftsContext);
  const current = useRef(draft);
  current.current = draft;
  useEffect(() => {
    if (!drafts) return;
    const entry: UnsavedDraft = { unsaved: () => current.current.unsaved(), save: () => current.current.save() };
    drafts.add(entry);
    return () => {
      drafts.delete(entry);
    };
  }, [drafts]);
}

interface UnsavedChangesGuardProps {
  // Unsaved changes the page holds itself (a draft record).
  when?: boolean;
  // Fields here save on their own, so leaving saves their drafts first and asks only if one cannot be saved. Without
  // it, leaving with a draft asks.
  saveOnLeave?: boolean;
  children?: ReactNode;
}

// Asks before the page is left (a link, Back, closing the tab) while it holds unsaved changes. The shell puts one with
// `saveOnLeave` around every page, so Settings, sheets and record pages all save a value still being typed; a page
// whose values wait for its own Save (the New page) nests one without, and its fields register there instead.
export function UnsavedChangesGuard({ when = false, saveOnLeave = false, children }: UnsavedChangesGuardProps) {
  const [drafts] = useState(() => new Set<UnsavedDraft>());
  const [saving, setSaving] = useState(false);
  const pageDirty = useRef(when);
  pageDirty.current = when;

  const pending = useCallback(() => [...drafts].filter((draft) => draft.unsaved()), [drafts]);
  const unsaved = useCallback(() => pageDirty.current || pending().length > 0, [pending]);

  const shouldBlockFn = useCallback<ShouldBlockFn>(async ({ current, next }) => {
    // Still on the page: Back closing a phone's sheet, or a list setting. Nothing is left behind.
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
  }, [saveOnLeave, unsaved, pending]);

  // Type arguments pin the options form; the overloads that take a bare function or `condition` are deprecated.
  const blocker = useBlocker<RegisteredRouter, true>({ shouldBlockFn, enableBeforeUnload: unsaved, withResolver: true });
  const open = blocker.status === "blocked";

  // A phone app that goes to the background may be closed without another event, so its drafts save as it leaves.
  useEffect(() => {
    if (!saveOnLeave) return;
    function onHide() {
      if (document.visibilityState === "hidden") for (const draft of pending()) void draft.save();
    }
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [saveOnLeave, pending]);

  const guarded = (
    <DraftsContext.Provider value={drafts}>
      {children}
      <DiscardChangesDialog open={open} onKeepEditing={() => open && blocker.reset()} onDiscard={() => open && blocker.proceed()} />
    </DraftsContext.Provider>
  );
  return saveOnLeave ? <SavingToLeaveContext.Provider value={saving}>{guarded}</SavingToLeaveContext.Provider> : guarded;
}
