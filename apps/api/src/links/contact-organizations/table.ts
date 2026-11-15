import { pgTable, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns, foreignKeyIndexes } from "../../db/columns.js";
import { apiEntityParts } from "../../entities/parts.js";
import { roles } from "../../option-lists/parts.js";

const name = "contact_organization_links";

export const linkUnique = `${name}_unique`;

export const contactOrganizationLinks = pgTable(
  name,
  {
    ...baseColumns(),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => apiEntityParts.contacts.table.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => apiEntityParts.organizations.table.id, { onDelete: "cascade" }),
    roleId: uuid("role_id").references(() => roles.id),
  },
  (table) => [
    uniqueIndex(linkUnique).on(table.contactId, table.organizationId),
    ...foreignKeyIndexes(name, [table.organizationId, table.roleId]),
  ],
);
