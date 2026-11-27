import {
  applicationStageField,
  type EntitySlug,
  followUpField,
  interactionType,
  messageIds,
  readFollowUp,
  type RelatedRecord,
  subjectName,
  type WaitingInput,
  type WaitingList,
  type WaitingSubjectType,
  waitingNotices,
} from "@nextrole/shared";
import type { PgColumn } from "drizzle-orm/pg-core";
import { kindPart, type Row } from "../entities/kinds.js";
import { waitingThreads } from "../entities/parts.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import type { JournalReader } from "../journal/journal.js";
import { waitingFacts } from "./waiting.js";

export interface WaitingSources {
  entities: readonly EntityRegistration[];
  stores: readonly EntityStore[];
}

export type LoadWaiting = (
  db: JournalReader,
  now: Date,
  quietDays: number,
  alsoNamed?: readonly string[],
) => Promise<{ list: WaitingList; interactionNames: ReadonlyMap<string, string> }>;

const subjectTypes = Object.keys(waitingThreads) as WaitingSubjectType[];

const waitingFields = new Set<string>([followUpField.key, applicationStageField.key]);

export function waitingList({ entities, stores }: WaitingSources): LoadWaiting {
  const storeOf = (slug: EntitySlug) => registrationOf(stores.map((store) => ({ type: store.type, store })), slug).store;
  const subjects = subjectTypes.map((slug) => {
    const { table, type } = registrationOf(entities, slug);
    const fields = type.fields.filter((field) => waitingFields.has(field.key));
    const columns: Record<string, PgColumn> = { id: table.id };
    for (const field of fields) for (const key of Object.keys(kindPart(field).write(field, null))) columns[key] = table[key] as PgColumn;
    return { slug, table, fields, columns, reads: waitingThreads[slug] };
  });
  const named = async (db: JournalReader, slug: EntitySlug, ids: readonly string[]) =>
    ids.length === 0 ? new Map<string, RelatedRecord>() : await storeOf(slug).related(db, ids);

  return async (db, now, quietDays, alsoNamed = []) => {
    const inputs: WaitingInput[] = [];
    for (const { slug, table, fields, columns, reads } of subjects) {
      const rows = (await db.select(columns).from(table)) as Row[];
      const ids = rows.map((row) => row.id as string);
      const threads = await reads.thread(db, ids, now);
      const history = "histories" in reads ? await reads.histories(db, ids, now) : undefined;
      for (const row of rows) {
        const record = { id: row.id as string, values: Object.fromEntries(fields.map((field) => [field.key, kindPart(field).read(field, row)])) };
        const facts = waitingFacts(record, { now, quietDays, threads, history });
        inputs.push({ type: slug, id: record.id, facts, followUp: readFollowUp(record.values[followUpField.key]), nextPlanned: threads.get(record.id)?.nextPlanned ?? null });
      }
    }
    const { notices, next } = waitingNotices(inputs);
    const names = new Map<string, RelatedRecord>();
    for (const slug of subjectTypes) {
      const ids = notices.filter((notice) => notice.type === slug).map((notice) => notice.id);
      for (const [id, record] of await named(db, slug, ids)) names.set(id, record);
    }
    const messageList = messageIds(notices);
    const interactionIds = [...new Set([...messageList, ...alsoNamed])];
    const interactionNames = new Map([...(await named(db, interactionType.slug as EntitySlug, interactionIds))].map(([id, record]) => [id, record.title]));
    const messages = Object.fromEntries(
      messageList.flatMap((id) => {
        const title = interactionNames.get(id);
        return title === undefined ? [] : [[id, title]];
      }),
    );
    const subjectsNamed = notices.flatMap((notice) => {
      const record = names.get(notice.id);
      return record ? [{ ...notice, name: subjectName(notice.type, record) }] : [];
    });
    return { list: { subjects: subjectsNamed, messages, next }, interactionNames };
  };
}
