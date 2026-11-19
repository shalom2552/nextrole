import type { EntityValues } from "./fields/entity-values.js";
import { isUuid } from "./ids.js";
import { fail, isRecord, ok, type ParseResult } from "./parse.js";

// The most records one bulk action takes. One action is one change, and its request must finish before the web gives up.
export const bulkLimit = 500;

// A bulk edit: the same values written to every record.
export interface BulkSet {
  ids: string[];
  values: EntityValues;
}

// The ids of a bulk request's body, each once, in the order given. Lowercase, as Postgres prints them, so sorting them
// as text sorts them as Postgres does.
export function parseBulkIds(body: unknown): ParseResult<string[]> {
  const ids = isRecord(body) ? body.ids : undefined;
  if (!Array.isArray(ids) || !ids.every(isUuid)) return fail("ids must be a list of record ids.");
  const unique = [...new Set(ids.map((id) => id.toLowerCase()))];
  if (unique.length === 0 || unique.length > bulkLimit) return fail(`Select 1 to ${bulkLimit} records.`);
  return ok(unique);
}
