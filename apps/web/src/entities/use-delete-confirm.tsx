import type { EntityReferences } from "@nextrole/shared";
import { type ReactNode, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { showErrorToast } from "../undo/undo";
import { lossText } from "./loss-text";

interface DeleteConfirm {
  references: () => Promise<EntityReferences>;
  // Asks even when nothing else goes: a bulk delete's records may be out of sight.
  alwaysAsk: boolean;
  count: number;
  // The dialog closes when the records it deletes change, since its counts were for the old ones.
  subject: string;
  title: string;
  confirmLabel: string;
  failed: string;
  deleteNow: () => void;
}

export function useDeleteConfirm({ references, alwaysAsk, count, subject, title, confirmLabel, failed, deleteNow }: DeleteConfirm): { start: () => Promise<void>; checking: boolean; dialog: ReactNode } {
  // Kept after the dialog closes, so it does not go blank as it fades out.
  const [found, setFound] = useState<EntityReferences | null>(null);
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  if (openFor !== null && openFor !== subject) setOpenFor(null);
  const open = openFor === subject;
  const close = () => setOpenFor(null);

  async function start() {
    if (checking) return;
    setChecking(true);
    const asked = subject;
    try {
      const answer = await references();
      if (!alwaysAsk && lossText(answer) === null) return deleteNow();
      setFound(answer);
      setOpenFor(asked);
    } catch (error) {
      showErrorToast(error, failed);
    } finally {
      setChecking(false);
    }
  }

  const dialog = (
    <ConfirmDialog
      open={open}
      title={title}
      body={found && lossText(found, count)}
      confirmLabel={confirmLabel}
      onConfirm={() => {
        close();
        deleteNow();
      }}
      onCancel={close}
    />
  );
  return { start, checking, dialog };
}
