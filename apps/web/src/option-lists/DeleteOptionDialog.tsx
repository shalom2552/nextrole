import { type OptionListDefinition, type OptionUsers, optionUsersText } from "@nextrole/shared";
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
  const singular = definition.labels.singular.toLowerCase();
  const hasChoice = candidates.length > 0 || clearable;
  const one = users.records + users.links === 1;
  const counted = optionUsersText(users);
  const inUse = `${counted} ${one ? "uses" : "use"} it.`;
  const those = one ? `that ${users.links ? "link" : "record"}` : users.records && users.links ? "them" : `those ${users.links ? "links" : "records"}`;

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
          <SelectContent position="popper" align="start">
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
