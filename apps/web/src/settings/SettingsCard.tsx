import {
  parseSettingsPatch,
  type SettingDefinition,
  type SettingDefinitions,
  type SettingsOf,
  type SettingsPatchOf,
} from "@jobtracker/shared";
import { Fragment, type ReactElement } from "react";
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field";
import { InlineField } from "../components/InlineField";
import { TitledCard } from "../components/TitledCard";
import { controlByKind, saveOnByKind } from "./controls/controls";
import type { ControlProps } from "./controls/types";

interface SettingsCardProps<D extends SettingDefinitions> {
  title: string;
  definitions: D;
  keys: readonly (keyof D & string)[];
  values: SettingsOf<D>;
  onSave: (patch: SettingsPatchOf<D>) => Promise<unknown>;
}

// A group of settings, each saved on its own when changed.
export function SettingsCard<D extends SettingDefinitions>({ title, definitions, keys, values, onSave }: SettingsCardProps<D>) {
  async function save(key: string, value: unknown) {
    const patch = parseSettingsPatch(definitions, { [key]: value });
    if (!patch.ok) return patch.errors[key] ?? patch.message;
    await onSave(patch.value);
    return null;
  }

  return (
    <TitledCard title={title} level={3}>
      <FieldGroup className="gap-fields">
        {keys.map((key, index) => (
          <Fragment key={key}>
            {index > 0 && <FieldSeparator />}
            <SettingRow
              settingKey={key}
              definition={definitions[key] as SettingDefinition}
              value={values[key]}
              onSave={(value) => save(key, value)}
            />
          </Fragment>
        ))}
      </FieldGroup>
    </TitledCard>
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
    <Field orientation="responsive">
      <FieldContent>
        <FieldLabel htmlFor={id} className="text-card-title">
          {definition.label}
        </FieldLabel>
        {definition.description && <FieldDescription id={descriptionId}>{definition.description}</FieldDescription>}
      </FieldContent>
      <InlineField
        id={id}
        value={value}
        saveOn={saveOnByKind[definition.kind]}
        onSave={onSave}
        className="flex flex-col items-start @md/field-group:items-end @md/field-group:text-right"
      >
        {(control) => (
          <Control
            id={control.id}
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
