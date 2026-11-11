import { is, sql } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import type { JournalDb } from "./journal.js";
import { journalTables } from "./tables.js";

export const changeIdSetting = "jobtracker.change_id";
export const undoChangeIdSetting = "jobtracker.undo_change_id";
export const unjournaledSetting = "jobtracker.unjournaled";
export const errorCodes = { undoOutsideChange: "JT001", writeOutsideChange: "JT002" } as const;

const journalFunction = "journal_row";

const createJournalFunction = sql.raw(`
CREATE OR REPLACE FUNCTION ${journalFunction}() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_change_id uuid := nullif(current_setting('${changeIdSetting}', true), '')::uuid;
  v_undo_id uuid := nullif(current_setting('${undoChangeIdSetting}', true), '')::uuid;
  v_row_id uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;
BEGIN
  IF v_undo_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM change_rows
      WHERE change_id = v_undo_id AND table_name = TG_TABLE_NAME AND row_id = v_row_id
    ) THEN
      RAISE EXCEPTION 'undo would also change %.%', TG_TABLE_NAME, v_row_id
        USING ERRCODE = '${errorCodes.undoOutsideChange}';
    END IF;
    RETURN NULL;
  END IF;
  IF v_change_id IS NULL THEN
    IF current_setting('${unjournaledSetting}', true) = 'on' THEN
      RETURN NULL;
    END IF;
    RAISE EXCEPTION 'write to % outside a change; use journal.record, or withoutJournal for system writes', TG_TABLE_NAME
      USING ERRCODE = '${errorCodes.writeOutsideChange}';
  END IF;
  INSERT INTO change_rows (change_id, table_name, row_id, before, after) VALUES (
    v_change_id,
    TG_TABLE_NAME,
    v_row_id,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END,
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END
  );
  RETURN NULL;
END
$$`);

export function tablesToJournal(schema: Record<string, unknown>): PgTable[] {
  return Object.values(schema).filter(
    (value): value is PgTable => is(value, PgTable) && !journalTables.includes(value as never),
  );
}

export async function installJournal(db: JournalDb, tables: readonly PgTable[]): Promise<void> {
  const name = sql.identifier(journalFunction);
  await db.transaction(async (tx) => {
    await tx.execute(createJournalFunction);
    for (const table of tables) {
      const tableName = sql.identifier(getTableConfig(table).name);
      await tx.execute(
        sql`CREATE OR REPLACE TRIGGER ${name} AFTER INSERT OR UPDATE OR DELETE ON ${tableName} FOR EACH ROW EXECUTE FUNCTION ${name}()`,
      );
    }
  });
}
