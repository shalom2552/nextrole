import { copy } from "@nextrole/shared";
import { ConfirmDialog } from "./ConfirmDialog";

interface DiscardChangesDialogProps {
  open: boolean;
  onKeepEditing: () => void;
  onDiscard: () => void;
}

export function DiscardChangesDialog({ open, onKeepEditing, onDiscard }: DiscardChangesDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      title={copy.common.components.discardChanges.title}
      body={copy.common.components.discardChanges.confirmBody}
      confirmLabel={copy.common.components.discardChanges.confirmButton}
      cancelLabel={copy.common.components.discardChanges.cancelButton}
      purpose="discard"
      cancelToField
      onConfirm={onDiscard}
      onCancel={onKeepEditing}
    />
  );
}
