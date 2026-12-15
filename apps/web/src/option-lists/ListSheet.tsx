import { copy, count, isBuiltInList, type OptionListRef, shownTypes } from "@nextrole/shared";
import { ChevronDownIcon, LockIcon, Trash2Icon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { failureMessage } from "../api/client";
import { CardRow } from "../components/CardRow";
import { ErrorText } from "../components/ErrorText";
import { IconMark } from "../components/IconMark";
import { LinkRows } from "../components/LinkRows";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { DialogViewBody, ResponsiveDialog, useSheetFlexible } from "../components/ResponsiveDialog";
import { useAllCustomFields } from "../custom-fields/api";
import { useExit } from "../hooks/use-exit";
import { useLast } from "../hooks/use-last";
import { listDescription, useDeleteList, useListDefinition } from "./api";
import { ListTitleField } from "./ListEditView";
import { OptionsGroup } from "./OptionListEditor";
import { listUsage } from "./usage";
import { useOptionListDraft } from "./use-option-list-draft";

interface ListSheetProps {
  listRef: OptionListRef | null;
  onClose: () => void;
}

export function ListSheet({ listRef, onClose }: ListSheetProps) {
  const current = useLast(listRef);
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
      description={listDescription(definition)}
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
  const [refusal, setRefusal] = useState<string | null>(null);

  async function erase() {
    setRefusal(null);
    try {
      await remove.mutateAsync(listRef);
      onClose();
    } catch (failure) {
      setRefusal(failureMessage(failure, copy.optionLists.sheet.deleteError));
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
      <OptionsGroup draft={draft} topRows={<UsedByRow listRef={listRef} />} />
    </DialogViewBody>
  );
}

const usedByRowLook = "flex min-h-setting-row w-full items-center justify-between gap-setting-columns px-card py-setting-row-y text-start text-setting-title";

function UsedByRow({ listRef }: { listRef: OptionListRef }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const exit = useExit(open || null);
  useSheetFlexible(open || exit.value !== null);
  const custom = useAllCustomFields(shownTypes);
  const users = custom.data && (listUsage(shownTypes, custom.data).get(listRef) ?? []);

  if (users && users.length === 0) {
    return (
      <div className={cn(usedByRowLook, "border-b last:border-b-0")}>
        <span>{copy.optionLists.sheet.usedByTitle}</span>
        <span className="text-help text-muted-foreground">{copy.optionLists.sheet.unused}</span>
      </div>
    );
  }

  const note = custom.error ? (
    <span role="alert" className="text-help text-destructive">
      {copy.optionLists.sheet.fieldsLoadError}
    </span>
  ) : users ? (
    <span className="text-help text-muted-foreground tabular-nums">{count(users.length, copy.terms.field.sentence)}</span>
  ) : (
    <Skeleton className="h-line w-12" />
  );

  return (
    <div className="border-b last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? contentId : undefined}
        className={cn(usedByRowLook, "outline-none transition-colors hover:bg-row-hover focus-visible:bg-row-hover")}
        onClick={() => setOpen((was) => !was)}
      >
        <span>{copy.optionLists.sheet.usedByTitle}</span>
        <span className="flex items-center gap-option-columns">
          {note}
          <ChevronDownIcon aria-hidden className={cn("size-icon text-faint transition-transform duration-(--duration-surface)", open && "rotate-180")} />
        </span>
      </button>
      {exit.value && (
        <div {...exit.props} id={contentId} data-slot="fold-well">
          <div className="min-h-0 overflow-hidden">
            <div data-slot="fold-well-body" className="border-t bg-panel-tint">
              <Loaded
                query={custom}
                title={copy.optionLists.sheet.fieldsLoadError}
                inline
                className="px-card py-option-row-y"
                loading={<LoadingBlock size="row" className="mx-card my-option-row-y w-auto" />}
              >
                {() =>
                  users && users.length > 0 ? (
                    <LinkRows rows={users.map((user) => ({ key: `${user.group}/${user.label}`, to: user.to, label: user.label, note: user.group }))} />
                  ) : (
                    <CardRow className="text-body text-muted-foreground">{copy.optionLists.sheet.unused}</CardRow>
                  )
                }
              </Loaded>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
