import {
  parseSettingsPatch,
  type SettingDefinition,
  type SettingDefinitions,
  type SettingsOf,
  type SettingsPatchOf,
} from "@nextrole/shared";
import type { ReactElement } from "react";
import { InlineField } from "../components/InlineField";
import { inputName } from "../components/native-input";
import { SettingRow } from "../components/SettingRow";
import { controlByKind, layoutOf, saveOnByKind } from "./controls/controls";
import type { ControlProps, OptionIcons } from "./controls/types";

interface SettingsRowsProps<D extends SettingDefinitions> {
  definitions: D;
  keys: readonly (keyof D & string)[];
  values: SettingsOf<D>;
  icons?: Partial<Record<keyof D & string, OptionIcons>>;
  onSave: (patch: SettingsPatchOf<D>) => Promise<unknown>;
}

export function SettingsRows<D extends SettingDefinitions>({ definitions, keys, values, icons, onSave }: SettingsRowsProps<D>) {
  const parse = (key: string, value: unknown) => parseSettingsPatch(definitions, { [key]: value });
  function refusal(key: string, value: unknown) {
    const patch = parse(key, value);
    return patch.ok ? null : (patch.errors[key] ?? patch.message);
  }

  async function save(key: string, value: unknown) {
    const patch = parse(key, value);
    if (!patch.ok) return patch.errors[key] ?? patch.message;
    await onSave(patch.value);
    return null;
  }

  return keys.map((key) => (
    <DefinedRow
      key={key}
      settingKey={key}
      definition={definitions[key] as SettingDefinition}
      value={values[key]}
      icons={icons?.[key]}
      check={(value) => refusal(key, value)}
      onSave={(value) => save(key, value)}
    />
  ));
}

interface DefinedRowProps {
  settingKey: string;
  definition: SettingDefinition;
  value: unknown;
  icons?: OptionIcons;
  check: (value: unknown) => string | null;
  onSave: (value: unknown) => Promise<string | null>;
}

function DefinedRow({ settingKey, definition, value, icons, check, onSave }: DefinedRowProps) {
  const id = `setting-${settingKey}`;
  const help = definition.description;
  const descriptionId = help ? `${id}-description` : undefined;
  const Control = controlByKind[definition.kind] as (props: ControlProps<SettingDefinition>) => ReactElement;

  return (
    <SettingRow
      label={definition.label}
      htmlFor={id}
      description={help}
      descriptionId={descriptionId}
      layout={layoutOf(definition, icons)}
    >
      <InlineField id={id} value={value} saveOn={saveOnByKind[definition.kind]} check={check} onSave={onSave} boxed>
        {(control) => (
          <Control
            id={control.id}
            name={inputName("setting", settingKey)}
            definition={definition}
            icons={icons}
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
