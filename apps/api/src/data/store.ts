import { stat } from "node:fs/promises";
import { join } from "node:path";
import { copy, type DataSummary, type ExportFile, type ExportRow, exportApp, exportFormat, isRecord, isUuid } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { writeStarters } from "../custom-fields/starter-fields.js";
import { installedStarterFields } from "../custom-fields/table.js";
import { pgErrorCode, pgErrors } from "../db/errors.js";
import { foreignKeyRanks, insertStates } from "../db/rows.js";
import { type EntityRegistration, recordLockOrder } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { Refusal } from "../errors.js";
import { type JournalDb, type JournalTx, withoutJournal } from "../journal/journal.js";
import { changes } from "../journal/tables.js";
import type { LinkStore } from "../links/store.js";
import { mentions } from "../mentions/table.js";
import { notificationStates } from "../notifications/table.js";
import { writeBuiltInViews } from "../views/built-in.js";
import { readableRecords } from "./records.js";

export interface DataStore {
  summary: () => Promise<DataSummary>;
  exportFile: () => Promise<ExportFile>;
  importFile: (body: unknown) => Promise<void>;
  reset: () => Promise<void>;
  deleteRecords: () => Promise<void>;
}

interface DataParts {
  tables: readonly PgTable[];
  entities: readonly EntityRegistration[];
  stores: readonly EntityStore[];
  links: readonly LinkStore[];
  now: () => Date;
}

type TableRows = Readonly<Record<string, readonly ExportRow[]>>;

const rowsPerStatement = 5_000;

const errors = copy.server.data;

const refusedRows = new Map<string, (name: string) => string>([
  [pgErrors.foreignKeyViolation, errors.foreignKeyError],
  [pgErrors.notNullViolation, errors.notNullError],
  [pgErrors.checkViolation, errors.checkError],
  [pgErrors.uniqueViolation, errors.uniqueError],
]);

const dataException = "22";

function refusalOf(error: unknown, name: string): Refusal | undefined {
  const code = pgErrorCode(error) ?? "";
  const message = refusedRows.get(code) ?? (code.startsWith(dataException) ? errors.valueError : undefined);
  return message && new Refusal(400, message(name));
}

async function lastBackup(): Promise<DataSummary["backup"]> {
  const { BACKUP_FOLDER: folder, BACKUP_LOCATION: location, PGDATABASE: database } = process.env;
  if (!folder) return { at: null, location: null };
  const at = await stat(join(folder, "last", `${database}-latest.sql.gz`)).then(
    (file) => file.mtime.toISOString(),
    () => null,
  );
  return { at, location: location || null };
}

export function createDataStore(db: JournalDb, { tables, entities, stores, links, now }: DataParts): DataStore {
  const fileTables = [...tables, installedStarterFields];
  const nameOf = (table: PgTable) => getTableConfig(table).name;
  const byName = new Map(fileTables.map((table) => [nameOf(table), table]));
  const ranks = foreignKeyRanks(fileTables);
  const parentsFirst = fileTables.toSorted((a, b) => (ranks.get(nameOf(a)) ?? 0) - (ranks.get(nameOf(b)) ?? 0));
  const lockAll = sql`LOCK TABLE ${sql.join(
    fileTables.map((table) => sql.identifier(nameOf(table))),
    sql`, `,
  )} IN EXCLUSIVE MODE`;

  async function deleteAll(tx: JournalTx, table: PgTable) {
    const name = sql.identifier(nameOf(table));
    for (;;) {
      const { rowCount } = await tx.execute(sql`DELETE FROM ${name} WHERE id IN (SELECT id FROM ${name} LIMIT ${rowsPerStatement})`);
      if ((rowCount ?? 0) < rowsPerStatement) return;
    }
  }

  function wipe(work: (tx: JournalTx) => Promise<void>): Promise<void> {
    return withoutJournal(db, async (tx) => {
      await tx.execute(lockAll);
      await work(tx);
      await tx.delete(changes);
      await tx.delete(notificationStates);
    });
  }

  async function replaceAll(tx: JournalTx, rows: TableRows) {
    for (const table of parentsFirst.toReversed()) await deleteAll(tx, table);
    for (const table of parentsFirst) {
      const name = nameOf(table);
      try {
        await insertStates(tx, table, rows[name] ?? [], rowsPerStatement);
      } catch (error) {
        throw refusalOf(error, name) ?? error;
      }
    }
    await writeStarters(tx);
    await writeBuiltInViews(tx);
  }

  function tablesOf(body: unknown): TableRows {
    if (!isRecord(body) || body.app !== exportApp) throw new Refusal(400, errors.notExportError);
    if (body.format !== exportFormat) throw new Refusal(400, errors.formatError);
    if (!isRecord(body.tables)) throw new Refusal(400, errors.notExportError);
    for (const [name, rows] of Object.entries(body.tables)) {
      if (!byName.has(name)) throw new Refusal(400, errors.tableError(name));
      if (!Array.isArray(rows)) throw new Refusal(400, errors.rowsError(name));
      if (!rows.every((row) => isRecord(row) && isUuid(row.id))) throw new Refusal(400, errors.rowIdError(name));
    }
    return body.tables as TableRows;
  }

  return {
    async summary() {
      const counted = entities.map(({ type, table }) => sql`(SELECT count(*)::int FROM ${table}) AS ${sql.identifier(type.slug)}`);
      const { rows } = await db.execute<Record<string, number>>(
        sql`SELECT ${sql.join(counted, sql`, `)}, pg_database_size(current_database())::float8 AS ${sql.identifier("databaseBytes")}`,
      );
      const [row = {}] = rows;
      return {
        counts: entities.map(({ type }) => ({ type: type.slug, count: row[type.slug] ?? 0 })) as DataSummary["counts"],
        databaseBytes: row.databaseBytes ?? 0,
        backup: await lastBackup(),
      };
    },

    exportFile() {
      return db.transaction(async (tx) => {
        await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`);
        const read: Record<string, ExportRow[]> = {};
        for (const name of [...byName.keys()].toSorted()) {
          const { rows } = await tx.execute<{ rows: ExportRow[] }>(
            sql`SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]'::jsonb) AS rows FROM ${sql.identifier(name)} AS t`,
          );
          read[name] = rows[0]?.rows ?? [];
        }
        return { app: exportApp, format: exportFormat, exportedAt: now().toISOString(), records: await readableRecords(tx, stores, links), tables: read };
      });
    },

    async importFile(body) {
      const rows = tablesOf(body);
      await wipe((tx) => replaceAll(tx, rows));
    },

    reset: () => wipe((tx) => replaceAll(tx, {})),

    deleteRecords: () =>
      wipe(async (tx) => {
        for (const { table } of recordLockOrder(entities)) await deleteAll(tx, table);
        await tx.delete(mentions);
      }),
  };
}
