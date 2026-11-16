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
      title="Discard unsaved changes?"
      body="Your edits haven't been saved."
      confirmLabel="Discard"
      cancelLabel="Keep editing"
      purpose="discard"
      cancelToField
      onConfirm={onDiscard}
      onCancel={onKeepEditing}
    />
  );
}
