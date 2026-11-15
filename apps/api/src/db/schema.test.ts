import { is, SQL } from "drizzle-orm";
import { getTableConfig, type PgColumn, PgTable } from "drizzle-orm/pg-core";
import { expect, test } from "vitest";
import * as schema from "./schema.js";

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
