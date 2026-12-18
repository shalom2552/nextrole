import { useId, useMemo } from "react";
import { canMarkDone, copy, customFieldSettingLabels, type CustomFieldDefinition, type OptionListDefinition } from "@nextrole/shared";
import { ChoiceField } from "../components/ChoiceField";
import { numberBoxSize } from "../components/LineInput";
import { NumberBox, parseNumber } from "../components/NumberBox";
import { InlineField } from "../components/InlineField";
import { inputName, nativeInput } from "../components/native-input";
import { SettingRow } from "../components/SettingRow";
import { useDialogStack } from "../components/ResponsiveDialog";
import { listEditView } from "../option-lists/ListEditView";
import { useListDefinition, useOptionList } from "../option-lists/api";
import { useOptionHex } from "../option-lists/colors";
import { ColorDot } from "../option-lists/OptionBadge";
import { LinksToRow } from "./KindFields";
import { ListPicker } from "./ListPicker";
import { SwitchRow } from "../components/SwitchRow";

type OnSetting = (setting: Record<string, unknown>) => Promise<string | null>;

const notANumber = copy.fields.boundError;
const boundError = (value: number | null) => (value !== null && Number.isNaN(value) ? notANumber : null);

function BoundRow({ field, bound, onSetting }: { field: CustomFieldDefinition & { kind: "number" }; bound: "min" | "max"; onSetting: OnSetting }) {
  const id = useId();
  const descriptionId = `${id}-description`;
  const name = customFieldSettingLabels[bound];

  const save = (value: number | null) => boundError(value) ?? onSetting({ [bound]: value });

  return (
    <SettingRow label={name} htmlFor={id} description={copy.fields.settingDescriptions[bound]} descriptionId={descriptionId}>
      <InlineField id={id} value={field[bound]} check={boundError} onSave={save}>
        {(control) => (
          <NumberBox
            id={control.id}
            name={inputName(field.entityType, `custom-field-${bound}`)}
            {...nativeInput.decimal}
            placeholder={copy.common.none}
            className={numberBoxSize}
            value={control.value}
            parse={parseNumber}
            aria-invalid={control.invalid || undefined}
            aria-describedby={[descriptionId, control.describedBy].filter(Boolean).join(" ")}
            onChange={control.onChange}
          />
        )}
      </InlineField>
    </SettingRow>
  );
}

interface FieldSettingsProps {
  field: CustomFieldDefinition;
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

function ListRows({ field, onSetting }: { field: CustomFieldDefinition & { kind: "list" }; onSetting: OnSetting }) {
  const id = useId();
  const stack = useDialogStack();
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
                  onSelect: () => stack.push(listEditView(listDefinition)),
                }
              : undefined
          }
        />
      </SettingRow>
      <SwitchRow label={customFieldSettingLabels.several} description={copy.fields.settingDescriptions.several} value={field.several} onSave={(several) => onSetting({ several })} />
      {canMarkDone(field.entityType) && !field.several && <DoneRow field={field} definition={listDefinition} onSetting={onSetting} />}
    </>
  );
}

function DoneRow({ field, definition, onSetting }: { field: CustomFieldDefinition & { kind: "list" }; definition: OptionListDefinition; onSetting: OnSetting }) {
  const id = useId();
  const descriptionId = `${id}-description`;
  const options = useOptionList(definition);
  const hexOf = useOptionHex(definition);
  const choices = useMemo(
    () =>
      (options.data ?? []).map((option) => {
        const hex = hexOf(option.color);
        return { value: option.id, label: option.name, lead: hex && <ColorDot hex={hex} className="size-option-dot" /> };
      }),
    [options.data, hexOf],
  );
  const gone = options.data !== undefined && !choices.some((choice) => choice.value === field.done);
  return (
    <SettingRow label={customFieldSettingLabels.done} htmlFor={id} description={copy.fields.settingDescriptions.done} descriptionId={descriptionId}>
      <ChoiceField
        id={id}
        label={customFieldSettingLabels.done}
        value={gone ? null : (field.done ?? null)}
        placeholder={copy.common.none}
        choices={choices}
        describedBy={descriptionId}
        more={{ load: options, failed: copy.optionLists.options.loadError(definition.labels) }}
        onSave={(done) => onSetting({ done })}
        onClear={() => onSetting({ done: null })}
      />
    </SettingRow>
  );
}
