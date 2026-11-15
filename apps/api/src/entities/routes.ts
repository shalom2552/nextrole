import { type EntityRecord, entityTitle, isRecord, isUuid, parseEntityValues, type ResolvedEntityType } from "@jobtracker/shared";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "../db/database.js";
import { pgErrorCode, pgErrors } from "../db/errors.js";
import type { Journal } from "../journal/journal.js";
import { type EntityStore, FieldGone, OptionGone, RecordGone, RelationGone, RowGone } from "./store.js";

interface TypeParams {
  slug: string;
}

interface RecordParams extends TypeParams {
  id: string;
}

const optionGone = "An option was deleted since this page was loaded. Reload and try again.";
const rowGone = "A row was removed since this page was loaded. Reload and try again.";
const relationGone = "A linked record was deleted since this page was loaded, or is not of the right type. Reload and try again.";
const fieldGone = "A field was deleted or changed since this page was loaded. Reload and try again.";

// Custom field keys are definition ids, so an unknown id is a field deleted since the page loaded, not a typo.
function namesGoneField(type: ResolvedEntityType, body: unknown): boolean {
  if (!isRecord(body)) return false;
  return Object.keys(body).some((key) => isUuid(key) && !type.fields.some((field) => field.key === key));
}

export function entityRoutes(db: Db, stores: readonly EntityStore[], journal: Journal) {
  const bySlug = new Map(stores.map((store) => [store.type.slug, store]));

  function find(slug: string, reply: FastifyReply): EntityStore | undefined {
    const store = bySlug.get(slug);
    if (!store) reply.code(404).send({ message: `There is no entity type ${slug}.` });
    return store;
  }

  async function findRecord(params: RecordParams, reply: FastifyReply) {
    const store = find(params.slug, reply);
    if (!store) return undefined;
    const record = isUuid(params.id) ? await store.get(db, params.id) : undefined;
    if (!record) {
      reply.code(404).send({ message: `There is no such ${store.type.labels.singular}.` });
      return undefined;
    }
    return { store, record };
  }

  function label(verb: string, store: EntityStore, record: Pick<EntityRecord, "values">) {
    return `${verb} ${store.type.labels.singular} “${entityTitle(store.type, record.values)}”`;
  }

  // Writes from a stale page: the record is gone (404), a row it keeps was removed (409), an option it picks
  // was deleted (409; options are the only foreign keys a record write sets outside the record, custom option
  // values are checked by the store), a record a relation points at was deleted (409), or a custom field it names
  // was deleted or changed (409).
  async function refusingStale<T>(reply: FastifyReply, singular: string, write: () => Promise<T>) {
    try {
      return await write();
    } catch (error) {
      if (error instanceof RecordGone) return reply.code(404).send({ message: `There is no such ${singular}.` });
      if (error instanceof RowGone) return reply.code(409).send({ message: rowGone });
      if (error instanceof OptionGone) return reply.code(409).send({ message: optionGone });
      if (error instanceof RelationGone) return reply.code(409).send({ message: relationGone });
      if (error instanceof FieldGone) return reply.code(409).send({ message: fieldGone });
      if (pgErrorCode(error) === pgErrors.foreignKeyViolation) return reply.code(409).send({ message: optionGone });
      throw error;
    }
  }

  return async (app: FastifyInstance) => {
    app.get<{ Params: TypeParams }>("/api/entities/:slug", async (request, reply) => {
      const store = find(request.params.slug, reply);
      return store ? store.list(db) : reply;
    });

    app.post<{ Params: TypeParams }>("/api/entities/:slug", async (request, reply) => {
      const store = find(request.params.slug, reply);
      if (!store) return reply;
      const type = await store.resolve(db);
      if (namesGoneField(type, request.body)) return reply.code(409).send({ message: fieldGone });
      const parsed = parseEntityValues(type, request.body, "create");
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      const values = parsed.value;
      return refusingStale(reply, store.type.labels.singular, () => journal.record(label("Added", store, { values }), (tx) => store.create(tx, values)));
    });

    app.get<{ Params: RecordParams }>("/api/entities/:slug/:id", async (request, reply) => {
      const found = await findRecord(request.params, reply);
      return found ? found.record : reply;
    });

    app.patch<{ Params: RecordParams }>("/api/entities/:slug/:id", async (request, reply) => {
      const found = await findRecord(request.params, reply);
      if (!found) return reply;
      const { store, record } = found;
      const type = await store.resolve(db);
      if (namesGoneField(type, request.body)) return reply.code(409).send({ message: fieldGone });
      const parsed = parseEntityValues(type, request.body, "update");
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      const values = parsed.value;
      const next = { values: { ...record.values, ...values } };
      return refusingStale(reply, store.type.labels.singular, () => journal.record(label("Edited", store, next), (tx) => store.update(tx, record.id, values)));
    });

    app.delete<{ Params: RecordParams }>("/api/entities/:slug/:id", async (request, reply) => {
      const found = await findRecord(request.params, reply);
      if (!found) return reply;
      const { store, record } = found;
      return journal.record(label("Deleted", store, record), async (tx) => {
        await store.remove(tx, record.id);
        return record;
      });
    });

    app.get<{ Params: RecordParams }>("/api/entities/:slug/:id/references", async (request, reply) => {
      const found = await findRecord(request.params, reply);
      return found ? { count: await found.store.references(db, found.record.id) } : reply;
    });
  };
}
