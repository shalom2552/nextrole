import { paletteList } from "@jobtracker/shared";
import { sql } from "drizzle-orm";
import { check, pgTable, text } from "drizzle-orm/pg-core";
import { optionColumns, optionNameIndex, optionTableName } from "./table.js";

const name = optionTableName(paletteList);

export const palette = pgTable(name, { ...optionColumns(paletteList), colour: text("hex").notNull() }, (table) => [
  optionNameIndex(name, table.name),
  check(`${name}_hex`, sql`${table.colour} ~ '^#[0-9a-f]{6}$'`),
]);
