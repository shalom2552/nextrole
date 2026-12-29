import { bulkLimit } from "./bulk.js";
import { copy } from "./copy/index.js";
import type { EntityRecord } from "./fields/entity-values.js";
import { type FollowUp, followUpField } from "./fields/follow-up.js";
import { parseFieldValue } from "./fields/values.js";
import { isUuid } from "./ids.js";
import { type FieldsResult, fail, failFields, isRecord, ok, type ParseResult } from "./parse.js";
import { type EntitySlug, entityTypeOf, entityTypes, type RecordRef, recordKey } from "./registry.js";

export const followUpsPath = "/api/follow-ups";

export const followUpTypes: readonly EntitySlug[] = entityTypes.flatMap((type) => (type.fields.some((field) => field.key === followUpField.key) ? [type.slug] : []));

interface FollowUpsSet {
  records: RecordRef[];
  followUp: FollowUp | null;
}

export interface FollowUpWritten {
  type: EntitySlug;
  record: EntityRecord;
}

const words = copy.server.followUps;

function parseRef(value: unknown): ParseResult<RecordRef> {
  if (!isRecord(value) || typeof value.type !== "string" || typeof value.id !== "string") return fail(words.refError);
  const type = entityTypeOf(value.type);
  if (!type) return fail(copy.server.records.noTypeError(value.type));
  if (!followUpTypes.includes(type.slug)) return fail(words.noFollowUpError(type.labels));
  if (!isUuid(value.id)) return fail(words.idError(value.id));
  return ok({ type: type.slug, id: value.id.toLowerCase() });
}

function parseRefs(body: Record<string, unknown>): ParseResult<RecordRef[]> {
  if (!Array.isArray(body.records)) return fail(words.recordsError);
  const unique = new Map<string, RecordRef>();
  for (const value of body.records) {
    const ref = parseRef(value);
    if (!ref.ok) return ref;
    unique.set(recordKey(ref.value), ref.value);
  }
  if (unique.size === 0 || unique.size > bulkLimit) return fail(copy.lists.bulk.limitError(bulkLimit));
  return ok([...unique.values()]);
}

export function parseFollowUpsSet(body: unknown): FieldsResult<FollowUpsSet> | ParseResult<never> {
  if (!isRecord(body)) return fail(words.recordsError);
  const records = parseRefs(body);
  if (!records.ok) return records;
  if (!Object.hasOwn(body, followUpField.key)) return failFields({ [followUpField.key]: copy.fields.followUp.shape(followUpField.label) });
  const followUp = parseFieldValue(followUpField, body[followUpField.key]);
  if (!followUp.ok) return failFields({ [followUpField.key]: followUp.message });
  return { ok: true, value: { records: records.value, followUp: followUp.value as FollowUp | null } };
}

export const followUpAhead = [1, 3, 7] as const;

const loggedFollowUpOwners = ["applications", "contacts"] as const;

export type LoggedFollowUpOwner = (typeof loggedFollowUpOwners)[number];

export function loggedFollowUpTarget(values: Record<string, unknown>): { type: LoggedFollowUpOwner; ids: string[] } | null {
  for (const type of loggedFollowUpOwners) {
    const linked = values[type];
    const ids = Array.isArray(linked) ? linked.filter((id): id is string => typeof id === "string") : [];
    if (ids.length > 0) return { type, ids };
  }
  return null;
}

export function parseLoggedFollowUp(sent: unknown): FieldsResult<FollowUp | null> {
  if (sent === undefined) return { ok: true, value: null };
  const followUp = parseFieldValue(followUpField, sent);
  return followUp.ok ? { ok: true, value: followUp.value as FollowUp | null } : failFields({ [followUpField.key]: followUp.message });
}
