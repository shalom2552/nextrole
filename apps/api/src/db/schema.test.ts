import { readFile } from "node:fs/promises";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { is, SQL } from "drizzle-orm";
import { getTableConfig, type PgColumn, PgTable } from "drizzle-orm/pg-core";
import { expect, test } from "vitest";
import * as schema from "./schema.js";

const migrations = new URL("../../drizzle/", import.meta.url);

test("every foreign key column leads an index, so finding or deleting what points at a row reads no whole table", () => {
  const unindexed = Object.values(schema as Record<string, unknown>)
    .filter((value): value is PgTable => is(value, PgTable))
    .flatMap((table) => {
      const { name, foreignKeys, indexes } = getTableConfig(table);
      const leading = indexes.map((index) => index.config.columns[0]).filter((column) => !is(column, SQL)).map((column) => (column as PgColumn).name);
      return foreignKeys
        .map((foreignKey) => foreignKey.reference().columns)
        .filter((columns) => columns.length === 1 && !leading.includes((columns[0] as PgColumn).name))
        .map((columns) => `${name}.${(columns[0] as PgColumn).name}`);
    });

  expect(unindexed).toEqual([]);
});

// What `db:generate` would write: an edit that changes the schema (a new field kind or record type changes a CHECK)
// without a new baseline passes typecheck, then every write of it fails. While the database is dev only, one baseline.
test("the one baseline builds the schema as it is, so db:generate has nothing to write", async () => {
  const journal = JSON.parse(await readFile(new URL("meta/_journal.json", migrations), "utf8")) as { entries: unknown[] };
  const snapshot = JSON.parse(await readFile(new URL("meta/0000_snapshot.json", migrations), "utf8"));

  expect(journal.entries).toHaveLength(1);
  expect(await generateMigration(snapshot, generateDrizzleJson(schema)), "run db:generate").toEqual([]);
});
