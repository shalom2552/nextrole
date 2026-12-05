import { copy, type Dashboard, defaultDashboard, sameDashboard } from "@nextrole/shared";
import { useCallback, useState } from "react";
import { useUnsavedDraft } from "../components/UnsavedChangesGuard";
import { showUndoToast } from "../undo/undo";
import { useSaveDashboard } from "./api";

export interface DashboardDraft {
  draft: Dashboard | null;
  dirty: boolean;
  edit: () => void;
  change: (next: (draft: Dashboard) => Dashboard) => void;
  save: () => Promise<boolean>;
  discard: () => void;
  reset: () => void;
}

export function useDashboardDraft(saved: Dashboard | undefined): DashboardDraft {
  const [draft, setDraft] = useState<Dashboard | null>(null);
  const send = useSaveDashboard();
  const dirty = draft !== null && saved !== undefined && !sameDashboard(draft, saved);
  const write = async () => !dirty || send(draft);
  useUnsavedDraft({ unsaved: () => dirty, save: write });
  const change = useCallback((next: (draft: Dashboard) => Dashboard) => setDraft((current) => current && next(current)), []);
  const edit = useCallback(() => {
    if (saved) setDraft((current) => current ?? saved);
  }, [saved]);

  return {
    draft,
    dirty,
    edit,
    change,
    save: async () => {
      if (!(await write())) return false;
      setDraft(null);
      return true;
    },
    discard: () => {
      setDraft(null);
      if (dirty) showUndoToast(copy.dashboard.edit.discarded, () => setDraft(draft), { outsideJournal: true });
    },
    reset: () => change(() => defaultDashboard),
  };
}
