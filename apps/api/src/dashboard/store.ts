import {
  applyEdit,
  type Dashboard,
  type DashboardEdit,
  dashboardEditLabel,
  dashboardEditNamed,
  defaultDashboard,
  type NameSource,
  readDashboard,
  refusalStatus,
  type SourceNames,
} from "@nextrole/shared";
import { inArray, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { updateChanged } from "../db/update.js";
import { apiEntityParts } from "../entities/parts.js";
import { Refusal } from "../errors.js";
import type { JournalReader, JournalTx } from "../journal/journal.js";
import { savedViews } from "../views/table.js";
import { dashboard } from "./table.js";

export interface Edited {
  dashboard: Dashboard;
  label: string;
}

export interface DashboardStore {
  get: (db: JournalReader) => Promise<Dashboard>;
  edit: (tx: JournalTx, edit: DashboardEdit) => Promise<Edited>;
  reset: (tx: JournalTx) => Promise<Dashboard>;
}

const { notes } = apiEntityParts;

const nameColumns: Record<NameSource, { table: typeof savedViews | typeof notes.table; id: PgColumn; name: PgColumn | SQL }> = {
  views: { table: savedViews, id: savedViews.id, name: savedViews.name },
  notes: { table: notes.table, id: notes.table.id, name: notes.title() },
};

async function sourceNames(tx: JournalTx, named: Record<NameSource, string[]>): Promise<SourceNames> {
  const reads = Object.entries(named).flatMap(([source, ids]) => {
    if (ids.length === 0) return [];
    const { table, id, name } = nameColumns[source as NameSource];
    return [tx.select({ id, name }).from(table).where(inArray(id, ids))];
  });
  const rows = (await Promise.all(reads)).flat() as { id: string; name: string }[];
  return new Map(rows.map((row) => [row.id, row.name]));
}

export function createDashboardStore(): DashboardStore {
  async function edit(tx: JournalTx, change: DashboardEdit): Promise<Edited> {
    const [row] = await tx.select().from(dashboard).for("update");
    const stored = row ?? defaultDashboard;
    const label = dashboardEditLabel(stored, change, await sourceNames(tx, dashboardEditNamed(stored, change)));
    const result = applyEdit(stored, change);
    if (!result.ok) throw new Refusal(refusalStatus[result.refusal], result.message);
    if (result.value === stored) return { dashboard: readDashboard(row ?? null), label };
    const { preset, widgets } = result.value;
    if (row) {
      await updateChanged(tx, dashboard, row.id, { preset, widgets });
      return { dashboard: readDashboard(result.value), label };
    }
    const [inserted] = await tx.insert(dashboard).values({ preset, widgets }).onConflictDoNothing().returning();
    return inserted ? { dashboard: readDashboard(inserted), label } : edit(tx, change);
  }

  return {
    async get(db) {
      const [row] = await db.select().from(dashboard);
      return readDashboard(row ?? null);
    },
    edit,
    async reset(tx) {
      await tx.delete(dashboard);
      return readDashboard(null);
    },
  };
}
