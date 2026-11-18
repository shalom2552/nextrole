import { installedStarterFields } from "../custom-fields/table.js";
import { tablesToJournal } from "../journal/install.js";
import * as schema from "./schema.js";

// The install's own bookkeeping: no user change writes it, and undoing it would install a deleted field again.
export const journaledTables = tablesToJournal(schema).filter((table) => table !== installedStarterFields);
