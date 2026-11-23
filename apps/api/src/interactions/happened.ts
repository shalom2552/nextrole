import { happenedBy } from "@nextrole/shared";
import { lte, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { EntityTables } from "../entities/table.js";

export function interactionColumns({ table }: Pick<EntityTables, "table">) {
  const { occurredAt, direction } = table as typeof table & { occurredAt?: PgColumn; direction?: PgColumn };
  if (!occurredAt || !direction) throw new Error("interactions have no occurredAt or direction column");
  return { occurredAt, direction };
}

export const happened = (occurredAt: PgColumn, now: Date): SQL => lte(occurredAt, happenedBy(now)) as SQL;
