import {
  changeLabel,
  copy,
  type CustomFieldDefinition,
  type EntitySlug,
  entityTypeOf,
  type FieldErrors,
  isBuiltInList,
  isNewList,
  isRecord,
  isTimeZone,
  isUuid,
  type ListChoice,
  listTitleTaken,
  type OptionListRef,
  parseCustomFieldCreate,
  parseCustomFieldPatch,
} from "@nextrole/shared";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "../db/database.js";
import { Refusal, refusingViolations } from "../errors.js";
import type { Journal, JournalTx } from "../journal/journal.js";
import type { UserListStore } from "../option-lists/user-lists.js";
import { userListTitleUnique } from "../option-lists/user-tables.js";
import { queryOf } from "../query.js";
import { type CustomFieldStore, CustomFieldGone, type ExpectedLoss } from "./store.js";
import { fieldLabelUnique } from "./table.js";

interface IdParams {
  id: string;
}

const invalid = ({ message, errors }: { message: string; errors: FieldErrors }) => new Refusal(400, message, errors);

const isLossList = (value: unknown): value is ExpectedLoss[] =>
  Array.isArray(value) &&
  value.every((loss) => isRecord(loss) && typeof loss.id === "string" && typeof loss.value === "string");

export function customFieldRoutes(db: Db, store: CustomFieldStore, userLists: UserListStore, journal: Journal) {
  // A field name taken meanwhile, or the title of the new list it makes.
  const refusing = <T>(write: () => Promise<T>) =>
    refusingViolations(
      {
        [fieldLabelUnique]: copy.server.fields.nameTakenError,
        [userListTitleUnique]: new Refusal(409, listTitleTaken, { list: listTitleTaken }),
      },
      write,
    );

  // Beside the patch, the body carries the user's zone (a kind or settings change reads dates in it) and, on a PATCH,
  // the losses the preview showed: absent means none.
  function splitBody(reply: FastifyReply, body: unknown) {
    const { timeZone = "UTC", lost = [], ...patch } = isRecord(body) ? body : {};
    if (!isTimeZone(timeZone)) {
      const message = copy.server.fields.timeZoneError(String(timeZone));
      reply.code(400).send({ message, errors: { timeZone: message } });
      return undefined;
    }
    if (!isLossList(lost)) {
      reply.code(400).send({ message: copy.server.fields.lostError, errors: { lost: copy.server.fields.lostError } });
      return undefined;
    }
    return { patch: isRecord(body) ? patch : body, timeZone, lost };
  }

  async function parsePatch(db: Db | JournalTx, current: CustomFieldDefinition, patch: unknown) {
    const type = entityTypeOf(current.entityType);
    if (!type) throw new CustomFieldGone();
    return parseCustomFieldPatch(type, await store.list(db), current, patch);
  }

  // A new list is made here, filled with `seed`; a picked user list is held so it is not deleted under the field.
  async function listRef(tx: JournalTx, list: ListChoice, seed: () => Promise<string[]>): Promise<OptionListRef> {
    if (!isNewList(list)) {
      if (isBuiltInList(list) || (await userLists.hold(tx, list))) return list;
      throw invalid({ message: copy.server.fields.pickListError, errors: { list: copy.server.fields.pickListError } });
    }
    try {
      const created = await userLists.create(tx, { title: list.new });
      await userLists.options(created).seed(tx, await seed());
      return created.id;
    } catch (error) {
      // The new list's refusal (its title taken, an empty Colors list) belongs to the list control.
      if (error instanceof Refusal && !error.errors) throw new Refusal(error.status, error.message, { list: error.message });
      throw error;
    }
  }

  async function findDefinition(params: IdParams, reply: FastifyReply): Promise<CustomFieldDefinition | undefined> {
    const found = isUuid(params.id) ? await store.get(db, params.id) : undefined;
    if (!found) reply.code(404).send({ message: copy.server.fields.notFoundError });
    return found;
  }

  return async (app: FastifyInstance) => {
    app.get<{ Querystring: { entityType?: string } }>("/api/custom-fields", { schema: queryOf("entityType") }, async (request, reply) => {
      const { entityType } = request.query;
      if (entityType !== undefined && !entityTypeOf(entityType)) return reply.code(400).send({ message: copy.server.unknownRecordTypeError(entityType) });
      return store.withFilled(db, await store.list(db, entityType as EntitySlug | undefined));
    });

    app.post("/api/custom-fields", async (request, reply) => {
      const { entityType, ...draft } = (request.body ?? {}) as Record<string, unknown>;
      const type = entityTypeOf(entityType);
      if (!type) return reply.code(400).send({ message: copy.server.pickRecordTypeError, errors: { entityType: copy.server.pickRecordTypeError } });
      const parsed = parseCustomFieldCreate(type, await store.list(db), draft);
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      return refusing(async () => {
        const draft = parsed.value;
        const written = await journal.record(changeLabel.added(copy.terms.field, draft.label), async (tx) =>
          store.create(tx, type.slug, draft, (list) => listRef(tx, list, async () => [])),
        );
        return { ...written, data: { ...written.data, filled: 0 } };
      });
    });

    app.patch<{ Params: IdParams }>("/api/custom-fields/:id", async (request, reply) => {
      const loaded = await findDefinition(request.params, reply);
      if (!loaded) return reply;
      const body = splitBody(reply, request.body);
      if (!body) return reply;
      const { patch, timeZone, lost } = body;
      return refusing(async () => {
        const first = await parsePatch(db, loaded, patch);
        if (!first.ok) throw invalid(first);
        // Parsed again against the row as locked: a change that landed since the first read must not be undone or
        // converted from the wrong kind.
        const { list } = first.value as { list?: ListChoice };
        const userList = typeof list === "string" && !isBuiltInList(list) ? await userLists.get(db, list) : undefined;
        const written = await journal.record(changeLabel.fieldPatched(loaded, first.value, () => userList?.title), async (tx) => {
          const current = await store.lock(tx, loaded.id);
          if (!current) throw new CustomFieldGone();
          const parsed = await parsePatch(tx, current, patch);
          if (!parsed.ok) throw invalid(parsed);
          const value = parsed.value;
          // Lock order: the field (above), then the list, its options, then the records convert rewrites.
          const next =
            value.kind === "list"
              ? { ...value, list: await listRef(tx, value.list, () => store.seedNames(tx, current, value, timeZone)) }
              : value;
          const updated = await store.update(tx, next);
          await store.convert(tx, current, next, timeZone, lost);
          return updated;
        });
        const [data] = await store.withFilled(db, [written.data]);
        return { ...written, data };
      });
    });

    // The values a PATCH with this body would drop; nothing is written.
    app.post<{ Params: IdParams }>("/api/custom-fields/:id/preview", async (request, reply) => {
      const current = await findDefinition(request.params, reply);
      if (!current) return reply;
      const body = splitBody(reply, request.body);
      if (!body) return reply;
      return refusing(async () => {
        const parsed = await parsePatch(db, current, body.patch);
        if (!parsed.ok) throw invalid(parsed);
        return { lost: await store.losses(db, current, parsed.value, body.timeZone) };
      });
    });

    app.put("/api/custom-fields/order", async (request, reply) => {
      const body = (request.body ?? {}) as { entityType?: unknown; ids?: unknown };
      const type = entityTypeOf(body.entityType);
      if (!type) return reply.code(400).send({ message: copy.server.pickRecordTypeError });
      const { ids } = body;
      if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string" && isUuid(id))) {
        return reply.code(400).send({ message: copy.server.fields.orderError });
      }
      return refusing(async () => {
        const written = await journal.record(changeLabel.changedWhole({ text: copy.changes.typeFields(type.labels), user: false }, "reordered"), (tx) =>
          store.reorder(tx, type.slug, ids as string[]),
        );
        return { ...written, data: await store.withFilled(db, written.data) };
      });
    });

    app.delete<{ Params: IdParams }>("/api/custom-fields/:id", async (request, reply) => {
      const current = await findDefinition(request.params, reply);
      if (!current) return reply;
      return refusing(async () => {
        const written = await journal.record(changeLabel.deleted(copy.terms.field, current.label), (tx) => store.remove(tx, current.id));
        return { ...written, data: current };
      });
    });
  };
}
