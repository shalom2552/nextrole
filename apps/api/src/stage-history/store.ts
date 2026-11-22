import {
  applicationStageField,
  applicationType,
  copy,
  type EntityRecord,
  type FieldsResult,
  parseStageHistoryEntry,
  type Settings,
  type StageHistoryDraft,
  type StageHistoryEntry,
  type StageHistoryPatch,
  stagesList,
} from "@nextrole/shared";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { apiEntityParts, applicationStageHistory as history } from "../entities/parts.js";
import { type AfterWrite, noSuchRecord, OptionGone, RecordGone } from "../entities/store.js";
import { inBatches, rowParameters } from "../db/batches.js";
import { updateChanged, updateChangedMany } from "../db/update.js";
import { Refusal } from "../errors.js";
import type { JournalReader, JournalTx } from "../journal/journal.js";
import { apiOptionListParts, holdOptions } from "../option-lists/parts.js";

export const entryGone = copy.server.stageHistory.entryGoneError;
export const lastEntry = copy.server.stageHistory.lastEntryError;

const stageKey = applicationStageField.key;

interface Parse {
  (input: unknown, mode: "create"): FieldsResult<StageHistoryDraft>;
  (input: unknown, mode: "update"): FieldsResult<StageHistoryPatch>;
}

export interface StageHistoryStore {
  parse: Parse;
  list: (db: JournalReader, applicationId: string) => Promise<StageHistoryEntry[]>;
  afterWrite: AfterWrite;
  add: (tx: JournalTx, applicationId: string, draft: StageHistoryDraft) => Promise<StageHistoryEntry[]>;
  edit: (tx: JournalTx, applicationId: string, entryId: string, patch: StageHistoryPatch) => Promise<StageHistoryEntry[]>;
  remove: (tx: JournalTx, applicationId: string, entryId: string) => Promise<StageHistoryEntry[]>;
}

interface StoreContext {
  now: () => Date;
  settings: (db: JournalReader) => Promise<Settings>;
}

type Row = typeof history.$inferSelect;

const toEntry = (row: Row): StageHistoryEntry => ({ id: row.id, stageId: row.stageId, enteredAt: row.enteredAt.toISOString() });

const newestFirst = [desc(history.enteredAt), desc(history.id)];

export function createStageHistoryStore({ now, settings }: StoreContext): StageHistoryStore {
  const applications = apiEntityParts.applications.table;

  function parse(input: unknown, mode: "create"): FieldsResult<StageHistoryDraft>;
  function parse(input: unknown, mode: "update"): FieldsResult<StageHistoryPatch>;
  function parse(input: unknown, mode: "create" | "update") {
    return mode === "create" ? parseStageHistoryEntry(input, mode, now()) : parseStageHistoryEntry(input, mode, now());
  }

  async function rows(db: JournalReader, applicationId: string): Promise<Row[]> {
    return db
      .select()
      .from(history)
      .where(eq(history.applicationId, applicationId))
      .orderBy(...newestFirst);
  }

  async function lockRows(tx: JournalTx, applicationId: string): Promise<Row[]> {
    await tx.select({ id: history.id }).from(history).where(eq(history.applicationId, applicationId)).orderBy(asc(history.id)).for("update");
    return rows(tx, applicationId);
  }

  async function list(db: JournalReader, applicationId: string) {
    return (await rows(db, applicationId)).map(toEntry);
  }

  async function follow(tx: JournalTx, records: readonly EntityRecord[]) {
    const ids = records.map((record) => record.id);
    await tx.select({ id: history.id }).from(history).where(inArray(history.applicationId, ids)).orderBy(asc(history.id)).for("update");
    const byApplication = new Map<string, Row[]>();
    for (const row of await inBatches(ids, 1, (batch) =>
      tx
        .select()
        .from(history)
        .where(inArray(history.applicationId, batch))
        .orderBy(...newestFirst),
    )) {
      const entries = byApplication.get(row.applicationId);
      if (entries) entries.push(row);
      else byApplication.set(row.applicationId, [row]);
    }
    const at = now();
    let grace: number | undefined;
    const added: (typeof history.$inferInsert)[] = [];
    const removed: string[] = [];
    const moved = new Map<string, string[]>();
    for (const { id, values } of records) {
      const stageId = values[stageKey] as string;
      const [last, previous] = byApplication.get(id) ?? [];
      if (last?.stageId === stageId) continue;
      grace ??= (await settings(tx)).stageGraceMinutes * 60_000;
      if (!last || grace === 0 || at.getTime() - last.enteredAt.getTime() >= grace) added.push({ applicationId: id, stageId, enteredAt: at });
      else if (previous?.stageId === stageId) removed.push(last.id);
      else moved.set(stageId, [...(moved.get(stageId) ?? []), last.id]);
    }
    await inBatches(added, rowParameters(history), async (batch) => {
      await tx.insert(history).values(batch);
    });
    await inBatches(removed, 1, async (batch) => {
      await tx.delete(history).where(inArray(history.id, batch));
    });
    for (const [stageId, entries] of moved) await updateChangedMany(tx, history, entries, { stageId });
  }

  async function holdStages(tx: JournalTx, wanted?: string) {
    if (!(await holdOptions(tx, apiOptionListParts, stagesList.slug, wanted ? [wanted] : [], "all"))) throw new OptionGone();
  }

  async function manual(tx: JournalTx, applicationId: string, wanted: string | undefined, write: (rows: Row[]) => Promise<void>) {
    await holdStages(tx, wanted);
    const [found] = await tx.select({ id: applications.id }).from(applications).where(eq(applications.id, applicationId)).for("no key update");
    if (!found) throw new RecordGone(noSuchRecord(applicationType));
    await write(await lockRows(tx, applicationId));
    const [newest] = await rows(tx, applicationId);
    if (newest) await updateChanged(tx, applications, applicationId, { [stageKey]: newest.stageId });
    return list(tx, applicationId);
  }

  function entryOf(rows: Row[], entryId: string): Row {
    const entry = rows.find((row) => row.id === entryId);
    if (!entry) throw new Refusal(404, entryGone);
    return entry;
  }

  return {
    parse,

    list,

    async afterWrite(tx, records, values, mode) {
      if (mode === "create") {
        const enteredAt = now();
        await inBatches(records, rowParameters(history), async (batch) => {
          await tx.insert(history).values(batch.map((record) => ({ applicationId: record.id, stageId: record.values[stageKey] as string, enteredAt })));
        });
      } else if (Object.hasOwn(values, stageKey)) await follow(tx, records);
    },

    add: (tx, applicationId, draft) =>
      manual(tx, applicationId, draft.stageId, async () => {
        await tx.insert(history).values({ applicationId, stageId: draft.stageId, enteredAt: new Date(draft.enteredAt) });
      }),

    edit: (tx, applicationId, entryId, patch) =>
      manual(tx, applicationId, patch.stageId, async (rows) => {
        const entry = entryOf(rows, entryId);
        await updateChanged(tx, history, entry.id, {
          ...(patch.stageId !== undefined && { stageId: patch.stageId }),
          ...(patch.enteredAt !== undefined && { enteredAt: new Date(patch.enteredAt) }),
        });
      }),

    remove: (tx, applicationId, entryId) =>
      manual(tx, applicationId, undefined, async (rows) => {
        const entry = entryOf(rows, entryId);
        if (rows.length === 1) throw new Refusal(409, lastEntry);
        await tx.delete(history).where(eq(history.id, entry.id));
      }),
  };
}
