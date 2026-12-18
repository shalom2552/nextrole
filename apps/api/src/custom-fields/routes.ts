import {
  changeLabel,
  copy,
  type CustomFieldDefinition,
  customizableTypeOf,
  type CustomFieldPreview,
  type EntitySlug,
  entityTypeOf,
  isBuiltInList,
  isNewList,
  isRecord,
  isTimeZone,
  isUuid,
  type ListChoice,
  type OptionListRef,
  parseCustomFieldCreate,
  parseCustomFieldPatch,
} from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { Refusal, refusingViolations, accepted } from "../errors.js";
import type { Journal, JournalTx } from "../journal/journal.js";
import { titleTaken, type UserListStore } from "../option-lists/user-lists.js";
import { userListTitleUnique } from "../option-lists/user-tables.js";
import { queryOf } from "../query.js";
import { type CustomFieldStore, CustomFieldGone, type ExpectedLoss } from "./store.js";
import { fieldLabelUnique } from "./table.js";

interface IdParams {
  id: string;
}

const isLossList = (value: unknown): value is ExpectedLoss[] => Array.isArray(value) && value.every((loss) => isRecord(loss) && typeof loss.id === "string" && typeof loss.value === "string");

export function customFieldRoutes(db: Db, store: CustomFieldStore, userLists: UserListStore, journal: Journal) {
  const refusing = <T>(write: () => Promise<T>) =>
    refusingViolations(
      {
        [fieldLabelUnique]: copy.server.fields.nameTakenError,
        [userListTitleUnique]: titleTaken("list"),
      },
      write,
    );

  function splitBody(body: unknown) {
    const { timeZone = "UTC", lost = [], ...patch } = isRecord(body) ? body : {};
    if (!isTimeZone(timeZone)) {
      const message = copy.server.fields.timeZoneError(String(timeZone));
      throw new Refusal(400, message, { timeZone: message });
    }
    if (!isLossList(lost)) throw new Refusal(400, copy.server.fields.lostError, { lost: copy.server.fields.lostError });
    return { patch: isRecord(body) ? patch : body, timeZone, lost };
  }

  async function parsePatch(db: Db | JournalTx, current: CustomFieldDefinition, patch: unknown) {
    const type = entityTypeOf(current.entityType);
    if (!type) throw new CustomFieldGone();
    return parseCustomFieldPatch(type, await store.list(db), current, patch);
  }

  async function listRef(tx: JournalTx, list: ListChoice, seed: () => Promise<string[]>): Promise<OptionListRef> {
    if (!isNewList(list)) {
      if (isBuiltInList(list) || (await userLists.hold(tx, list))) return list;
      throw new Refusal(400, copy.server.fields.pickListError, { list: copy.server.fields.pickListError });
    }
    const created = await userLists.create(tx, { title: list.new }, "list");
    await userLists.options(created).seed(
      tx,
      (await seed()).map((name) => ({ name })),
    );
    return created.id;
  }

  async function findDefinition(params: IdParams): Promise<CustomFieldDefinition> {
    const found = isUuid(params.id) ? await store.get(db, params.id) : undefined;
    if (!found) throw new Refusal(404, copy.server.fields.notFoundError);
    return found;
  }

  return async (app: FastifyInstance) => {
    app.get<{ Querystring: { entityType?: string } }>("/api/custom-fields", { schema: queryOf("entityType") }, async (request) => {
      const { entityType } = request.query;
      if (entityType !== undefined && !entityTypeOf(entityType)) throw new Refusal(400, copy.server.unknownRecordTypeError(entityType));
      return store.list(db, entityType as EntitySlug | undefined);
    });

    app.get<{ Querystring: { entityType?: string } }>("/api/custom-fields/filled", { schema: queryOf("entityType") }, async (request) => {
      const type = entityTypeOf(request.query.entityType);
      if (!type) throw new Refusal(400, copy.server.pickRecordTypeError);
      return store.filled(db, type.slug);
    });

    app.post("/api/custom-fields", async (request) => {
      const { entityType, ...body } = (request.body ?? {}) as Record<string, unknown>;
      const type = customizableTypeOf(entityType);
      if (!type) throw new Refusal(400, copy.server.pickRecordTypeError, { entityType: copy.server.pickRecordTypeError });
      const draft = accepted(parseCustomFieldCreate(type, await store.list(db), body));
      return refusing(async () => {
        const written = await journal.record(changeLabel.added(copy.terms.field, draft.label), async (tx) => store.create(tx, type.slug, draft, (list) => listRef(tx, list, async () => [])));
        return written;
      });
    });

    app.patch<{ Params: IdParams }>("/api/custom-fields/:id", async (request) => {
      const loaded = await findDefinition(request.params);
      const { patch, timeZone, lost } = splitBody(request.body);
      return refusing(async () => {
        const first = accepted(await parsePatch(db, loaded, patch));
        const { list } = first as { list?: ListChoice };
        const userList = typeof list === "string" && !isBuiltInList(list) ? await userLists.get(db, list) : undefined;
        const written = await journal.record(
          changeLabel.fieldPatched(loaded, first, () => userList?.title),
          async (tx) => {
            const current = await store.lock(tx, loaded.id);
            if (!current) throw new CustomFieldGone();
            const parsed = accepted(await parsePatch(tx, current, patch));
            return store.update(tx, current, parsed, timeZone, lost, (list, seed) => listRef(tx, list, seed));
          },
        );
        return written;
      });
    });

    app.post<{ Params: IdParams }>("/api/custom-fields/:id/preview", async (request) => {
      const current = await findDefinition(request.params);
      const body = splitBody(request.body);
      return refusing(async () => {
        const parsed = accepted(await parsePatch(db, current, body.patch));
        const preview: CustomFieldPreview = { lost: await store.losses(db, current, parsed, body.timeZone) };
        return preview;
      });
    });

    app.put("/api/custom-fields/order", async (request) => {
      const body = (request.body ?? {}) as { entityType?: unknown; ids?: unknown };
      const type = entityTypeOf(body.entityType);
      if (!type) throw new Refusal(400, copy.server.pickRecordTypeError);
      const { ids } = body;
      if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string" && isUuid(id))) throw new Refusal(400, copy.server.fields.orderError);
      return refusing(async () => {
        const written = await journal.record(changeLabel.changedWhole({ text: copy.changes.typeFields(type.labels), user: false }, "reordered"), (tx) => store.reorder(tx, type.slug, ids as string[]));
        return written;
      });
    });

    app.delete<{ Params: IdParams }>("/api/custom-fields/:id", async (request) => {
      const current = await findDefinition(request.params);
      return refusing(async () => {
        const written = await journal.record(changeLabel.deleted(copy.terms.field, current.label), (tx) => store.remove(tx, current.id));
        return { ...written, data: current };
      });
    });
  };
}
