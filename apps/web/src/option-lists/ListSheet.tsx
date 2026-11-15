import { entityTypes, isBuiltInList, type OptionListRef } from "@jobtracker/shared";
import { LockIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAllCustomFields } from "../custom-fields/api";
import { SwitchRow } from "../custom-fields/FieldSettings";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { useDeleteList, useListDefinition } from "./api";
import { ListNameRow } from "./ListEditView";
import { useListColored, useSetListColored } from "./colors";
import { OptionListDialogView } from "./OptionListEditor";
import { listUsage } from "./usage";

interface ListSheetProps {
  listRef: OptionListRef | null;
  onClose: () => void;
}

const messageOf = (failure: unknown) => (failure instanceof Error ? failure.message : "Couldn't save.");

// The sheet keeps the last list it showed while it closes.
export function ListSheet({ listRef, onClose }: ListSheetProps) {
  const [shown, setShown] = useState<OptionListRef | null>(listRef);
  if (listRef && listRef !== shown) setShown(listRef);
  const current = listRef ?? shown;
  const definition = useListDefinition(current ?? "");
  return (
    <ResponsiveDialog open={listRef !== null} onOpenChange={(open) => !open && onClose()} title={definition.title || "List"} autoFocus={false} titleIcon={current && isBuiltInList(current) ? <BuiltInMark /> : undefined}>
      {current && <ListSheetView listRef={current} onClose={onClose} />}
    </ResponsiveDialog>
  );
}

function BuiltInMark() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="img" aria-label="Built-in list" className="inline-flex shrink-0">
          <LockIcon aria-hidden className="size-icon text-faint" />
        </span>
      </TooltipTrigger>
      <TooltipContent>Built-in list</TooltipContent>
    </Tooltip>
  );
}

function ListSheetView({ listRef, onClose }: { listRef: OptionListRef; onClose: () => void }) {
  const definition = useListDefinition(listRef);
  const builtIn = isBuiltInList(listRef);
  const remove = useDeleteList();
  const custom = useAllCustomFields(entityTypes);
  const colored = useListColored(definition);
  const setColored = useSetListColored(definition);
  const [refusal, setRefusal] = useState<string | null>(null);
  const users = listUsage(entityTypes, custom).get(listRef) ?? [];

  async function erase() {
    setRefusal(null);
    try {
      await remove.mutateAsync(listRef);
      onClose();
    } catch (failure) {
      setRefusal(messageOf(failure));
    }
  }

  const header = (
    <div className="flex flex-col pb-option-row-y">
      {!builtIn && <ListNameRow listRef={listRef} />}
      {definition.color === "palette" && (
        <SwitchRow
          label="Color"
          value={colored}
          onSave={setColored}
        />
      )}
    </div>
  );

  const usedBy = (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pt-option-row-y text-help text-muted-foreground">
      <span>Used by</span>
      {users.length === 0 && <span className="text-faint">Not used</span>}
      {users.map((user) => (
        <span key={`${user.group}/${user.label}`} className="rounded-full bg-muted px-2 py-0.5">
          {user.group} · {user.label}
        </span>
      ))}
    </div>
  );

  const footer = !builtIn && (
    <>
      {refusal && (
        <p role="alert" className="mr-auto self-center text-caption text-destructive">
          {refusal}
        </p>
      )}
      <Button variant="destructive" disabled={remove.isPending} onClick={() => void erase()}>
        <Trash2Icon data-icon="inline-start" />
        Delete
      </Button>
    </>
  );

  return <OptionListDialogView definition={definition} header={header} after={usedBy} footer={footer} />;
}
