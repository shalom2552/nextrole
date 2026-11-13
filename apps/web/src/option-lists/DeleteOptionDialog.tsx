import { type OptionListDefinition, usageText } from "@jobtracker/shared";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { OptionBadge } from "./OptionBadge";

export interface ReplacementCandidate {
  id: string;
  name: string;
  hex: string | undefined;
}

interface DeleteOptionDialogProps {
  definition: OptionListDefinition;
  name: string;
  usages: number;
  candidates: readonly ReplacementCandidate[];
  onConfirm: (replacementId: string) => void;
  onCancel: () => void;
}

export function DeleteOptionDialog({ definition, name, usages, candidates, onConfirm, onCancel }: DeleteOptionDialogProps) {
  const [replacement, setReplacement] = useState<string>();
  const singular = definition.labels.singular.toLowerCase();

  return (
    <ConfirmDialog
      open
      title={`Delete "${name}"?`}
      body={
        candidates.length > 0
          ? `${usageText(usages)} use it. Move them to:`
          : `${usageText(usages)} use it. Add and save another ${singular} first, so they have somewhere to go.`
      }
      confirmLabel="Delete"
      confirmDisabled={!replacement}
      onConfirm={() => replacement && onConfirm(replacement)}
      onCancel={onCancel}
    >
      {candidates.length > 0 && (
        <Select value={replacement} onValueChange={setReplacement}>
          <SelectTrigger aria-label="Replacement" className="mt-confirm-gap w-full">
            <SelectValue placeholder={`Choose a ${singular}`} />
          </SelectTrigger>
          <SelectContent position="popper" align="start" className="[--select-min:0px]">
            {candidates.map((candidate) => (
              <SelectItem key={candidate.id} value={candidate.id}>
                <OptionBadge name={candidate.name} hex={candidate.hex} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </ConfirmDialog>
  );
}
