import {
  applicationStageField,
  changeLabel,
  type EntityRecord,
  isUuid,
  recordIdentity,
  type StageHistoryEntry,
  type StageHistoryWritten,
  stageHistoryEntryName,
} from "@nextrole/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "../db/database.js";
import { type EntityStore, noSuchRecord } from "../entities/store.js";
import type { Journal, JournalTx } from "../journal/journal.js";
import { stages } from "../option-lists/parts.js";
import { entryGone, type StageHistoryStore } from "./store.js";

interface HistoryParams {
  id: string;
}

interface EntryParams extends HistoryParams {
  entryId: string;
}

export function stageHistoryRoutes(db: Db, store: StageHistoryStore, applications: EntityStore, journal: Journal) {
  const url = `/api/entities/${applications.type.slug}/:id/stage-history`;

  async function findApplication(id: string, reply: FastifyReply): Promise<EntityRecord | undefined> {
    const record = isUuid(id) ? await applications.get(db, id) : undefined;
    if (!record) reply.code(404).send({ message: noSuchRecord(applications.type) });
    return record;
  }

  async function findEntry(params: EntryParams, reply: FastifyReply): Promise<EntityRecord | undefined> {
    const application = await findApplication(params.id, reply);
    if (!application) return undefined;
    if (isUuid(params.entryId)) return application;
    reply.code(404).send({ message: entryGone });
    return undefined;
  }

  const entryName = { text: stageHistoryEntryName, user: false };
  const stageName = { text: applicationStageField.label, user: false };

  // A write that moves the Application's Stage says so, as that is the part the user may not see coming.
  function write(application: EntityRecord, how: "added" | "changed" | "deleted", change: (tx: JournalTx) => Promise<StageHistoryEntry[]>) {
    const name = recordIdentity(applications.type, application).oneLine;
    const label = async (tx: JournalTx, { record }: StageHistoryWritten) => {
      const stageId = record.values[applicationStageField.key];
      if (stageId !== application.values[applicationStageField.key] && typeof stageId === "string") {
        const [stage] = await tx.select({ name: stages.name }).from(stages).where(eq(stages.id, stageId));
        if (stage) return changeLabel.nowIs(stageName, name, stage.name);
      }
      return how === "changed" ? changeLabel.changed(entryName, name) : changeLabel.partOf(entryName, name, how);
    };
    return journal.record(label, async (tx): Promise<StageHistoryWritten> => {
      const entries = await change(tx);
      const record = await applications.get(tx, application.id);
      if (!record) throw new Error(`application ${application.id} vanished during a write`);
      return { entries, record };
    });
  }

  return async (app: FastifyInstance) => {
    app.get<{ Params: HistoryParams }>(url, async (request, reply) => {
      const application = await findApplication(request.params.id, reply);
      return application ? store.list(db, application.id) : reply;
    });

    app.post<{ Params: HistoryParams }>(url, async (request, reply) => {
      const application = await findApplication(request.params.id, reply);
      if (!application) return reply;
      const parsed = store.parse(request.body, "create");
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      return write(application, "added", (tx) => store.add(tx, application.id, parsed.value));
    });

    app.patch<{ Params: EntryParams }>(`${url}/:entryId`, async (request, reply) => {
      const application = await findEntry(request.params, reply);
      if (!application) return reply;
      const parsed = store.parse(request.body, "update");
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      return write(application, "changed", (tx) => store.edit(tx, application.id, request.params.entryId, parsed.value));
    });

    app.delete<{ Params: EntryParams }>(`${url}/:entryId`, async (request, reply) => {
      const application = await findEntry(request.params, reply);
      if (!application) return reply;
      return write(application, "deleted", (tx) => store.remove(tx, application.id, request.params.entryId));
    });
  };
}
