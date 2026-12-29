import { happenedBy } from "@nextrole/shared";
import { lte, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { EntityTables } from "../entities/table.js";

export function interactionColumns({ table }: Pick<EntityTables, "table">) {
  const { occurredAt, kind, direction } = table as typeof table & { occurredAt?: PgColumn; kind?: PgColumn; direction?: PgColumn };
  if (!occurredAt || !kind || !direction) throw new Error("interactions have no occurredAt, kind or direction column");
  return { occurredAt, kind, direction };
}

export const happened = (occurredAt: PgColumn, now: Date): SQL => lte(occurredAt, happenedBy(now)) as SQL;
