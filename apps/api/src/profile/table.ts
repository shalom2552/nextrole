import { currencyKey, type ProfileFieldKey, profileFields } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { check, type PgColumn, type PgTable, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { baseColumns } from "../db/columns.js";
import { fieldColumns, fieldConstraints, noRecords, type OptionLinkTable, optionLinkTable } from "../entities/table.js";
import { apiOptionListParts } from "../option-lists/parts.js";

const name = "profile";

export const profile = pgTable(
  name,
  {
    ...baseColumns(),
    ...fieldColumns(profileFields, { lists: apiOptionListParts, records: noRecords, required: () => false }),
    [currencyKey]: text("currency"),
  },
  (table) => {
    const columns = table as unknown as Record<string, PgColumn>;
    return [
      uniqueIndex("profile_single_row").on(sql`(true)`),
      check("profile_currency_code", sql`${columns[currencyKey]} ~ '^[A-Z]{3}$'`),
      ...fieldConstraints(name, profileFields, columns),
    ];
  },
);

export const profileLinkFields = profileFields.flatMap((field) => (field.kind === "multiOption" ? [field] : []));

const profileLinks = new Map<ProfileFieldKey, OptionLinkTable>(profileLinkFields.map((field) => [field.key, optionLinkTable(name, field, profile, apiOptionListParts)]));

export const profileLinkTables: readonly OptionLinkTable[] = [...profileLinks.values()];

export const profileTables: readonly PgTable[] = [profile, ...profileLinkTables];

export function profileLink(key: ProfileFieldKey) {
  const found = profileLinks.get(key);
  if (!found) throw new Error(`profile.${key} is not a multi option field`);
  return found;
}
