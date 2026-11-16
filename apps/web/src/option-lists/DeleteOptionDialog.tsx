import { type OptionListDefinition, usageText } from "@jobtracker/shared";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { OptionBadge } from "./OptionBadge";

export interface ReplacementCandidate {
  id: string;
  name: string;
  hex: string | undefined;
}

export type DeleteChoice = { replacement: string; clear?: undefined } | { clear: true; replacement?: undefined };

interface DeleteOptionDialogProps {
  definition: OptionListDefinition;
  name: string;
  usages: number;
  clearable: boolean;
  candidates: readonly ReplacementCandidate[];
  onConfirm: (choice: DeleteChoice) => void;
  onCancel: () => void;
}

// Not an option id, so it never collides with a candidate.
const clearValue = "clear";

export function DeleteOptionDialog({ definition, name, usages, clearable, candidates, onConfirm, onCancel }: DeleteOptionDialogProps) {
  const [chosen, setChosen] = useState<string>();
  const singular = definition.labels.singular.toLowerCase();
  const hasChoice = candidates.length > 0 || clearable;
  const one = usages === 1;
  const inUse = `${usageText(usages)} ${one ? "uses" : "use"} it.`;
  const those = one ? "that record" : "those records";

  return (
    <ConfirmDialog
      open
      title={`Delete “${name}”?`}
      body={
        hasChoice
          ? `${inUse} Move ${those} to:`
          : `${inUse} Add and save another ${singular} first, so ${those} ${one ? "has" : "have"} somewhere to go.`
      }
      confirmLabel="Delete"
      confirmDisabled={!chosen}
      onConfirm={() => chosen && onConfirm(chosen === clearValue ? { clear: true } : { replacement: chosen })}
      onCancel={onCancel}
    >
      {hasChoice && (
        <Select value={chosen} onValueChange={setChosen}>
          <SelectTrigger aria-label="Replacement" className="mt-confirm-gap w-full">
            <SelectValue placeholder={`Choose a ${singular}`} />
          </SelectTrigger>
          <SelectContent position="popper" align="start" className="[--select-min:0px]">
            {clearable && (
              <>
                <SelectItem value={clearValue}>{`Clear from ${usageText(usages)}`}</SelectItem>
                {candidates.length > 0 && <SelectSeparator />}
              </>
            )}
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
