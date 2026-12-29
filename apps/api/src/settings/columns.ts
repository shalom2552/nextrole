import type {
  BooleanSetting,
  IntegerSetting,
  LeadSetting,
  SelectSetting,
  SettingDefinition,
  SettingDefinitions,
  SettingKind,
  SettingOfKind,
  SwatchSetting,
  TimeSetting,
  WeekdaysSetting,
} from "@nextrole/shared";
import { boolean, integer, smallint, text } from "drizzle-orm/pg-core";
import { snakeCase } from "../db/columns.js";

const columnByKind = {
  integer: (name: string, definition: IntegerSetting) => integer(name).notNull().default(definition.default),
  lead: (name: string, definition: LeadSetting) => integer(name).notNull().default(definition.default),
  boolean: (name: string, definition: BooleanSetting) => boolean(name).notNull().default(definition.default),
  select: (name: string, definition: SelectSetting) => text(name).notNull().default(definition.default),
  swatch: (name: string, definition: SwatchSetting) => text(name).notNull().default(definition.default),
  time: (name: string, definition: TimeSetting) => text(name).notNull().default(definition.default),
  weekdays: (name: string, definition: WeekdaysSetting) => smallint(name).array().$type<readonly number[]>().notNull().default(definition.default),
} satisfies { [K in SettingKind]: (name: string, definition: SettingOfKind<K>) => unknown };

type SettingColumns<D extends SettingDefinitions> = {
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
