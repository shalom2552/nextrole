import {
  parseSettingsPatch,
  type SettingDefinition,
  type SettingDefinitions,
  type SettingsOf,
  type SettingsPatchOf,
} from "@jobtracker/shared";
import type { ReactElement } from "react";
import { Card } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { InlineField } from "../components/InlineField";
import { inputName } from "../components/native-input";
import { SettingRow } from "../components/SettingRow";
import { controlByKind, layoutByKind, saveOnByKind } from "./controls/controls";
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
          <DefinedRow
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

interface DefinedRowProps {
  settingKey: string;
  definition: SettingDefinition;
  value: unknown;
  onSave: (value: unknown) => Promise<string | null>;
}

function DefinedRow({ settingKey, definition, value, onSave }: DefinedRowProps) {
  const id = `setting-${settingKey}`;
  const descriptionId = definition.description ? `${id}-description` : undefined;
  const Control = controlByKind[definition.kind] as (props: ControlProps<SettingDefinition>) => ReactElement;
  const stack = layoutByKind[definition.kind] === "stack";

  return (
    <SettingRow
      label={definition.label}
      htmlFor={id}
      description={definition.description}
      descriptionId={descriptionId}
      stack={stack}
      className="pr-option-row-end pl-option-row-x"
    >
      <InlineField id={id} value={value} saveOn={saveOnByKind[definition.kind]} onSave={onSave}>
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
    </SettingRow>
  );
}
