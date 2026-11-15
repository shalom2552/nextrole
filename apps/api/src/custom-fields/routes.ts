import {
  type CustomFieldDefinition,
  type EntitySlug,
  entityTypes,
  isBuiltInList,
  isNewList,
  isTimeZone,
  isUuid,
  type ListChoice,
  listTitleTaken,
  type OptionListRef,
  parseCustomFieldCreate,
  parseCustomFieldPatch,
} from "@jobtracker/shared";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "../db/database.js";
import { pgErrorCode, pgErrorConstraint, pgErrors } from "../db/errors.js";
import type { Journal, JournalTx } from "../journal/journal.js";
import { OptionListRefusal } from "../option-lists/store.js";
import type { UserListStore } from "../option-lists/user-lists.js";
import { type CustomFieldStore, CustomFieldGone, type ExpectedLoss, LossesChanged, OrderStale } from "./store.js";

interface IdParams {
  id: string;
}

const gone = "This field was deleted. Reload the page.";

class PatchInvalid extends Error {
  readonly errors: Partial<Record<string, string>>;

  constructor({ message, errors }: { message: string; errors: Partial<Record<string, string>> }) {
    super(message);
    this.errors = errors;
  }
}

const isLossList = (value: unknown): value is ExpectedLoss[] =>
  Array.isArray(value) &&
  value.every((loss) => loss && typeof loss === "object" && typeof loss.id === "string" && typeof loss.value === "string");

const plural = (count: number) => (count === 1 ? "1 value" : `${count} values`);

function typeOf(slug: unknown) {
  return entityTypes.find((type) => type.slug === slug);
}

export function customFieldRoutes(db: Db, store: CustomFieldStore, userLists: UserListStore, journal: Journal) {
  async function refusing<T>(reply: FastifyReply, write: () => Promise<T>) {
    try {
      return await write();
    } catch (error) {
      if (error instanceof CustomFieldGone) return reply.code(404).send({ message: gone });
      if (error instanceof PatchInvalid) return reply.code(400).send({ message: error.message, errors: error.errors });
      if (error instanceof OptionListRefusal) return reply.code(error.status).send({ message: error.message, errors: { list: error.message } });
      if (error instanceof LossesChanged) {
        return reply.code(409).send({
          message: `Values changed. This change would now clear ${plural(error.lost)}. Review and try again.`,
        });
      }
      if (error instanceof OrderStale) {
        return reply.code(409).send({ message: "Fields changed elsewhere. Reload the page." });
      }
      if (pgErrorCode(error) === pgErrors.uniqueViolation) {
        if (pgErrorConstraint(error) === "user_lists_title_unique") {
          return reply.code(409).send({ message: listTitleTaken, errors: { list: listTitleTaken } });
        }
        return reply.code(409).send({ message: "A field with this name exists." });
      }
      throw error;
    }
  }

  // Beside the patch, the body carries the user's zone (a kind or settings change reads dates in it) and, on a PATCH,
  // the losses the preview showed: absent means none.
  function splitBody(reply: FastifyReply, body: unknown) {
    const { timeZone = "UTC", lost = [], ...patch } = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    if (!isTimeZone(timeZone)) {
      reply.code(400).send({ message: "Unknown time zone.", errors: { timeZone: "Unknown time zone." } });
      return undefined;
    }
    if (!isLossList(lost)) {
      reply.code(400).send({ message: "lost must be the list the preview returned.", errors: { lost: "lost must be the list the preview returned." } });
      return undefined;
    }
    return { patch: body === null || typeof body !== "object" ? body : patch, timeZone, lost };
  }

  async function parsePatch(db: Db | JournalTx, current: CustomFieldDefinition, patch: unknown) {
    const type = typeOf(current.entityType);
    if (!type) throw new CustomFieldGone();
    return parseCustomFieldPatch(type, await store.list(db), current, patch);
  }

  // A new list is made here, filled with `seed`; a picked user list is held so it is not deleted under the field.
  async function listRef(tx: JournalTx, list: ListChoice, seed: () => Promise<string[]>): Promise<OptionListRef> {
    if (!isNewList(list)) {
      if (isBuiltInList(list) || (await userLists.hold(tx, list))) return list;
      throw new PatchInvalid({ message: "Pick a list.", errors: { list: "Pick a list." } });
    }
    const created = await userLists.create(tx, { title: list.new, colored: false });
    await userLists.options(created).seed(tx, await seed());
    return created.id;
  }

  async function findDefinition(params: IdParams, reply: FastifyReply): Promise<CustomFieldDefinition | undefined> {
    const found = isUuid(params.id) ? await store.get(db, params.id) : undefined;
    if (!found) reply.code(404).send({ message: "Field not found." });
    return found;
  }

  return async (app: FastifyInstance) => {
    app.get<{ Querystring: { entityType?: string } }>("/api/custom-fields", async (request, reply) => {
      const { entityType } = request.query;
      if (entityType !== undefined && !typeOf(entityType)) {
        return reply.code(404).send({ message: "Record type not found." });
      }
      return store.withFilled(db, await store.list(db, entityType as EntitySlug | undefined));
    });

    app.post("/api/custom-fields", async (request, reply) => {
      const { entityType, ...draft } = (request.body ?? {}) as Record<string, unknown>;
      const type = typeOf(entityType);
      if (!type) return reply.code(400).send({ message: "Pick a record type.", errors: { entityType: "Pick a record type." } });
      const parsed = parseCustomFieldCreate(type, await store.list(db), draft);
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      return refusing(reply, async () => {
        const draft = parsed.value;
        const written = await journal.record(`Added field “${draft.label}”`, async (tx) =>
          store.create(
            tx,
            type.slug,
            draft.kind === "list" ? { ...draft, list: await listRef(tx, draft.list, async () => []) } : draft,
          ),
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
      return refusing(reply, async () => {
        const first = await parsePatch(db, loaded, patch);
        if (!first.ok) throw new PatchInvalid(first);
        // Parsed again against the row as locked: a change that landed since the first read must not be undone or
        // converted from the wrong kind.
        const written = await journal.record(`Edited field “${first.value.label}”`, async (tx) => {
          const current = await store.lock(tx, loaded.id);
          if (!current) throw new CustomFieldGone();
          const parsed = await parsePatch(tx, current, patch);
          if (!parsed.ok) throw new PatchInvalid(parsed);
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
      return refusing(reply, async () => {
        const parsed = await parsePatch(db, current, body.patch);
        if (!parsed.ok) throw new PatchInvalid(parsed);
        return { lost: await store.losses(db, current, parsed.value, body.timeZone) };
      });
    });

    app.put("/api/custom-fields/order", async (request, reply) => {
      const body = (request.body ?? {}) as { entityType?: unknown; ids?: unknown };
      const type = typeOf(body.entityType);
      if (!type) return reply.code(400).send({ message: "Pick a record type." });
      const { ids } = body;
      if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string" && isUuid(id))) {
        return reply.code(400).send({ message: "ids must be a list of field ids." });
      }
      return refusing(reply, async () => {
        const written = await journal.record(`Reordered ${type.labels.singular.toLowerCase()} fields`, (tx) =>
          store.reorder(tx, type.slug, ids as string[]),
        );
        return { ...written, data: await store.withFilled(db, written.data) };
      });
    });

    app.delete<{ Params: IdParams }>("/api/custom-fields/:id", async (request, reply) => {
      const current = await findDefinition(request.params, reply);
      if (!current) return reply;
      return refusing(reply, async () => {
        const written = await journal.record(`Deleted field “${current.label}”`, (tx) => store.remove(tx, current.id));
        return { ...written, data: current };
      });
    });
  };
}
