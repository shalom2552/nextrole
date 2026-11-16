import { changeLabel, type EntityRecord, entityTitle, isRecord, isUuid, parseEntityValues, type ResolvedEntityType } from "@jobtracker/shared";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "../db/database.js";
import type { Journal } from "../journal/journal.js";
import { type EntityStore, FieldGone, noSuchRecord } from "./store.js";

interface TypeParams {
  slug: string;
}

interface RecordParams extends TypeParams {
  id: string;
}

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
      reply.code(404).send({ message: noSuchRecord(store.type) });
      return undefined;
    }
    return { store, record };
  }

  function label(how: "added" | "edited" | "deleted", store: EntityStore, record: Pick<EntityRecord, "values">) {
    return changeLabel[how](store.type.labels.singular.toLowerCase(), entityTitle(store.type, record.values));
  }

  // A page saves one value at a time, so its undo step names that value.
  function editLabel(type: ResolvedEntityType, store: EntityStore, before: EntityRecord, after: Pick<EntityRecord, "values">, keys: string[]) {
    const field = keys.length === 1 ? type.fields.find((candidate) => candidate.key === keys[0]) : undefined;
    if (!field) return label("edited", store, after);
    const [was, now] = [entityTitle(type, before.values), entityTitle(type, after.values)];
    return was === now ? changeLabel.changed({ text: field.label, user: field.custom !== null }, now) : changeLabel.renamed(was, now);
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
      if (namesGoneField(type, request.body)) throw new FieldGone();
      const parsed = parseEntityValues(type, request.body, "create");
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      const values = parsed.value;
      return journal.record(label("added", store, { values }), (tx) => store.create(tx, values));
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
      if (namesGoneField(type, request.body)) throw new FieldGone();
      const parsed = parseEntityValues(type, request.body, "update");
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      const values = parsed.value;
      const next = { values: { ...record.values, ...values } };
      return journal.record(editLabel(type, store, record, next, Object.keys(values)), (tx) => store.update(tx, record.id, values));
    });

    app.delete<{ Params: RecordParams }>("/api/entities/:slug/:id", async (request, reply) => {
      const found = await findRecord(request.params, reply);
      if (!found) return reply;
      const { store, record } = found;
      return journal.record(label("deleted", store, record), async (tx) => {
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
