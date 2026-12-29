import { copy, doneFieldOf, type OptionListDefinition, type OptionUsers, taskType } from "@nextrole/shared";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ChoicePicker } from "../components/ChoiceField";
import { PickerTrigger } from "../components/picker/PickerTrigger";
import { useCustomFields } from "../custom-fields/api";
import { ColorDot } from "./OptionBadge";
import type { OptionListDraft } from "./use-option-list-draft";

export interface ReplacementCandidate {
  id: string;
  name: string;
  hex: string | undefined;
}

export type DeleteChoice = { replacement: string; clear?: undefined } | { clear: true; replacement?: undefined };

interface DeleteOptionDialogProps {
  definition: OptionListDefinition;
  name: string;
  doneBy: string | undefined;
  users: OptionUsers;
  clearable: boolean;
  candidates: readonly ReplacementCandidate[];
  onConfirm: (choice: DeleteChoice) => void;
  onCancel: () => void;
}

const clearValue = "clear";

export function DeleteOptionDialog({ definition, name, doneBy, users, clearable, candidates, onConfirm, onCancel }: DeleteOptionDialogProps) {
  const [chosen, setChosen] = useState<string | null>(null);
  const hasChoice = candidates.length > 0 || clearable;
  const text = copy.optionLists.deleteOption;
  const choices = [
    ...(clearable ? [{ value: clearValue, label: text.clear(users) }] : []),
    ...candidates.map((candidate) => ({ value: candidate.id, label: candidate.name, lead: candidate.hex && <ColorDot hex={candidate.hex} className="size-option-dot" /> })),
  ];
  const chosenHex = candidates.find((candidate) => candidate.id === chosen)?.hex;

  return (
    <ConfirmDialog
      open
      title={text.confirmTitle(name)}
      body={[hasChoice ? text.moveBody(users) : text.noReplacementBody(users, definition.labels), doneBy && text.endsDone(doneBy)].filter(Boolean).join(" ")}
      confirmLabel={text.confirmButton}
      confirmDisabled={!chosen}
      onConfirm={() => chosen && onConfirm(chosen === clearValue ? { clear: true } : { replacement: chosen })}
      onCancel={onCancel}
    >
      {hasChoice && (
        <ChoicePicker
          label={text.replacementLabel}
          value={chosen}
          choices={choices}
          onPick={setChosen}
          trigger={(open) => (
            <PickerTrigger
              role="combobox"
              aria-label={text.replacementLabel}
              aria-expanded={open}
              text={choices.find((choice) => choice.value === chosen)?.label}
              placeholder={text.replacementPlaceholder}
              leading={chosenHex && <ColorDot hex={chosenHex} className="size-option-dot" />}
              className="mt-confirm-gap"
            />
          )}
        />
      )}
    </ConfirmDialog>
  );
}

interface DraftDeleteDialogProps {
  draft: OptionListDraft;
  onCancel?: () => void;
  onConfirm?: (choice: DeleteChoice) => void;
}

function useDoneBy(list: string, option: string | undefined): string | undefined {
  const field = doneFieldOf(useCustomFields(taskType).data ?? []);
  return field && field.list === list && field.done === option ? field.label : undefined;
}

export function DraftDeleteDialog({ draft, onCancel, onConfirm }: DraftDeleteDialogProps) {
  const doneBy = useDoneBy(draft.definition.slug, draft.deleting?.option.id);
  if (!draft.deleting) return null;
  return (
    <DeleteOptionDialog
      definition={draft.definition}
      name={draft.deleting.option.name}
      doneBy={doneBy}
      users={draft.deleting.users}
      clearable={draft.deleting.clearable}
      candidates={draft.candidates}
      onCancel={() => {
        onCancel?.();
        draft.cancelDelete();
      }}
      onConfirm={(choice) => {
        onConfirm?.(choice);
        draft.confirmDelete(choice);
      }}
    />
  );
}
