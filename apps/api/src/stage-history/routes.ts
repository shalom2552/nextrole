import {
  applicationStageField,
  changeLabel,
  copy,
  type EntityRecord,
  isUuid,
  type StageHistoryEntry,
  type StageHistoryWritten,
} from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { recordRoute } from "../entities/record-route.js";
import type { EntityRegistration } from "../entities/registration.js";
import { type EntityStore, noSuchRecord, RecordGone } from "../entities/store.js";
import { Refusal, accepted } from "../errors.js";
import type { Journal, JournalTx } from "../journal/journal.js";
import { apiOptionListParts, optionNames } from "../option-lists/parts.js";
import { entryGone, type StageHistoryStore } from "./store.js";

interface HistoryParams {
  id: string;
}

interface EntryParams extends HistoryParams {
  entryId: string;
}

export function stageHistoryRoutes(db: Db, store: StageHistoryStore, applications: EntityStore, registration: EntityRegistration, journal: Journal) {
  const url = `/api/entities/${applications.type.slug}/:id/stage-history`;

  async function findApplication(id: string): Promise<EntityRecord> {
    const record = isUuid(id) ? await applications.get(db, id) : undefined;
    if (!record) throw new RecordGone(noSuchRecord(applications.type));
    return record;
  }

  async function findEntry(params: EntryParams): Promise<EntityRecord> {
    const application = await findApplication(params.id);
    if (!isUuid(params.entryId)) throw new Refusal(404, entryGone);
    return application;
  }

  const entryName = { text: copy.terms.stageHistoryEntry.title.one, user: false };
  const stageName = { text: applicationStageField.label, user: false };

  async function write(application: EntityRecord, how: "added" | "changed" | "deleted", change: (tx: JournalTx) => Promise<StageHistoryEntry[]>) {
    const name = await applications.oneLine(db, application);
    const label = async (tx: JournalTx, { record }: StageHistoryWritten) => {
      const stageId = record.values[applicationStageField.key];
      if (stageId !== application.values[applicationStageField.key] && typeof stageId === "string") {
        const stage = (await optionNames(tx, apiOptionListParts, applicationStageField.list, [stageId])).get(stageId);
        if (stage !== undefined) return changeLabel.nowIs(stageName, name, stage);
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
    recordRoute(app, db, registration, "stage-history", (id) => store.list(db, id));

    app.post<{ Params: HistoryParams }>(url, async (request) => {
      const application = await findApplication(request.params.id);
      const draft = accepted(store.parse(request.body, "create"));
      return write(application, "added", (tx) => store.add(tx, application.id, draft));
    });

    app.patch<{ Params: EntryParams }>(`${url}/:entryId`, async (request) => {
      const application = await findEntry(request.params);
      const patch = accepted(store.parse(request.body, "update"));
      return write(application, "changed", (tx) => store.edit(tx, application.id, request.params.entryId, patch));
    });

    app.delete<{ Params: EntryParams }>(`${url}/:entryId`, async (request) => {
      const application = await findEntry(request.params);
      return write(application, "deleted", (tx) => store.remove(tx, application.id, request.params.entryId));
    });
  };
}
