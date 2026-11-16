import { contactKindsList, locationsList, type OptionListParts, optionLists, organizationKindsList, rolesList, stagesList } from "@nextrole/shared";
import { and, asc, eq, inArray, type SQL } from "drizzle-orm";
import type { JournalTx } from "../journal/journal.js";
import type { OptionListRegistration, OptionTable } from "./store.js";
import { userListOptions } from "./user-tables.js";
import { palette } from "./palette.js";
import { optionListTable } from "./table.js";

export const organizationKinds = optionListTable(organizationKindsList, palette);
export const contactKinds = optionListTable(contactKindsList, palette);
export const locations = optionListTable(locationsList, palette);
export const roles = optionListTable(rolesList, palette);
export const stages = optionListTable(stagesList, palette);

export interface ApiOptionListPart {
  table: OptionTable;
}

export interface ListsContext {
  lists: OptionListParts<ApiOptionListPart>;
}

export const apiOptionListParts: OptionListParts<ApiOptionListPart> = {
  palette: { table: palette },
  "organization-kinds": { table: organizationKinds },
  "contact-kinds": { table: contactKinds },
  locations: { table: locations },
  roles: { table: roles },
  stages: { table: stages },
};

export const optionListRegistrations: readonly OptionListRegistration[] = optionLists.map((definition) => ({
  definition,
  table: apiOptionListParts[definition.slug].table,
}));

type Lists = ListsContext["lists"];

// The table of a list a built-in field declares; such a field never names a user list.
export function builtInOptions(lists: Lists, ref: string): OptionTable {
  const part = (lists as Readonly<Record<string, ApiOptionListPart | undefined>>)[ref];
  if (!part) throw new Error(`no built-in option list ${ref}`);
  return part.table;
}

// Where a custom field's options live: a built-in list's own table, or the shared user list options picked by `scope`.
export function optionSource(lists: Lists, ref: string): { table: OptionTable; scope: SQL | undefined } {
  const part = (lists as Readonly<Record<string, ApiOptionListPart | undefined>>)[ref];
  return part ? { table: part.table, scope: undefined } : { table: userListOptions, scope: eq(userListOptions.listId, ref) };
}

// Holds picked options until the write ends, so none is deleted under it; false when one is gone already. A write takes
// this before it locks its own row: an option save holds the options, then moves the records off the one it deletes.
export async function holdOptions(tx: JournalTx, lists: Lists, ref: string, ids: readonly string[]): Promise<boolean> {
  if (ids.length === 0) return true;
  const { table, scope } = optionSource(lists, ref);
  const found = await tx
    .select({ id: table.id })
    .from(table)
    .where(and(inArray(table.id, [...ids]), scope))
    .orderBy(asc(table.id))
    .for("key share");
  return found.length === new Set(ids).size;
}
