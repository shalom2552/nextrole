import { type LayoutDashboard, layoutRefusalStatus, type NameSource, type OptionsEdit, readLayout, type SourceNames, sameDashboard, setWidgetOptions, viewTitle, widgetOptionsLabel, widgetsNamed } from "@nextrole/shared";
import { inArray } from "drizzle-orm";
import { updateChanged } from "../db/update.js";
import { apiEntityParts } from "../entities/parts.js";
import { Refusal } from "../errors.js";
import type { JournalReader, JournalTx } from "../journal/journal.js";
import { savedViews } from "../views/table.js";
import { dashboard } from "./table.js";

export interface OptionsSet {
  dashboard: LayoutDashboard;
  label: string;
}

export interface DashboardStore {
  get: (db: JournalReader) => Promise<LayoutDashboard>;
  save: (tx: JournalTx, layout: LayoutDashboard) => Promise<LayoutDashboard>;
  setOptions: (tx: JournalTx, edit: OptionsEdit) => Promise<OptionsSet>;
}

const { notes } = apiEntityParts;

const noteNames = { id: notes.table.id, name: notes.title() };

async function sourceNames(tx: JournalTx, named: Record<NameSource, string[]>): Promise<SourceNames> {
  const views = named.views.length === 0 ? [] : tx.select({ id: savedViews.id, entityType: savedViews.entityType, key: savedViews.key, name: savedViews.name }).from(savedViews).where(inArray(savedViews.id, named.views));
  const noted = named.notes.length === 0 ? [] : tx.select(noteNames).from(notes.table).where(inArray(notes.table.id, named.notes));
  const [viewRows, noteRows] = await Promise.all([views, noted]);
  return new Map([...viewRows.map((row) => [row.id, viewTitle(row)] as const), ...(noteRows as { id: string; name: string }[]).map((row) => [row.id, row.name] as const)]);
}

async function change(tx: JournalTx, next: (stored: LayoutDashboard) => LayoutDashboard): Promise<{ before: LayoutDashboard; after: LayoutDashboard }> {
  const [row] = await tx.select().from(dashboard).for("update");
  const before = readLayout(row?.layout);
  const after = next(before);
  if (sameDashboard(before, after)) return { before, after: before };
  if (row) {
    await updateChanged(tx, dashboard, row.id, { layout: after });
    return { before, after };
  }
  const [inserted] = await tx.insert(dashboard).values({ layout: after }).onConflictDoNothing().returning({ id: dashboard.id });
  return inserted ? { before, after } : change(tx, next);
}

export function createDashboardStore(): DashboardStore {
  return {
    async get(db) {
      const [row] = await db.select().from(dashboard);
      return readLayout(row?.layout);
    },
    async save(tx, layout) {
      return (await change(tx, () => layout)).after;
    },
    async setOptions(tx, edit) {
      const { before, after } = await change(tx, (stored) => {
        const result = setWidgetOptions(stored, edit.id, edit.options);
        if (!result.ok) throw new Refusal(layoutRefusalStatus[result.refusal], result.message);
        return result.value;
      });
      const label = after === before ? "" : widgetOptionsLabel(before, edit, await sourceNames(tx, widgetsNamed(before.widgets)));
      return { dashboard: after, label };
    },
  };
}
