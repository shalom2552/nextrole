import { copy } from "@nextrole/shared";
import { Button } from "@/components/ui/button";
import { DialogViewBody } from "../components/ResponsiveDialog";

// What a field's sheet or its convert view shows once the field is deleted (an undo or another tab).
export function FieldGoneView({ onClose }: { onClose: () => void }) {
  return (
    <DialogViewBody footer={<Button variant="outline" onClick={onClose}>{copy.common.close}</Button>}>
      <p className="text-body text-muted-foreground">{copy.fields.sheet.gone}</p>
    </DialogViewBody>
  );
}
