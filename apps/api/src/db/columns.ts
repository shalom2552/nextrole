import { sql } from "drizzle-orm";
import { index, type PgColumn, timestamp, uuid } from "drizzle-orm/pg-core";

export function baseColumns() {
  return {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => sql`now()`),
  };
}

export function snakeCase(key: string): string {
  return key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

// An index per foreign key column: option deletes find the rows that hold an option by it, and so does Postgres when a
// referenced row is deleted.
export function foreignKeyIndexes(tableName: string, columns: readonly PgColumn[]) {
  return columns.map((column) => index(`${tableName}_${column.name}`).on(column));
}
