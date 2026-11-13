import { Trash2Icon } from "lucide-react";
import { type OptionListDefinition, usageText } from "@jobtracker/shared";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
    <AlertDialog open onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Trash2Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>Delete "{name}"?</AlertDialogTitle>
          <AlertDialogDescription>
            {candidates.length > 0
              ? `${usageText(usages)} use it. Move them to:`
              : `${usageText(usages)} use it. Add and save another ${singular} first, so they have somewhere to go.`}
          </AlertDialogDescription>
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
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={!replacement}
            onClick={() => replacement && onConfirm(replacement)}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
