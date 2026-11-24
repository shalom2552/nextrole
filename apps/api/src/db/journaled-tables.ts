import type { PgTable } from "drizzle-orm/pg-core";
import { installedStarterFields } from "../custom-fields/table.js";
import { tablesToJournal } from "../journal/install.js";
import { notificationStates } from "../notifications/table.js";
import * as schema from "./schema.js";

const unjournaled = new Set<PgTable>([installedStarterFields, notificationStates]);

export const journaledTables = tablesToJournal(schema).filter((table) => !unjournaled.has(table));
