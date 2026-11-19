import {
  changeLabel,
  duplicateValues,
  type EntityRecord,
  type EntityValues,
  entityTitle,
  isEmptyValue,
  isRecord,
  isUuid,
  parseBulkIds,
  parseEntityValues,
  type ResolvedEntityType,
  type ResolvedField,
} from "@nextrole/shared";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "../db/database.js";
import { compareKeys } from "../db/lock-order.js";
import type { Journal, JournalReader, JournalTx } from "../journal/journal.js";
import { apiOptionListParts, optionSource } from "../option-lists/parts.js";
import { type EntityStore, FieldGone, noSuchRecord, RecordGone } from "./store.js";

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

  type Named = Pick<EntityRecord, "values" | "related">;

  async function label(how: "added" | "edited" | "deleted" | "duplicated", store: EntityStore, record: Named) {
    return changeLabel[how](store.type.labels.singular.toLowerCase(), await store.oneLine(db, record));
  }

  // A page saves one value at a time, so its undo step names that value.
  async function editLabel(type: ResolvedEntityType, store: EntityStore, before: EntityRecord, after: Named, keys: string[]) {
    const field = keys.length === 1 ? type.fields.find((candidate) => candidate.key === keys[0]) : undefined;
    if (!field) return label("edited", store, after);
    const [was, now] = [entityTitle(type, before), entityTitle(type, after)];
    return was === now ? changeLabel.changed({ text: field.label, user: field.custom !== null }, await store.oneLine(db, after)) : changeLabel.renamed(was, now);
  }

  const fieldName = (field: ResolvedField) => ({ text: field.label, user: field.custom !== null });

  // A value as a bulk label names it: null when cleared, an option by its name, undefined for any other value.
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

  // Counts only the records written, so a record deleted since is not in it.
  async function setLabel(tx: JournalTx, type: ResolvedEntityType, store: EntityStore, values: EntityValues, written: EntityRecord[]) {
    const keys = Object.keys(values);
    const field = keys.length === 1 ? type.fields.find((candidate) => candidate.key === keys[0]) : undefined;
    const to = field && (await valueName(tx, field, values[field.key]));
    const [only] = written;
    if (written.length === 1 && only) {
      const name = await store.oneLine(tx, only);
      if (!field) return changeLabel.edited(type.labels.singular.toLowerCase(), name);
      return typeof to === "string" ? changeLabel.nowIs(fieldName(field), name, to) : changeLabel.changed(fieldName(field), name);
    }
    const things = type.labels.plural.toLowerCase();
    return field && to !== undefined ? changeLabel.changedCount(fieldName(field), written.length, things, to) : changeLabel.editedCount(written.length, things);
  }

  // A record's title may be another record's (a relation), so the label reads it before the write.
  async function create(store: EntityStore, values: EntityValues, how: "added" | "duplicated" = "added") {
    return journal.record(await label(how, store, await store.describe(db, values)), (tx) => store.create(tx, values));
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
      return create(store, parsed.value);
    });

    // The same values on several records, as one change. A record deleted since is skipped; any other refusal writes
    // nothing. Rows of one table lock in id order.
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
        async (tx) => {
          const written: EntityRecord[] = [];
          for (const id of ids.value.toSorted(compareKeys)) {
            try {
              written.push(await store.update(tx, id, values));
            } catch (error) {
              if (!(error instanceof RecordGone)) throw error;
            }
          }
          return written;
        },
      );
    });

    // Answers the records as they were; one that is gone already is left out.
    app.post<{ Params: TypeParams }>("/api/entities/:slug/delete", async (request, reply) => {
      const store = find(request.params.slug, reply);
      if (!store) return reply;
      const ids = parseBulkIds(request.body);
      if (!ids.ok) return reply.code(400).send({ message: ids.message });
      const { singular, plural } = store.type.labels;
      return journal.record(
        async (tx, removed: EntityRecord[]) =>
          removed.length === 1 && removed[0]
            ? changeLabel.deleted(singular.toLowerCase(), await store.oneLine(tx, removed[0]))
            : changeLabel.deletedCount(removed.length, plural.toLowerCase()),
        async (tx) => {
          const records = await store.getMany(tx, ids.value);
          const removed = new Set(await store.remove(tx, ids.value));
          return records.filter((record) => removed.has(record.id));
        },
      );
    });

    // A POST, since a long list of ids does not fit a URL.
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
      const found = await findRecord(request.params, reply);
      if (!found) return reply;
      const { store, record } = found;
      const type = await store.resolve(db);
      if (namesGoneField(type, request.body)) throw new FieldGone();
      const parsed = parseEntityValues(type, request.body, "update");
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      const values = parsed.value;
      const next = await store.describe(db, { ...record.values, ...values });
      return journal.record(await editLabel(type, store, record, next, Object.keys(values)), (tx) => store.update(tx, record.id, values));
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

    // A new record with the record's own values; its reset fields take their create default, and link rows stay.
    app.post<{ Params: RecordParams }>("/api/entities/:slug/:id/duplicate", async (request, reply) => {
      const found = await findRecord(request.params, reply);
      if (!found) return reply;
      const { store, record } = found;
      if (!store.type.duplicate) return reply.code(404).send({ message: `${store.type.labels.plural} cannot be duplicated.` });
      const type = await store.resolve(db);
      const parsed = parseEntityValues(type, duplicateValues(type, record.values), "create");
      if (!parsed.ok) return reply.code(400).send({ message: parsed.message, errors: parsed.errors });
      return create(store, parsed.value, "duplicated");
    });
  };
}
