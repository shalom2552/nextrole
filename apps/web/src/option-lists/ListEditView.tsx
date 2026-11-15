import { maxListTitleLength, type OptionListRef } from "@jobtracker/shared";
import { InlineField } from "../components/InlineField";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { useListDefinition, useUpdateList } from "./api";
import { OptionListDialogView } from "./OptionListEditor";
import { errorMessage } from "../api/client";

export function ListTitleField({ listRef }: { listRef: OptionListRef }) {
  const definition = useListDefinition(listRef);
  const update = useUpdateList();

  async function rename(next: string): Promise<string | null> {
    try {
      await update.mutateAsync({ id: listRef, patch: { title: next } });
      return null;
    } catch (failure) {
      return errorMessage(failure);
    }
  }

  return (
    <div data-slot="sheet-name" className="min-w-0 flex-1">
      <InlineField value={definition.title} onSave={rename}>
        {(control) => (
          <LineInput
            id={control.id}
            {...nativeInput.text}
            name={inputName("lists", "list-name")}
            aria-label="List name"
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

export function ListEditView({ listRef }: { listRef: OptionListRef }) {
  return <OptionListDialogView definition={useListDefinition(listRef)} />;
}
