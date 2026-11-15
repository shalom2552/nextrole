import { entityTypes, isBuiltInList, type OptionListRef } from "@jobtracker/shared";
import { LockIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAllCustomFields } from "../custom-fields/api";
import { LinkRowList } from "../components/LinkRows";
import { DialogViewBody, ResponsiveDialog } from "../components/ResponsiveDialog";
import { TitledCard } from "../components/TitledCard";
import { useDeleteList, useListDefinition } from "./api";
import { ListTitleField } from "./ListEditView";
import { OptionListRows } from "./OptionListRows";
import { listUsage } from "./usage";
import { useOptionListDraft } from "./use-option-list-draft";
import { errorMessage } from "../api/client";
import { ErrorText } from "../components/ErrorText";

interface ListSheetProps {
  listRef: OptionListRef | null;
  onClose: () => void;
}

// The sheet keeps the last list it showed while it closes.
export function ListSheet({ listRef, onClose }: ListSheetProps) {
  const [shown, setShown] = useState<OptionListRef | null>(listRef);
  if (listRef && listRef !== shown) setShown(listRef);
  const current = listRef ?? shown;
  const definition = useListDefinition(current ?? "");
  const builtIn = current !== null && isBuiltInList(current);
  return (
    <ResponsiveDialog
      key={current ?? undefined}
      side
      open={listRef !== null}
      onOpenChange={(open) => !open && onClose()}
      title={definition.title || "List"}
      heading={current && !builtIn ? <ListTitleField listRef={current} /> : undefined}
      autoFocus={false}
      titleIcon={builtIn ? <BuiltInMark /> : undefined}
    >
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
  const draft = useOptionListDraft(definition);
  const builtIn = isBuiltInList(listRef);
  const remove = useDeleteList();
  const custom = useAllCustomFields(entityTypes);
  const [refusal, setRefusal] = useState<string | null>(null);
  const users = listUsage(entityTypes, custom).get(listRef) ?? [];

  async function erase() {
    setRefusal(null);
    try {
      await remove.mutateAsync(listRef);
      onClose();
    } catch (failure) {
      setRefusal(errorMessage(failure));
    }
  }

  const footer = !builtIn && (
    <>
      {refusal && <ErrorText className="mr-auto self-center">{refusal}</ErrorText>}
      <Button variant="destructive" disabled={remove.isPending} onClick={() => void erase()}>
        <Trash2Icon data-icon="inline-start" />
        Delete
      </Button>
    </>
  );

  return (
    <DialogViewBody footer={footer}>
      <div className="flex flex-col gap-cards">
        <TitledCard title="Options" level={3} count={draft.rows.length} flush>
          <OptionListRows draft={draft} />
        </TitledCard>
        <TitledCard title="Used by" level={3} count={users.length} flush>
          {users.length > 0 ? (
            <LinkRowList rows={users.map((user) => ({ key: `${user.group}/${user.label}`, to: user.to, label: user.label, note: user.group }))} />
          ) : (
            <p className="px-card py-option-row-y text-body text-muted-foreground">Not used by any field.</p>
          )}
        </TitledCard>
      </div>
    </DialogViewBody>
  );
}
