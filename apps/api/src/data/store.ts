import { stat } from "node:fs/promises";
import { join } from "node:path";
import { copy, type DataSummary, type ExportFile, type ExportRow, exportApp, exportFormat, isRecord, isUuid } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { externalCalendars } from "../calendar/external-table.js";
import { writeStarters } from "../custom-fields/starter-fields.js";
import { installedStarterFields } from "../custom-fields/table.js";
import { dashboard } from "../dashboard/table.js";
import { pgErrorCode, pgErrors } from "../db/errors.js";
import type { LockRank } from "../db/lock-order.js";
import { foreignKeyRanks, insertCarried } from "../db/rows.js";
import type { EntityRegistration } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { Refusal } from "../errors.js";
import { type JournalDb, type JournalTx, withoutJournal } from "../journal/journal.js";
import { changes } from "../journal/tables.js";
import type { LinkStore } from "../links/store.js";
import { mentions } from "../mentions/table.js";
import { pushDeliveries } from "../notifications/push-table.js";
import { notificationStates } from "../notifications/table.js";
import { recordLinks } from "../record-links/table.js";
import { taskTicks } from "../tasks/table.js";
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
  lockRank: LockRank;
  now: () => Date;
  afterImport?: (tx: JournalTx) => Promise<void>;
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

function withCascades(roots: readonly PgTable[], tables: readonly PgTable[]): Set<PgTable> {
  const found = new Set(roots);
  for (let grew = true; grew; ) {
    grew = false;
    for (const table of tables) {
      if (found.has(table)) continue;
      if (getTableConfig(table).foreignKeys.some((key) => key.onDelete === "cascade" && found.has(key.reference().foreignTable))) {
        found.add(table);
        grew = true;
      }
    }
  }
  return found;
}

export function createDataStore(db: JournalDb, { tables, entities, stores, links, lockRank, now, afterImport }: DataParts): DataStore {
  const fileTables = [...tables, installedStarterFields];
  const nameOf = (table: PgTable) => getTableConfig(table).name;
  const byName = new Map(fileTables.map((table) => [nameOf(table), table]));
  const ranks = foreignKeyRanks(fileTables);
  const rankOf = (table: PgTable) => ranks.get(nameOf(table)) ?? 0;
  const parentsFirst = fileTables.toSorted((a, b) => rankOf(a) - rankOf(b));
  const childrenFirst = parentsFirst.toReversed();
  const recordData = new Set([
    ...withCascades(
      entities.map(({ table }) => table),
      fileTables,
    ),
    mentions,
    recordLinks,
    taskTicks,
  ]);
  const inLockOrder = parentsFirst.toSorted((a, b) => lockRank(nameOf(a), true) - lockRank(nameOf(b), true));
  const lockAll = sql`LOCK TABLE ${sql.join(
    inLockOrder.map((table) => sql.identifier(nameOf(table))),
    sql`, `,
  )} IN EXCLUSIVE MODE`;

  async function deleteAll(tx: JournalTx, table: PgTable) {
    const name = sql.identifier(nameOf(table));
    for (;;) {
      const { rowCount } = await tx.execute(sql`DELETE FROM ${name} WHERE id IN (SELECT id FROM ${name} LIMIT ${rowsPerStatement})`);
      if ((rowCount ?? 0) < rowsPerStatement) return;
    }
  }

  function wipe(work: (tx: JournalTx) => Promise<void>, after?: (tx: JournalTx) => Promise<void>): Promise<void> {
    return withoutJournal(db, async (tx) => {
      await tx.execute(lockAll);
      await work(tx);
      await tx.delete(changes);
      await tx.delete(notificationStates);
      await tx.delete(pushDeliveries);
      await after?.(tx);
    });
  }

  async function replaceAll(tx: JournalTx, rows: TableRows) {
    for (const table of childrenFirst) await deleteAll(tx, table);
    for (const table of parentsFirst) {
      const name = nameOf(table);
      try {
        await insertCarried(tx, table, rows[name] ?? [], rowsPerStatement);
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
    const tables = body.tables as TableRows;
    const dashboardName = nameOf(dashboard);
    const dashboardRows = tables[dashboardName];
    if (!dashboardRows) return tables;
    return { ...tables, [dashboardName]: dashboardRows.filter((row) => row.layout !== undefined) };
  }

  return {
    async summary() {
      const counted = entities.map(({ type, table }) => sql`(SELECT count(*)::int FROM ${table}) AS ${sql.identifier(type.slug)}`);
      const { rows } = await db.execute<Record<string, number>>(sql`SELECT ${sql.join(counted, sql`, `)}, pg_database_size(current_database())::float8 AS ${sql.identifier("databaseBytes")}`);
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
          const { rows } = await tx.execute<{ rows: ExportRow[] }>(sql`SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]'::jsonb) AS rows FROM ${sql.identifier(name)} AS t`);
          read[name] = rows[0]?.rows ?? [];
        }
        return { app: exportApp, format: exportFormat, exportedAt: now().toISOString(), records: await readableRecords(tx, stores, links), tables: read };
      });
    },

    async importFile(body) {
      const rows = tablesOf(body);
      await wipe((tx) => replaceAll(tx, rows), afterImport);
    },

    reset: () =>
      wipe(async (tx) => {
        await tx.delete(externalCalendars);
        await replaceAll(tx, {});
      }),

    deleteRecords: () =>
      wipe(async (tx) => {
        for (const table of childrenFirst) if (recordData.has(table)) await deleteAll(tx, table);
      }),
  };
}
