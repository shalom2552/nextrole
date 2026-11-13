import {
  parseSettingsPatch,
  type SettingDefinition,
  type SettingDefinitions,
  type SettingsOf,
  type SettingsPatchOf,
} from "@jobtracker/shared";
import type { ReactElement } from "react";
import { Card } from "@/components/ui/card";
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InlineField } from "../components/InlineField";
import { inputName } from "../components/native-input";
import { controlByKind, saveOnByKind } from "./controls/controls";
import type { ControlProps } from "./controls/types";

interface SettingsRowsProps<D extends SettingDefinitions> {
  definitions: D;
  keys: readonly (keyof D & string)[];
  values: SettingsOf<D>;
  onSave: (patch: SettingsPatchOf<D>) => Promise<unknown>;
}

export function SettingsRows<D extends SettingDefinitions>({ definitions, keys, values, onSave }: SettingsRowsProps<D>) {
  async function save(key: string, value: unknown) {
    const patch = parseSettingsPatch(definitions, { [key]: value });
    if (!patch.ok) return patch.errors[key] ?? patch.message;
    await onSave(patch.value);
    return null;
  }

  return (
    <Card className="gap-0 rounded-card py-0">
      <FieldGroup className="gap-0">
      {keys.map((key) => (
        <SettingRow
          key={key}
          settingKey={key}
          definition={definitions[key] as SettingDefinition}
          value={values[key]}
          onSave={(value) => save(key, value)}
        />
      ))}
      </FieldGroup>
    </Card>
  );
}

interface SettingRowProps {
  settingKey: string;
  definition: SettingDefinition;
  value: unknown;
  onSave: (value: unknown) => Promise<string | null>;
}

function SettingRow({ settingKey, definition, value, onSave }: SettingRowProps) {
  const id = `setting-${settingKey}`;
  const descriptionId = definition.description ? `${id}-description` : undefined;
  const Control = controlByKind[definition.kind] as (props: ControlProps<SettingDefinition>) => ReactElement;

  return (
    <Field
      orientation="horizontal"
      className="min-h-setting-row items-center gap-setting-columns border-b py-option-row-y pr-option-row-end pl-option-row-x last:border-b-0 has-[>[data-slot=field-content]]:items-center"
    >
      <FieldContent>
        <FieldLabel htmlFor={id} className="text-setting-title">
          {definition.label}
        </FieldLabel>
        {definition.description && (
          <FieldDescription id={descriptionId} className="text-help">
            {definition.description}
          </FieldDescription>
        )}
      </FieldContent>
      <InlineField
        id={id}
        value={value}
        saveOn={saveOnByKind[definition.kind]}
        onSave={onSave}
        className="flex shrink-0 flex-col items-end text-right"
      >
        {(control) => (
          <Control
            id={control.id}
            name={inputName("setting", settingKey)}
            definition={definition}
            value={control.value as never}
            invalid={control.invalid}
            describedBy={[descriptionId, control.describedBy].filter(Boolean).join(" ") || undefined}
            onChange={control.onChange}
          />
        )}
      </InlineField>
    </Field>
  );
}
