import { isBuiltInList, maxListTitleLength, type OptionListRef } from "@jobtracker/shared";
import { useId } from "react";
import { InlineField } from "../components/InlineField";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { SettingRow } from "../components/SettingRow";
import { useListDefinition, useUpdateList } from "./api";
import { OptionListDialogView } from "./OptionListEditor";
import { errorMessage } from "../api/client";

export function ListNameRow({ listRef }: { listRef: OptionListRef }) {
  const definition = useListDefinition(listRef);
  const update = useUpdateList();
  const nameId = useId();

  async function rename(next: string): Promise<string | null> {
    try {
      await update.mutateAsync({ id: listRef, patch: { title: next } });
      return null;
    } catch (failure) {
      return errorMessage(failure);
    }
  }

  return (
    <SettingRow label="Name" htmlFor={nameId} grow>
      <InlineField id={nameId} value={definition.title} onSave={rename} className="w-full">
        {(control) => (
          <LineInput
            id={control.id}
            {...nativeInput.text}
            name={inputName("lists", "list-name")}
            maxLength={maxListTitleLength}
            value={control.value}
            aria-invalid={control.invalid || undefined}
            aria-describedby={control.describedBy}
            className="text-right"
            onChange={(event) => control.onChange(event.target.value)}
          />
        )}
      </InlineField>
    </SettingRow>
  );
}

export function ListEditView({ listRef }: { listRef: OptionListRef }) {
  const definition = useListDefinition(listRef);
  return (
    <OptionListDialogView
      definition={definition}
      header={isBuiltInList(listRef) ? undefined : <div className="flex flex-col pb-option-row-y"><ListNameRow listRef={listRef} /></div>}
    />
  );
}
