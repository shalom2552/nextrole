import type { SettingDefinition, SettingDefinitions } from "@jobtracker/shared";
import { integer } from "drizzle-orm/pg-core";

function snakeCase(key: string): string {
  return key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

function settingColumn(key: string, definition: SettingDefinition) {
  return integer(snakeCase(key)).notNull().default(definition.default);
}

export type SettingColumns<D extends SettingDefinitions> = { [K in keyof D]: ReturnType<typeof settingColumn> };

export function settingColumns<D extends SettingDefinitions>(definitions: D): SettingColumns<D> {
  return Object.fromEntries(
    Object.entries(definitions).map(([key, definition]) => [key, settingColumn(key, definition)]),
  ) as SettingColumns<D>;
}
