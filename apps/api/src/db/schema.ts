import { settingDefinitions } from "@jobtracker/shared";
import { sql } from "drizzle-orm";
import { pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { settingColumns } from "../settings/columns.js";
import { baseColumns } from "./columns.js";

export { changeRows, changes } from "../journal/tables.js";
export { palette } from "../option-lists/palette.js";

export const settings = pgTable(
  "settings",
  { ...baseColumns(), ...settingColumns(settingDefinitions) },
  () => [uniqueIndex("settings_single_row").on(sql`(true)`)],
);
