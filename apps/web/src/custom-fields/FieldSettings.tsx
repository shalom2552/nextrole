import { useId, useState } from "react";
import { copy, isBuiltInList, customFieldSettingLabels } from "@nextrole/shared";
import { LineInput } from "../components/LineInput";
import { InlineField } from "../components/InlineField";
import { inputName, nativeInput } from "../components/native-input";
import { SettingRow } from "../components/SettingRow";
import { useDialogStack } from "../components/ResponsiveDialog";
import { ListEditView, ListTitleField } from "../option-lists/ListEditView";
import { listDescription, useListDefinition, useListTitle } from "../option-lists/api";
import type { CustomFieldListing } from "./api";
import { LinksToRow } from "./KindFields";
import { ListPicker } from "./ListPicker";
import { SwitchRow } from "../components/SwitchRow";

type OnSetting = (setting: Record<string, unknown>) => Promise<string | null>;

const notANumber = copy.fields.boundError;
// Empty text is no bound; text that is no number goes up as NaN, which the row refuses.
const parseBound = (text: string) => (text.trim() === "" ? null : Number(text));
const boundError = (value: number | null) => (value !== null && Number.isNaN(value) ? notANumber : null);

// A bound reads as Settings' whole numbers do: a box sized to its digits, "None" while empty.
function BoundRow({ field, bound, onSetting }: { field: CustomFieldListing & { kind: "number" }; bound: "min" | "max"; onSetting: OnSetting }) {
  const id = useId();
  const descriptionId = `${id}-description`;
  const name = customFieldSettingLabels[bound];
  // The text as typed, so "1." or "abc" stays on screen while it is edited instead of the number it stands for.
  const [text, setText] = useState<string | null>(null);

  const save = (value: number | null) => boundError(value) ?? onSetting({ [bound]: value });

  return (
    <SettingRow label={name} htmlFor={id} description={copy.fields.settingDescriptions[bound]} descriptionId={descriptionId}>
      <InlineField id={id} value={field[bound]} check={boundError} onSave={save}>
        {(control) => (
          <LineInput
            id={control.id}
            name={inputName(field.entityType, `custom-field-${bound}`)}
            {...nativeInput.decimal}
            placeholder={copy.common.none}
            className="field-sizing-content min-w-input-digits-min text-right"
            value={text !== null && Object.is(parseBound(text), control.value) ? text : control.value === null ? "" : String(control.value)}
            aria-invalid={control.invalid || undefined}
            aria-describedby={[descriptionId, control.describedBy].filter(Boolean).join(" ")}
            onChange={(event) => {
              setText(event.target.value);
              control.onChange(parseBound(event.target.value));
            }}
          />
        )}
      </InlineField>
    </SettingRow>
  );
}

interface FieldSettingsProps {
  field: CustomFieldListing;
  onSetting: OnSetting;
}

export function FieldSettings({ field, onSetting }: FieldSettingsProps) {
  switch (field.kind) {
    case "list":
      return <ListRows field={field} onSetting={onSetting} />;
    case "relation":
      return (
        <>
          <LinksToRow value={field.target} onSave={(target) => onSetting({ target })} />
          <SwitchRow label={customFieldSettingLabels.several} description={copy.fields.settingDescriptions.several} value={field.several} onSave={(several) => onSetting({ several })} />
        </>
      );
    case "number":
      return (
        <>
          <BoundRow field={field} bound="min" onSetting={onSetting} />
          <BoundRow field={field} bound="max" onSetting={onSetting} />
        </>
      );
    case "date":
      return <SwitchRow label={customFieldSettingLabels.time} value={field.time} onSave={(time) => onSetting({ time })} />;
    default:
      return null;
  }
}

function ListRows({ field, onSetting }: { field: CustomFieldListing & { kind: "list" }; onSetting: OnSetting }) {
  const id = useId();
  const stack = useDialogStack();
  const listTitle = useListTitle();
  const listDefinition = useListDefinition(field.list);
  return (
    <>
      <SettingRow label={customFieldSettingLabels.list} htmlFor={id}>
        <ListPicker
          id={id}
          value={field.list}
          fieldName={field.label}
          onSave={(list) => onSetting({ list })}
          footer={
            stack
              ? {
                  label: copy.fields.list.editFooter,
                  onSelect: () =>
                    stack.push({
                      title: listTitle(field.list),
                      description: listDescription(listDefinition),
                      heading: isBuiltInList(field.list) ? undefined : <ListTitleField listRef={field.list} />,
                      content: <ListEditView listRef={field.list} />,
                    }),
                }
              : undefined
          }
        />
      </SettingRow>
      <SwitchRow label={customFieldSettingLabels.several} description={copy.fields.settingDescriptions.several} value={field.several} onSave={(several) => onSetting({ several })} />
    </>
  );
}
