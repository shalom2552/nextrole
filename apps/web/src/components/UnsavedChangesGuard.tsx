import { useBlocker } from "@tanstack/react-router";
import { DiscardChangesDialog } from "./DiscardChangesDialog";

export function UnsavedChangesGuard({ when }: { when: boolean }) {
  const blocker = useBlocker({ shouldBlockFn: () => when, enableBeforeUnload: () => when, withResolver: true });
  const open = blocker.status === "blocked";

  return (
    <DiscardChangesDialog
      open={open}
      onKeepEditing={() => open && blocker.reset()}
      onDiscard={() => open && blocker.proceed()}
    />
  );
}
