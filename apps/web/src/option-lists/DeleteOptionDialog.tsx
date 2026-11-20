import { copy, type OptionListDefinition, type OptionUsers } from "@nextrole/shared";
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
  users: OptionUsers;
  clearable: boolean;
  candidates: readonly ReplacementCandidate[];
  onConfirm: (choice: DeleteChoice) => void;
  onCancel: () => void;
}

// Not an option id, so it never collides with a candidate.
const clearValue = "clear";

export function DeleteOptionDialog({ definition, name, users, clearable, candidates, onConfirm, onCancel }: DeleteOptionDialogProps) {
  const [chosen, setChosen] = useState("");
  const hasChoice = candidates.length > 0 || clearable;
  const text = copy.optionLists.deleteOption;

  return (
    <ConfirmDialog
      open
      title={text.confirmTitle(name)}
      body={hasChoice ? text.moveBody(users) : text.noReplacementBody(users, definition.labels)}
      confirmLabel={text.confirmButton}
      confirmDisabled={!chosen}
      onConfirm={() => chosen && onConfirm(chosen === clearValue ? { clear: true } : { replacement: chosen })}
      onCancel={onCancel}
    >
      {hasChoice && (
        <Select value={chosen} onValueChange={setChosen}>
          <SelectTrigger aria-label={text.replacementLabel} className="mt-confirm-gap w-full">
            <SelectValue placeholder={text.replacementPlaceholder} />
          </SelectTrigger>
          <SelectContent position="popper" align="start">
            {clearable && (
              <>
                <SelectItem value={clearValue}>{text.clear(users)}</SelectItem>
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
