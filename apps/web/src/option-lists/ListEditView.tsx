import { copy, isBuiltInList, maxListTitleLength, type OptionListDefinition, type OptionListRef } from "@nextrole/shared";
import { InlineField } from "../components/InlineField";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { listDescription, useListDefinition, useUpdateList } from "./api";
import { OptionListDialogView } from "./OptionListEditor";

export function ListTitleField({ listRef }: { listRef: OptionListRef }) {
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

// A list's sheet as a picker or a field's sheet opens it, worded as the one on Fields & Lists.
export function listEditView(definition: OptionListDefinition) {
  return {
    title: definition.title || copy.optionLists.sheet.fallbackTitle,
    description: listDescription(definition),
    heading: isBuiltInList(definition.slug) ? undefined : <ListTitleField listRef={definition.slug} />,
    content: <OptionListDialogView definition={definition} />,
  };
}
