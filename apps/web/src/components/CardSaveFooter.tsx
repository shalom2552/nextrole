import { Button } from "@/components/ui/button";
import { CardFooter } from "@/components/ui/card";

interface CardSaveFooterProps {
  dirty: boolean;
  saving: boolean;
  error: string | null;
  // Defaults to having edits to cancel.
  cancelEnabled?: boolean;
  onCancel: () => void;
  onSave: () => void;
}

export function CardSaveFooter({ dirty, saving, error, cancelEnabled = dirty && !saving, onCancel, onSave }: CardSaveFooterProps) {
  return (
    <CardFooter className="justify-end gap-buttons border-t">
      {error && <p className="mr-auto text-body text-destructive">{error}</p>}
      <Button variant="outline" disabled={!cancelEnabled} onClick={onCancel}>
        Cancel
      </Button>
      <Button disabled={!dirty || saving} onClick={onSave}>
        {saving ? "Saving..." : "Save"}
      </Button>
    </CardFooter>
  );
}
