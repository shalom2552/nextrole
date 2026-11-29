import {
  changeLabel,
  copy,
  duplicateValues,
  type EntityRecord,
  type EntityValues,
  entityTitle,
  isEmptyValue,
  isRecord,
  isUuid,
  namedByText,
  parseBulkIds,
  parseEntityValues,
  type ResolvedEntityType,
  type ResolvedField,
  titleFieldOf,
  withImplied,
} from "@nextrole/shared";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "../db/database.js";
import type { Journal, JournalReader, JournalTx } from "../journal/journal.js";
import { apiOptionListParts, optionSource } from "../option-lists/parts.js";
import { type EntityStore, FieldGone, noSuchRecord } from "./store.js";

interface TypeParams {
  slug: string;
}

interface RecordParams extends TypeParams {
  id: string;
}

function namesGoneField(type: ResolvedEntityType, body: unknown): boolean {
  if (!isRecord(body)) return false;
  return Object.keys(body).some((key) => isUuid(key) && !type.fields.some((field) => field.key === key));
}

export type AfterCreate = (tx: JournalTx, record: EntityRecord) => Promise<object>;

export function entityRoutes(db: Db, stores: readonly EntityStore[], journal: Journal, afterCreate: Readonly<Record<string, AfterCreate>> = {}) {
  const bySlug = new Map(stores.map((store) => [store.type.slug, store]));

  function find(slug: string, reply: FastifyReply): EntityStore | undefined {
    const store = bySlug.get(slug);
    if (!store) reply.code(404).send({ message: copy.server.records.noTypeError(slug) });
    return store;
  }

  async function findRecord(params: RecordParams, reply: FastifyReply, type?: ResolvedEntityType) {
    const store = find(params.slug, reply);
    if (!store) return undefined;
    const record = isUuid(params.id) ? await store.get(db, params.id, type) : undefined;
    if (!record) {
      reply.code(404).send({ message: noSuchRecord(store.type) });
      return undefined;
    }
    return { store, record };
  }

  type Named = Pick<EntityRecord, "values" | "related">;

  const fieldName = (field: ResolvedField) => ({ text: field.label, user: field.custom !== null });

  async function label(how: "added" | "edited" | "deleted" | "duplicated", store: EntityStore, record: Named, reader: JournalReader = db) {
    return changeLabel[how](store.type.labels, await store.oneLine(reader, record));
  }

  async function editLabel(type: ResolvedEntityType, store: EntityStore, before: EntityRecord, after: Named, values: EntityValues) {
    const keys = Object.keys(values);
    const said = type.editLabel?.(values, await store.oneLine(db, after), before.values);
    if (said) return said;
    const field = keys.length === 1 ? type.fields.find((candidate) => candidate.key === keys[0]) : undefined;
    if (!field) return label("edited", store, after);
    const [was, now] = [entityTitle(type, before), entityTitle(type, after)];
    if (was === now || titleFieldOf(type)?.computed) return changeLabel.changed(fieldName(field), await store.oneLine(db, after));
    return namedByText(type) ? changeLabel.renamed(was, now) : changeLabel.nowIs(fieldName(field), await store.oneLine(db, before), now);
  }

  async function valueName(db: JournalReader, field: ResolvedField, value: unknown): Promise<string | null | undefined> {
    if (isEmptyValue(value)) return null;
    if (field.kind !== "singleOption" || typeof value !== "string") return undefined;
    const { table: options, scope } = optionSource(apiOptionListParts, field.list);
    const [option] = await db
      .select({ name: options.name })
      .from(options)
      .where(and(eq(options.id, value), scope));
    return option?.name as string | undefined;
  }

  async function setLabel(tx: JournalTx, type: ResolvedEntityType, store: EntityStore, values: EntityValues, written: EntityRecord[]) {
    const keys = Object.keys(values);
    const field = keys.length === 1 ? type.fields.find((candidate) => candidate.key === keys[0]) : undefined;
    const to = field && (await valueName(tx, field, values[field.key]));
    const [only] = written;
    if (written.length === 1 && only) {
      const name = await store.oneLine(tx, only);
      if (!field) return changeLabel.edited(type.labels, name);
      return typeof to === "string" ? changeLabel.nowIs(fieldName(field), name, to) : changeLabel.changed(fieldName(field), name);
    }
    return field && to !== undefined ? changeLabel.changedCount(fieldName(field), written.length, type.labels, to) : changeLabel.editedCount(written.length, type.labels);
  }

  async function create(store: EntityStore, values: EntityValues, how: "added" | "duplicated" = "added") {
    const after = afterCreate[store.type.slug];
    const { data, change } = await journal.record(
      (tx, { record }: { record: EntityRecord; extra: object | undefined }) => label(how, store, record, tx),
      async (tx) => {
        const record = await store.create(tx, values);
        return { record, extra: await after?.(tx, record) };
      },
    );
    return { data: data.record, change, ...data.extra };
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
      return create(store, withImplied(type, parsed.value));
    });

    app.patch<{ Params: TypeParams }>("/api/entities/:slug", async (request, reply) => {
      const store = find(request.params.slug, reply);
      if (!store) return reply;
      const ids = parseBulkIds(request.body);
      if (!ids.ok) return reply.code(400).send({ message: ids.message });
      const type = await store.resolve(db);
      const given = (request.body as { values?: unknown }).values;
      if (namesGoneField(type, given)) throw new FieldGone();
      const parsed = parseEntityValues(type, given, "update");
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      const values = parsed.value;
      return journal.record(
        (tx, written: EntityRecord[]) => setLabel(tx, type, store, values, written),
        (tx) => store.updateMany(tx, ids.value, withImplied(type, values)),
      );
    });

    app.post<{ Params: TypeParams }>("/api/entities/:slug/delete", async (request, reply) => {
      const store = find(request.params.slug, reply);
      if (!store) return reply;
      const ids = parseBulkIds(request.body);
      if (!ids.ok) return reply.code(400).send({ message: ids.message });
      return journal.record(
        async (tx, removed: EntityRecord[]) =>
          removed.length === 1 && removed[0]
            ? changeLabel.deleted(store.type.labels, await store.oneLine(tx, removed[0]))
            : changeLabel.deletedCount(removed.length, store.type.labels),
        async (tx) => {
          const records = await store.getMany(tx, ids.value);
          const removed = new Set(await store.remove(tx, ids.value));
          return records.filter((record) => removed.has(record.id));
        },
      );
    });

    app.post<{ Params: TypeParams }>("/api/entities/:slug/references", async (request, reply) => {
      const store = find(request.params.slug, reply);
      if (!store) return reply;
      const ids = parseBulkIds(request.body);
      return ids.ok ? store.references(db, ids.value) : reply.code(400).send({ message: ids.message });
    });

    app.get<{ Params: RecordParams }>("/api/entities/:slug/:id", async (request, reply) => {
      const found = await findRecord(request.params, reply);
      return found ? found.record : reply;
    });

    app.patch<{ Params: RecordParams }>("/api/entities/:slug/:id", async (request, reply) => {
      const type = await bySlug.get(request.params.slug)?.resolve(db);
      const found = await findRecord(request.params, reply, type);
      if (!found || !type) return reply;
      const { store, record } = found;
      if (namesGoneField(type, request.body)) throw new FieldGone();
      const parsed = parseEntityValues(type, request.body, "update");
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      const values = parsed.value;
      const written = withImplied(type, values);
      const next = await store.describe(db, { ...record.values, ...written }, type);
      return journal.record(await editLabel(type, store, record, next, values), (tx) => store.update(tx, record.id, written));
    });

    app.delete<{ Params: RecordParams }>("/api/entities/:slug/:id", async (request, reply) => {
      const found = await findRecord(request.params, reply);
      if (!found) return reply;
      const { store, record } = found;
      return journal.record(await label("deleted", store, record), async (tx) => {
        await store.remove(tx, [record.id]);
        return record;
      });
    });

    app.get<{ Params: RecordParams }>("/api/entities/:slug/:id/references", async (request, reply) => {
      const found = await findRecord(request.params, reply);
      return found ? found.store.references(db, [found.record.id]) : reply;
    });

    app.post<{ Params: RecordParams }>("/api/entities/:slug/:id/duplicate", async (request, reply) => {
      const found = await findRecord(request.params, reply);
      if (!found) return reply;
      const { store, record } = found;
      if (!store.type.duplicate) return reply.code(404).send({ message: copy.server.records.noDuplicateError(store.type.labels) });
      const type = await store.resolve(db);
      const parsed = parseEntityValues(type, duplicateValues(type, record.values), "create");
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      return create(store, parsed.value, "duplicated");
    });
  };
}
