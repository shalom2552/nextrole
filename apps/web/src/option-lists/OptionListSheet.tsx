import type { OptionListDefinition } from "@jobtracker/shared";
import { useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DiscardChangesDialog } from "../components/DiscardChangesDialog";
import { UnsavedChangesGuard } from "../components/UnsavedChangesGuard";
import { useDirtySet } from "../hooks/use-dirty-set";
import { OptionListEditor } from "./OptionListEditor";

interface OptionListSheetProps {
  definition: OptionListDefinition;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function OptionListSheet({ definition, open, onOpenChange }: OptionListSheetProps) {
  const dirty = useDirtySet();
  const [confirming, setConfirming] = useState(false);

  function requestClose(next: boolean) {
    if (!next && dirty.any) setConfirming(true);
    else onOpenChange(next);
  }

  return (
    <>
      <Sheet open={open} onOpenChange={requestClose}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{definition.title}</SheetTitle>
            <SheetDescription className="sr-only">Edit the {definition.title.toLowerCase()} list.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-4">
            <OptionListEditor definition={definition} onDirtyChange={dirty.mark} />
          </div>
        </SheetContent>
      </Sheet>
      <DiscardChangesDialog
        open={confirming}
        onKeepEditing={() => setConfirming(false)}
        onDiscard={() => {
          setConfirming(false);
          onOpenChange(false);
        }}
      />
      <UnsavedChangesGuard when={open && dirty.any} />
    </>
  );
}
