import type { PgTable } from "drizzle-orm/pg-core";
import { externalCalendarEvents, externalCalendars } from "../calendar/external-table.js";
import { installedStarterFields } from "../custom-fields/table.js";
import { tablesToJournal } from "../journal/install.js";
import { pushConfig, pushDeliveries, pushSubscriptions } from "../notifications/push-table.js";
import { notificationStates } from "../notifications/table.js";
import * as schema from "./schema.js";

const unjournaled = new Set<PgTable>([externalCalendarEvents, externalCalendars, installedStarterFields, notificationStates, pushConfig, pushDeliveries, pushSubscriptions]);

export const journaledTables = tablesToJournal(schema).filter((table) => !unjournaled.has(table));
