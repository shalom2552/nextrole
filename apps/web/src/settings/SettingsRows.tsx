import {
  parseSettingsPatch,
  type SettingDefinition,
  type SettingDefinitions,
  type SettingsOf,
  type SettingsPatchOf,
} from "@nextrole/shared";
import type { ReactElement } from "react";
import { inputName } from "../components/native-input";
import { fieldSaver, SettingField } from "../components/SettingField";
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
  const saver = fieldSaver<string, SettingsPatchOf<D>>((patch) => parseSettingsPatch(definitions, patch), onSave);

  return keys.map((key) => (
    <DefinedRow
      key={key}
      settingKey={key}
      definition={definitions[key] as SettingDefinition}
      value={values[key]}
      icons={icons?.[key]}
      check={(value) => saver.check(key, value)}
      onSave={(value) => saver.save(key, value)}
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
  const Control = controlByKind[definition.kind] as (props: ControlProps<SettingDefinition>) => ReactElement;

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
