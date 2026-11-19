import { copy, entityTypes, isBuiltInList, type OptionListRef } from "@nextrole/shared";
import { LockIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAllCustomFields } from "../custom-fields/api";
import { CardRow } from "../components/CardRow";
import { IconMark } from "../components/IconMark";
import { LinkRows } from "../components/LinkRows";
import { SectionDescription } from "../components/Page";
import { DialogViewBody, ResponsiveDialog } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { useDeleteList, useListDefinition } from "./api";
import { ListTitleField } from "./ListEditView";
import { OptionsGroup } from "./OptionListEditor";
import { listUsage } from "./usage";
import { useOptionListDraft } from "./use-option-list-draft";
import { errorMessage } from "../api/client";
import { ErrorText } from "../components/ErrorText";
import { Loaded } from "../components/LoadError";
import { Skeleton } from "@/components/ui/skeleton";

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
      routed
      open={listRef !== null}
      onOpenChange={(open) => !open && onClose()}
      title={definition.title || copy.optionLists.sheet.fallbackTitle}
      heading={current && !builtIn ? <ListTitleField listRef={current} /> : undefined}
      autoFocus={false}
      titleIcon={builtIn ? <IconMark label={copy.optionLists.sheet.builtInLabel} icon={LockIcon} /> : undefined}
    >
      {current && <ListSheetView listRef={current} onClose={onClose} />}
    </ResponsiveDialog>
  );
}

function ListSheetView({ listRef, onClose }: { listRef: OptionListRef; onClose: () => void }) {
  const definition = useListDefinition(listRef);
  const draft = useOptionListDraft(definition);
  const builtIn = isBuiltInList(listRef);
  const remove = useDeleteList();
  const custom = useAllCustomFields(entityTypes);
  const [refusal, setRefusal] = useState<string | null>(null);
  const users = custom.data && (listUsage(entityTypes, custom.data).get(listRef) ?? []);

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
    <Button variant="destructive" disabled={remove.isPending} onClick={() => void erase()}>
      <Trash2Icon data-icon="inline-start" />
      {copy.optionLists.sheet.deleteButton}
    </Button>
  );

  return (
    <DialogViewBody footer={footer} note={refusal && <ErrorText>{refusal}</ErrorText>}>
      <div className="flex flex-col gap-cards">
        {definition.hint && <SectionDescription>{definition.hint}</SectionDescription>}
        <OptionsGroup draft={draft} />
        <RowGroup title={copy.optionLists.sheet.usedByTitle}>
          <Loaded
            query={custom}
            title={copy.optionLists.sheet.fieldsLoadError}
            inline
            className="px-card py-option-row-y"
            loading={<Skeleton role="status" aria-label={copy.common.loadingLabel} className="mx-card my-option-row-y h-loading-row" />}
          >
            {() =>
              users && users.length > 0 ? (
                <LinkRows rows={users.map((user) => ({ key: `${user.group}/${user.label}`, to: user.to, label: user.label, note: user.group }))} />
              ) : (
                <CardRow className="text-body text-muted-foreground">{copy.optionLists.sheet.unused}</CardRow>
              )
            }
          </Loaded>
        </RowGroup>
      </div>
    </DialogViewBody>
  );
}
