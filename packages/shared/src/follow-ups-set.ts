import { bulkLimit } from "./bulk.js";
import { copy } from "./copy/index.js";
import type { EntityRecord } from "./fields/entity-values.js";
import { type FollowUp, followUpField } from "./fields/follow-up.js";
import { parseFieldValue } from "./fields/values.js";
import { isUuid } from "./ids.js";
import { type FieldsResult, failFields, isRecord } from "./parse.js";
import { type EntitySlug, entityTypes } from "./registry.js";

export const followUpsPath = "/api/follow-ups";

export const followUpTypes: readonly EntitySlug[] = entityTypes.flatMap((type) => (type.fields.some((field) => field.key === followUpField.key) ? [type.slug] : []));

export interface RecordRef {
  type: EntitySlug;
  id: string;
}

export interface FollowUpsSet {
  records: RecordRef[];
  followUp: FollowUp | null;
}

export interface FollowUpWritten {
  type: EntitySlug;
  record: EntityRecord;
}

const isFollowUpRef = (value: unknown): value is RecordRef => isRecord(value) && followUpTypes.includes(value.type as EntitySlug) && isUuid(value.id);

export function parseFollowUpsSet(body: unknown): FieldsResult<FollowUpsSet> {
  const records = isRecord(body) ? body.records : undefined;
  if (!isRecord(body) || !Array.isArray(records) || !records.every(isFollowUpRef)) return { ok: false, message: copy.lists.bulk.idsError, errors: {} };
  const unique = new Map(records.map(({ type, id }) => [`${type}/${id.toLowerCase()}`, { type, id: id.toLowerCase() }]));
  if (unique.size === 0 || unique.size > bulkLimit) return { ok: false, message: copy.lists.bulk.limitError(bulkLimit), errors: {} };
  if (!Object.hasOwn(body, followUpField.key)) return failFields({ [followUpField.key]: copy.fields.followUp.shape(followUpField.label) });
  const followUp = parseFieldValue(followUpField, body[followUpField.key]);
  if (!followUp.ok) return failFields({ [followUpField.key]: followUp.message });
  return { ok: true, value: { records: [...unique.values()], followUp: followUp.value as FollowUp | null } };
}
