import { copy, count, isBuiltInList, maxListTitleLength, type OptionListDefinition, type OptionListRef, shownTypes } from "@nextrole/shared";
import { useLocation } from "@tanstack/react-router";
import { LockIcon, Trash2Icon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { failureMessage } from "../api/client";
import { loadFailure } from "../api/query-client";
import { ErrorText } from "../components/ErrorText";
import { FoldButton } from "../components/FoldButton";
import { FoldWell } from "../components/FoldWell";
import { IconMark } from "../components/IconMark";
import { InlineField } from "../components/InlineField";
import { LineInput } from "../components/LineInput";
import { LinkRows } from "../components/LinkRows";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { inputName, nativeInput } from "../components/native-input";
import { DialogViewBody } from "../components/ResponsiveDialog";
import { settingRowLook } from "../components/SettingRow";
import { useAllCustomFields } from "../custom-fields/api";
import { listDescription, useCurrentDefinition, useDeleteList, useListDefinition, useUpdateList } from "./api";
import { OptionsGroup } from "./OptionListEditor";
import { listUsage } from "./usage";
import { useOptionListDraft } from "./use-option-list-draft";

function ListTitleField({ listRef }: { listRef: OptionListRef }) {
  const definition = useListDefinition(listRef);
  const update = useUpdateList();

  async function rename(next: string): Promise<string | null> {
    await update.mutateAsync({ id: listRef, patch: { title: next } });
    return null;
  }

  return (
    <div data-slot="sheet-name" className="min-w-0 flex-1">
      <InlineField value={definition.title} onSave={rename}>
        {(control) => (
          <LineInput
            id={control.id}
            {...nativeInput.text}
            name={inputName("lists", "list-name")}
            aria-label={copy.optionLists.sheet.nameLabel}
            maxLength={maxListTitleLength}
            value={control.value}
            aria-invalid={control.invalid || undefined}
            aria-describedby={control.describedBy}
            onChange={(event) => control.onChange(event.target.value)}
          />
        )}
      </InlineField>
    </div>
  );
}

export function listEditView(definition: OptionListDefinition, onDeleted?: () => void) {
  const builtIn = isBuiltInList(definition.slug);
  return {
    title: definition.title || copy.optionLists.sheet.fallbackTitle,
    description: listDescription(definition),
    heading: builtIn ? undefined : <ListTitleField listRef={definition.slug} />,
    titleIcon: builtIn ? <IconMark label={copy.optionLists.sheet.builtInLabel} icon={LockIcon} /> : undefined,
    content: <ListView definition={definition} onDeleted={onDeleted} />,
  };
}

function ListView({ definition, onDeleted }: { definition: OptionListDefinition; onDeleted: (() => void) | undefined }) {
  const current = useCurrentDefinition(definition);
  const draft = useOptionListDraft(current);
  const remove = useDeleteList();
  const [refusal, setRefusal] = useState<string | null>(null);

  async function erase(deleted: () => void) {
    setRefusal(null);
    try {
      await remove.mutateAsync(current.slug);
      deleted();
    } catch (failure) {
      setRefusal(failureMessage(failure, copy.optionLists.sheet.deleteError));
    }
  }

  const footer = onDeleted && !isBuiltInList(current.slug) && (
    <Button variant="destructive" disabled={remove.isPending} onClick={() => void erase(onDeleted)}>
      <Trash2Icon data-icon="inline-start" />
      {copy.optionLists.sheet.deleteButton}
    </Button>
  );

  return (
    <DialogViewBody footer={footer} note={refusal && <ErrorText>{refusal}</ErrorText>}>
      <OptionsGroup draft={draft} topRows={<UsedByRow listRef={current.slug} />} />
    </DialogViewBody>
  );
}

const usedByRowLook = cn(settingRowLook, "flex w-full px-card text-setting-title");

function UsedByRow({ listRef }: { listRef: OptionListRef }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const here = useLocation({ select: (location) => location.pathname });
  const custom = useAllCustomFields(shownTypes);
  const users = custom.data && (listUsage(shownTypes, custom.data).get(listRef) ?? []);
  const empty = users !== undefined && users.length === 0;
  const shown = open && !empty;

  if (empty) {
    return (
      <div className={cn(usedByRowLook, "justify-between border-b last:border-b-0")}>
        <span>{copy.optionLists.sheet.usedByTitle}</span>
        <span className="text-help text-muted-foreground">{copy.optionLists.sheet.unused}</span>
      </div>
    );
  }

  const note = loadFailure(custom) ? (
    <span role="alert" className="text-help text-destructive">
      {copy.optionLists.sheet.fieldsLoadError}
    </span>
  ) : users ? (
    <span className="text-help text-muted-foreground tabular-nums">{count(users.length, copy.terms.field.sentence)}</span>
  ) : (
    <Skeleton className="h-line w-loading-short" />
  );

  return (
    <div className="border-b last:border-b-0">
      <FoldButton
        row
        open={shown}
        controls={contentId}
        opensBelow
        className={cn(usedByRowLook, "gap-x-option-columns outline-none transition-colors hover:bg-row-hover focus-visible:bg-row-hover")}
        onClick={() => setOpen((was) => !was)}
      >
        <span className="flex-1">{copy.optionLists.sheet.usedByTitle}</span>
        {note}
      </FoldButton>
      <FoldWell open={shown} id={contentId} className="border-t bg-panel-tint">
        <Loaded
          query={custom}
          title={copy.optionLists.sheet.fieldsLoadError}
          inline
          className="px-card py-option-row-y"
          loading={<LoadingBlock size="row" className="mx-card my-option-row-y w-auto" />}
        >
          {() => <LinkRows rows={(users ?? []).map((user) => ({ key: `${user.group}/${user.label}`, to: user.to === here ? undefined : user.to, label: user.label, note: user.group }))} />}
        </Loaded>
      </FoldWell>
    </div>
  );
}
