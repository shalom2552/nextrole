import type { EntityParts } from "@jobtracker/shared";
import type { PgTable } from "drizzle-orm/pg-core";

export interface ApiEntityPart {
  table: PgTable;
}

export const apiEntityParts: EntityParts<ApiEntityPart> = {};
