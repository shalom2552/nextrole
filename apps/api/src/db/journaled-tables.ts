import { installedStarterFields } from "../custom-fields/table.js";
import { tablesToJournal } from "../journal/install.js";
import * as schema from "./schema.js";

export const journaledTables = tablesToJournal(schema).filter((table) => table !== installedStarterFields);
