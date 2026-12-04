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
  viewTitle,
} from "@nextrole/shared";
import { inArray } from "drizzle-orm";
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

const noteNames = { id: notes.table.id, name: notes.title() };

async function sourceNames(tx: JournalTx, named: Record<NameSource, string[]>): Promise<SourceNames> {
  const views = named.views.length === 0 ? [] : tx.select({ id: savedViews.id, entityType: savedViews.entityType, key: savedViews.key, name: savedViews.name }).from(savedViews).where(inArray(savedViews.id, named.views));
  const noted = named.notes.length === 0 ? [] : tx.select(noteNames).from(notes.table).where(inArray(notes.table.id, named.notes));
  const [viewRows, noteRows] = await Promise.all([views, noted]);
  return new Map([...viewRows.map((row) => [row.id, viewTitle(row)] as const), ...(noteRows as { id: string; name: string }[]).map((row) => [row.id, row.name] as const)]);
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
