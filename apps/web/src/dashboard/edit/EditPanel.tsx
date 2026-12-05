import { copy } from "@nextrole/shared";
import { CheckIcon, PlusIcon, RotateCcwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EditPanelProps {
  onAdd: () => void;
  onReset: () => void;
  onDiscard: () => void;
  onSave: () => void;
}

const words = copy.dashboard.edit;

export function EditPanel({ onAdd, onReset, onDiscard, onSave }: EditPanelProps) {
  return (
    <div data-slot="dashboard-panel" className="flex flex-wrap gap-buttons px-edge pt-edge">
      <Button variant="outline" onClick={onAdd}>
        <PlusIcon aria-hidden />
        {words.addWidget}
      </Button>
      <Button variant="outline" onClick={onReset}>
        <RotateCcwIcon aria-hidden />
        {words.reset}
      </Button>
      <Button variant="outline" onClick={onDiscard}>
        {words.discard}
      </Button>
      <Button onClick={onSave}>
        <CheckIcon aria-hidden />
        {words.save}
      </Button>
    </div>
  );
}
