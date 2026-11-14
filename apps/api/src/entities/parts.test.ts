import { entityTypes } from "@jobtracker/shared";
import { expect, test } from "vitest";
import { journaledTables } from "../db/journaled-tables.js";
import { entityRegistrations } from "./parts.js";

test("every entity type's table and own side tables are exported from the schema", () => {
  expect(entityRegistrations.map((registration) => registration.type)).toEqual(entityTypes);
  for (const registration of entityRegistrations) {
    expect(journaledTables).toContain(registration.table);
    for (const own of registration.ownTables) expect(journaledTables).toContain(own);
  }
});
