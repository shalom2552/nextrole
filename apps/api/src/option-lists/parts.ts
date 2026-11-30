import {
  contactKindsList,
  hiringRolesList,
  initialOption,
  locationsList,
  mediumsList,
  type OptionListDefinition,
  type OptionListParts,
  optionLists,
  organizationKindsList,
  rolesList,
  stagesList,
} from "@nextrole/shared";
import { and, asc, eq, inArray, type SQL } from "drizzle-orm";
import type { JournalReader, JournalTx } from "../journal/journal.js";
import type { OptionListRegistration, OptionTable } from "./store.js";
import { userListOptions } from "./user-tables.js";
import { palette } from "./palette.js";
import { optionListTable, optionOf } from "./table.js";

export const organizationKinds = optionListTable(organizationKindsList, palette);
export const contactKinds = optionListTable(contactKindsList, palette);
export const locations = optionListTable(locationsList, palette);
export const roles = optionListTable(rolesList, palette);
export const stages = optionListTable(stagesList, palette);
export const hiringRoles = optionListTable(hiringRolesList, palette);
export const mediums = optionListTable(mediumsList, palette);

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
  "hiring-roles": { table: hiringRoles },
  mediums: { table: mediums },
};

export const optionListRegistrations: readonly OptionListRegistration[] = optionLists.map((definition) => ({
  definition,
  table: apiOptionListParts[definition.slug].table,
}));

type Lists = ListsContext["lists"];

export function builtInOptions(lists: Lists, ref: string): OptionTable {
  const part = (lists as Readonly<Record<string, ApiOptionListPart | undefined>>)[ref];
  if (!part) throw new Error(`no built-in option list ${ref}`);
  return part.table;
}

export function optionSource(lists: Lists, ref: string): { table: OptionTable; scope: SQL | undefined } {
  const part = (lists as Readonly<Record<string, ApiOptionListPart | undefined>>)[ref];
  return part ? { table: part.table, scope: undefined } : { table: userListOptions, scope: eq(userListOptions.listId, ref) };
}

export async function optionNames(db: JournalReader, lists: Lists, ref: string, ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { table, scope } = optionSource(lists, ref);
  const rows = await db
    .select({ id: table.id, name: table.name })
    .from(table)
    .where(and(inArray(table.id, [...new Set(ids)]), scope))
    .orderBy(asc(table.position), asc(table.name));
  return new Map(rows.map((row) => [row.id as string, row.name as string]));
}

export async function holdOptions(tx: JournalTx, lists: Lists, ref: string, ids: readonly string[], hold: "picked" | "all" = "picked"): Promise<boolean> {
  if (ids.length === 0 && hold === "picked") return true;
  const { table, scope } = optionSource(lists, ref);
  const found = await tx
    .select({ id: table.id })
    .from(table)
    .where(and(hold === "picked" ? inArray(table.id, [...ids]) : undefined, scope))
    .orderBy(asc(table.id))
    .for("key share");
  const held = new Set(found.map((row) => row.id));
  return ids.every((id) => held.has(id));
}

export async function startingOption(db: JournalReader, lists: Lists, definition: OptionListDefinition): Promise<string | undefined> {
  const rows = (await db.select().from(builtInOptions(lists, definition.slug))) as Record<string, unknown>[];
  return initialOption(
    definition,
    rows.map((row) => optionOf(definition, row)),
  )?.id;
}
