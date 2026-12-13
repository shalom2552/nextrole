import { entityTypes, linkableTypes } from "@nextrole/shared";
import { index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns, oneOf } from "../db/columns.js";

const holderSlugs = entityTypes.filter((type) => type.fields.some((field) => field.kind === "recordLinks")).map((type) => type.slug);
const targetSlugs = linkableTypes.map((type) => type.slug);

export const recordLinks = pgTable(
  "record_links",
  {
    ...baseColumns(),
    holderType: text("holder_type").notNull(),
    holderId: uuid("holder_id").notNull(),
    field: text("field").notNull(),
    targetType: text("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    position: integer("position").notNull(),
  },
  (table) => [
    uniqueIndex("record_links_unique").on(table.holderId, table.field, table.targetId),
    index("record_links_target_id").on(table.targetId),
    oneOf("record_links", table.holderType, holderSlugs),
    oneOf("record_links", table.targetType, targetSlugs),
  ],
);
