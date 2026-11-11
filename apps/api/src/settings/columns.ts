import type {
  BooleanSetting,
  IntegerSetting,
  SelectSetting,
  SettingDefinition,
  SettingDefinitions,
  SettingKind,
  SettingOfKind,
} from "@jobtracker/shared";
import { boolean, integer, text } from "drizzle-orm/pg-core";

function snakeCase(key: string): string {
  return key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

const columnByKind = {
  integer: (name: string, definition: IntegerSetting) => integer(name).notNull().default(definition.default),
  boolean: (name: string, definition: BooleanSetting) => boolean(name).notNull().default(definition.default),
  select: (name: string, definition: SelectSetting) => text(name).notNull().default(definition.default),
} satisfies { [K in SettingKind]: (name: string, definition: SettingOfKind<K>) => unknown };

export type SettingColumns<D extends SettingDefinitions> = {
  [K in keyof D]: ReturnType<(typeof columnByKind)[D[K]["kind"]]>;
};

export function settingColumns<D extends SettingDefinitions>(definitions: D): SettingColumns<D> {
  return Object.fromEntries(
    Object.entries(definitions).map(([key, definition]) => {
      const column = columnByKind[definition.kind] as (name: string, definition: SettingDefinition) => unknown;
      return [key, column(snakeCase(key), definition)];
    }),
  ) as SettingColumns<D>;
}
