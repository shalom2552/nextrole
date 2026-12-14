import { parseSettingsPatch, type SettingDefinition, type SettingDefinitions, type SettingsOf, type SettingsPatchOf } from "@nextrole/shared";
import type { ReactElement, ReactNode } from "react";
import { InlineField, type InlineFieldControl } from "../components/InlineField";
import { inputName } from "../components/native-input";
import { fieldSaver, SettingField } from "../components/SettingField";
import { controlByKind, layoutOf, saveOnByKind } from "./controls/controls";
import type { ControlProps, OptionIcons } from "./controls/types";

interface SettingsRowsProps<D extends SettingDefinitions> {
  definitions: D;
  keys: readonly (keyof D & string)[];
  values: SettingsOf<D>;
  icons?: Partial<Record<keyof D & string, OptionIcons>>;
  beside?: Partial<Record<keyof D & string, keyof D & string>>;
  below?: Partial<Record<keyof D & string, ReactNode>>;
  onSave: (patch: SettingsPatchOf<D>) => Promise<unknown>;
}

export function SettingsRows<D extends SettingDefinitions>({ definitions, keys, values, icons, beside, below, onSave }: SettingsRowsProps<D>) {
  const saver = fieldSaver<string, SettingsPatchOf<D>>((patch) => parseSettingsPatch(definitions, patch), onSave);
  const setting = (key: keyof D & string): DefinedSetting => ({
    settingKey: key,
    definition: definitions[key] as SettingDefinition,
    value: values[key],
    icons: icons?.[key],
    check: (value) => saver.check(key, value),
    onSave: (value) => saver.save(key, value),
  });

  return keys.map((key) => {
    const besideKey = beside?.[key];
    const shown = besideKey !== undefined && values[key] === true;
    return <DefinedRow key={key} {...setting(key)} beside={shown ? <BesideControl {...setting(besideKey)} /> : undefined} below={below?.[key]} />;
  });
}

interface DefinedSetting {
  settingKey: string;
  definition: SettingDefinition;
  value: unknown;
  icons?: OptionIcons;
  check: (value: unknown) => string | null;
  onSave: (value: unknown) => Promise<string | null>;
}

function control({ settingKey, definition, icons }: DefinedSetting, field: InlineFieldControl<unknown>, label?: string) {
  const Control = controlByKind[definition.kind] as (props: ControlProps<SettingDefinition>) => ReactElement;
  return (
    <Control
      id={field.id}
      name={inputName("setting", settingKey)}
      label={label}
      definition={definition}
      icons={icons}
      value={field.value as never}
      invalid={field.invalid}
      describedBy={field.describedBy}
      onChange={field.onChange}
    />
  );
}

function DefinedRow({ beside, below, ...setting }: DefinedSetting & { beside?: ReactNode; below?: ReactNode }) {
  const { settingKey, definition, value, check, onSave } = setting;
  return (
    <SettingField
      id={`setting-${settingKey}`}
      label={definition.label}
      description={definition.description}
      layout={beside ? "inline-fixed" : layoutOf(definition)}
      value={value}
      saveOn={saveOnByKind[definition.kind]}
      check={check}
      onSave={onSave}
      beside={beside}
      below={below}
    >
      {(field) => control(setting, field)}
    </SettingField>
  );
}

function BesideControl(setting: DefinedSetting) {
  const { settingKey, definition, value, check, onSave } = setting;
  return (
    <InlineField id={`setting-${settingKey}`} value={value} saveOn={saveOnByKind[definition.kind]} check={check} onSave={onSave} boxed>
      {(field) => control(setting, field, definition.label)}
    </InlineField>
  );
}
