import {
  applyEdit,
  type Dashboard,
  type DashboardEdit,
  dashboardEditLabel,
  dashboardEditViews,
  defaultDashboard,
  readDashboard,
  refusalStatus,
  type ViewNames,
} from "@nextrole/shared";
import { inArray } from "drizzle-orm";
import { updateChanged } from "../db/update.js";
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

async function viewNames(tx: JournalTx, ids: readonly string[]): Promise<ViewNames> {
  if (ids.length === 0) return new Map();
  const rows = await tx.select({ id: savedViews.id, name: savedViews.name }).from(savedViews).where(inArray(savedViews.id, [...ids]));
  return new Map(rows.map((row) => [row.id, row.name]));
}

export function createDashboardStore(): DashboardStore {
  async function edit(tx: JournalTx, change: DashboardEdit): Promise<Edited> {
    const [row] = await tx.select().from(dashboard).for("update");
    const stored = row ?? defaultDashboard;
    const label = dashboardEditLabel(stored, change, await viewNames(tx, dashboardEditViews(stored, change)));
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
