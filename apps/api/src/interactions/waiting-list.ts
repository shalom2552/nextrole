import {
  applicationStageField,
  countByStage,
  type EntitySlug,
  followUpField,
  interactionType,
  messageIds,
  readFollowUp,
  type RelatedRecord,
  type StageCounts,
  stageOf,
  subjectName,
  type WaitingInput,
  type WaitingList,
  type WaitingSubjectType,
  waitingNotices,
  waitingState,
} from "@nextrole/shared";
import type { PgColumn } from "drizzle-orm/pg-core";
import { kindPart, type Row } from "../entities/kinds.js";
import { waitingThreads } from "../entities/parts.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import type { JournalReader } from "../journal/journal.js";
import { waitingFacts } from "./waiting.js";
import { live } from "../entities/table.js";

interface WaitingSources {
  entities: readonly EntityRegistration[];
  stores: readonly EntityStore[];
}

export type LoadWaiting = (db: JournalReader, now: Date, quietDays: number, alsoNameInteractions?: readonly string[]) => Promise<{ list: WaitingList; interactionNames: ReadonlyMap<string, string> }>;

const subjectTypes = Object.keys(waitingThreads) as WaitingSubjectType[];

const waitingFields = new Set<string>([followUpField.key, applicationStageField.key]);

type SubjectRead = ReturnType<typeof subjectReads>[number];

function subjectReads(entities: readonly EntityRegistration[], slugs: readonly WaitingSubjectType[]) {
  return slugs.map((slug) => {
    const { table, type } = registrationOf(entities, slug);
    const fields = type.fields.filter((field) => waitingFields.has(field.key));
    const columns: Record<string, PgColumn> = { id: table.id };
    for (const field of fields) for (const key of Object.keys(kindPart(field).write(field, null))) columns[key] = table[key] as PgColumn;
    return { slug, table, fields, columns, reads: waitingThreads[slug] };
  });
}

async function inputsOf(db: JournalReader, { slug, table, fields, columns, reads }: SubjectRead, now: Date, quietDays: number) {
  const rows = (await db.select(columns).from(table).where(live(table))) as Row[];
  const ids = rows.map((row) => row.id as string);
  const [threads, history] = await Promise.all([reads.thread(db, ids, now), "histories" in reads ? reads.histories(db, ids, now) : undefined]);
  return rows.map((row) => {
    const record = { id: row.id as string, values: Object.fromEntries(fields.map((field) => [field.key, kindPart(field).read(field, row)])) };
    const facts = waitingFacts(record, { now, quietDays, threads, history });
    const input: WaitingInput = { type: slug, id: record.id, facts, followUp: readFollowUp(record.values[followUpField.key]), nextPlanned: threads.get(record.id)?.nextPlanned ?? null };
    return { input, values: record.values };
  });
}

export type LoadStageCounts = (db: JournalReader, now: Date, quietDays: number) => Promise<StageCounts>;

export function stageCounts(entities: readonly EntityRegistration[]): LoadStageCounts {
  const [applications] = subjectReads(entities, ["applications"]) as [SubjectRead];
  return async (db, now, quietDays) => {
    const read = await inputsOf(db, applications, now, quietDays);
    const { next } = waitingNotices(read.map(({ input }) => input));
    return { counts: countByStage(read.map(({ input, values }) => ({ stage: stageOf(values), waiting: waitingState(input.facts) }))), next };
  };
}

export function waitingLoader({ entities, stores }: WaitingSources): LoadWaiting {
  const storeOf = (slug: EntitySlug) =>
    registrationOf(
      stores.map((store) => ({ type: store.type, store })),
      slug,
    ).store;
  const subjects = subjectReads(entities, subjectTypes);
  const named = async (db: JournalReader, slug: EntitySlug, ids: readonly string[]) => (ids.length === 0 ? new Map<string, RelatedRecord>() : await storeOf(slug).related(db, ids));

  return async (db, now, quietDays, alsoNameInteractions = []) => {
    const read = await Promise.all(subjects.map((subject) => inputsOf(db, subject, now, quietDays)));
    const { notices, next } = waitingNotices(read.flat().map(({ input }) => input));
    const messageList = messageIds(notices);
    const interactionIds = [...new Set([...messageList, ...alsoNameInteractions])];
    const [interactionRecords, ...subjectRecords] = await Promise.all([
      named(db, interactionType.slug as EntitySlug, interactionIds),
      ...subjectTypes.map((slug) =>
        named(
          db,
          slug,
          notices.filter((notice) => notice.type === slug).map((notice) => notice.id),
        ),
      ),
    ]);
    const names = new Map(subjectRecords.flatMap((records) => [...records]));
    const interactionNames = new Map([...interactionRecords].map(([id, record]) => [id, record.title]));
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
