import { Button } from "@/components/ui/button";
import { CardFooter } from "@/components/ui/card";

interface CardSaveFooterProps {
  dirty: boolean;
  saving: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: () => void;
}

export function CardSaveFooter({ dirty, saving, error, onCancel, onSave }: CardSaveFooterProps) {
  return (
    <CardFooter className="justify-end gap-2 border-t">
      {error && <p className="mr-auto text-sm text-destructive">{error}</p>}
      <Button variant="outline" disabled={!dirty || saving} onClick={onCancel}>
        Cancel
      </Button>
      <Button disabled={!dirty || saving} onClick={onSave}>
        {saving ? "Saving..." : "Save"}
      </Button>
    </CardFooter>
  );
}
