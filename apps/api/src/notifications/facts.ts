import {
  applicationStageField,
  type EntitySlug,
  followUpField,
  interactionType,
  messageIds,
  type NotificationFacts,
  readFollowUp,
  type RelatedRecord,
  type Settings,
  subjectName,
  type WaitingInput,
  type WaitingSubjectType,
  waitingNotices,
} from "@nextrole/shared";
import type { PgColumn } from "drizzle-orm/pg-core";
import { waitingThreads } from "../entities/parts.js";
import { kindPart, type Row } from "../entities/kinds.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { waitingFacts } from "../interactions/waiting.js";
import type { JournalReader } from "../journal/journal.js";

export interface FactsSources {
  entities: readonly EntityRegistration[];
  stores: readonly EntityStore[];
  settings: (db: JournalReader) => Promise<Settings>;
}

export type LoadFacts = (db: JournalReader, now: Date) => Promise<{ facts: NotificationFacts; settings: Settings }>;

const subjectTypes = Object.keys(waitingThreads) as WaitingSubjectType[];

const waitingFields = new Set<string>([followUpField.key, applicationStageField.key]);

export function notificationFacts({ entities, stores, settings }: FactsSources): LoadFacts {
  const storeOf = (slug: EntitySlug) => registrationOf(stores.map((store) => ({ type: store.type, store })), slug).store;
  const subjects = subjectTypes.map((slug) => {
    const { table, type } = registrationOf(entities, slug);
    const fields = type.fields.filter((field) => waitingFields.has(field.key));
    const columns: Record<string, PgColumn> = { id: table.id };
    for (const field of fields) for (const key of Object.keys(kindPart(field).write(field, null))) columns[key] = table[key] as PgColumn;
    return { slug, table, fields, columns, reads: waitingThreads[slug] };
  });

  return async (db, now) => {
    const current = await settings(db);
    const inputs: WaitingInput[] = [];
    for (const { slug, table, fields, columns, reads } of subjects) {
      const rows = (await db.select(columns).from(table)) as Row[];
      const ids = rows.map((row) => row.id as string);
      const threads = await reads.thread(db, ids, now);
      const history = "histories" in reads ? await reads.histories(db, ids, now) : undefined;
      for (const row of rows) {
        const record = { id: row.id as string, values: Object.fromEntries(fields.map((field) => [field.key, kindPart(field).read(field, row)])) };
        const facts = waitingFacts(record, { now, quietDays: current.quietDays, threads, history });
        inputs.push({ type: slug, id: record.id, facts, followUp: readFollowUp(record.values[followUpField.key]), nextPlanned: threads.get(record.id)?.nextPlanned ?? null });
      }
    }
    const { notices, next } = waitingNotices(inputs);
    const named = async (slug: EntitySlug, ids: readonly string[]) => (ids.length === 0 ? new Map<string, RelatedRecord>() : await storeOf(slug).related(db, ids));
    const names = new Map<string, RelatedRecord>();
    for (const slug of subjectTypes) {
      const ids = notices.filter((notice) => notice.type === slug).map((notice) => notice.id);
      for (const [id, record] of await named(slug, ids)) names.set(id, record);
    }
    const messages = Object.fromEntries([...(await named(interactionType.slug as EntitySlug, messageIds(notices)))].map(([id, record]) => [id, record.title]));
    const waiting = notices.flatMap((notice) => {
      const record = names.get(notice.id);
      return record ? [{ ...notice, name: subjectName(notice.type, record) }] : [];
    });
    return { facts: { waiting: { subjects: waiting, messages, next } }, settings: current };
  };
}
