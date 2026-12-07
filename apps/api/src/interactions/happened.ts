import { happenedBy } from "@nextrole/shared";
import { lte, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { EntityTables } from "../entities/table.js";

export function interactionColumns({ table }: Pick<EntityTables, "table">) {
  const { occurredAt } = table as typeof table & { occurredAt?: PgColumn };
  if (!occurredAt) throw new Error("interactions have no occurredAt column");
  return { occurredAt };
}

export const happened = (occurredAt: PgColumn, now: Date): SQL => lte(occurredAt, happenedBy(now)) as SQL;
