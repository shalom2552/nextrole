import { countText, type OptionListDefinition, optionUsers } from "@nextrole/shared";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ColorOption } from "./OptionBadge";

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
  const [chosen, setChosen] = useState("");
  const singular = definition.labels.singular.toLowerCase();
  const hasChoice = candidates.length > 0 || clearable;
  const one = usages === 1;
  const users = optionUsers(definition.slug);
  const counted = countText(usages, users);
  const inUse = `${counted} ${one ? "uses" : "use"} it.`;
  const those = one ? `that ${users.singular}` : `those ${users.plural}`;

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
            <SelectValue placeholder="Choose one" />
          </SelectTrigger>
          <SelectContent position="popper" align="start" className="[--select-min:0px]">
            {clearable && (
              <>
                <SelectItem value={clearValue}>{`Clear from ${counted}`}</SelectItem>
                {candidates.length > 0 && <SelectSeparator />}
              </>
            )}
            {candidates.map((candidate) => (
              <SelectItem key={candidate.id} value={candidate.id}>
                <ColorOption name={candidate.name} hex={candidate.hex} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </ConfirmDialog>
  );
}
