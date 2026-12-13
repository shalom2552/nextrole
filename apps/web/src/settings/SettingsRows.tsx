import { parseSettingsPatch, type SettingDefinition, type SettingDefinitions, type SettingsOf, type SettingsPatchOf } from "@nextrole/shared";
import type { ReactElement, ReactNode } from "react";
import { InlineField } from "../components/InlineField";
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
  onSave: (patch: SettingsPatchOf<D>) => Promise<unknown>;
}

export function SettingsRows<D extends SettingDefinitions>({ definitions, keys, values, icons, beside, onSave }: SettingsRowsProps<D>) {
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
    return <DefinedRow key={key} {...setting(key)} beside={besideKey && <BesideControl {...setting(besideKey)} />} />;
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

const controlOf = (definition: SettingDefinition) => controlByKind[definition.kind] as (props: ControlProps<SettingDefinition>) => ReactElement;

function DefinedRow({ settingKey, definition, value, icons, check, onSave, beside }: DefinedSetting & { beside?: ReactNode }) {
  const Control = controlOf(definition);

  return (
    <SettingField
      id={`setting-${settingKey}`}
      label={definition.label}
      description={definition.description}
      layout={layoutOf(definition)}
      value={value}
      saveOn={saveOnByKind[definition.kind]}
      check={check}
      onSave={onSave}
      beside={beside}
    >
      {(control) => (
        <Control
          id={control.id}
          name={inputName("setting", settingKey)}
          definition={definition}
          icons={icons}
          value={control.value as never}
          invalid={control.invalid}
          describedBy={control.describedBy}
          onChange={control.onChange}
        />
      )}
    </SettingField>
  );
}

function BesideControl({ settingKey, definition, value, icons, check, onSave }: DefinedSetting) {
  const Control = controlOf(definition);

  return (
    <InlineField id={`setting-${settingKey}`} value={value} saveOn={saveOnByKind[definition.kind]} check={check} onSave={onSave} boxed>
      {(control) => (
        <Control
          id={control.id}
          name={inputName("setting", settingKey)}
          label={definition.label}
          definition={definition}
          icons={icons}
          value={control.value as never}
          invalid={control.invalid}
          describedBy={control.describedBy}
          onChange={control.onChange}
        />
      )}
    </InlineField>
  );
}
