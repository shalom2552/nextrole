import {
  changeLabel,
  copy,
  duplicateValues,
  type EntityRecord,
  type EntityValues,
  entityTitle,
  fixedListOf,
  fixedValueOf,
  isEmptyValue,
  isRecord,
  isUuid,
  namedByText,
  parseBulkIds,
  parseEntityValues,
  type ResolvedEntityType,
  type ResolvedField,
  timeZoneHeader,
  titleFieldOf,
  withImplied,
  doneFieldOf,
  doneFieldsOf,
} from "@nextrole/shared";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Db } from "../db/database.js";
import { Refusal, accepted } from "../errors.js";
import type { Journal, JournalReader, JournalTx } from "../journal/journal.js";
import { queryOf } from "../query.js";
import { apiOptionListParts, optionNames } from "../option-lists/parts.js";
import { type EntityStore, FieldGone, noSuchRecord, RecordGone } from "./store.js";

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

const zoneOf = (request: FastifyRequest): string | undefined => {
  const zone = request.headers[timeZoneHeader];
  return typeof zone === "string" ? zone : undefined;
};

const archivedValues: Readonly<Record<string, boolean>> = { true: true, false: false };

function archivedOf(value: string | undefined): boolean {
  if (value === undefined) return false;
  const archived = archivedValues[value];
  if (archived === undefined) throw new Refusal(400, copy.server.records.archivedError);
  return archived;
}

const archiveActions = [
  { path: "archive", archived: true },
  { path: "restore", archived: false },
] as const;

export interface AfterCreate<Sent = unknown> {
  takes: string;
  parse(sent: unknown): Sent;
  run(tx: JournalTx, record: EntityRecord, sent: Sent): Promise<object>;
}

function takenOut(body: unknown, after: AfterCreate | undefined): { input: unknown; given?: unknown } {
  if (!after || !isRecord(body)) return { input: body };
  const { [after.takes]: given, ...input } = body;
  return { input, given };
}

export function entityRoutes(db: Db, stores: readonly EntityStore[], journal: Journal, afterCreate: Readonly<Record<string, AfterCreate>> = {}) {
  const bySlug = new Map(stores.map((store) => [store.type.slug, store]));

  function find(slug: string): EntityStore {
    const store = bySlug.get(slug);
    if (!store) throw new Refusal(404, copy.server.records.noTypeError(slug));
    return store;
  }

  async function findRecord(params: RecordParams, type?: ResolvedEntityType) {
    const store = find(params.slug);
    const record = isUuid(params.id) ? await store.get(db, params.id, type) : undefined;
    if (!record) throw new RecordGone(noSuchRecord(store.type));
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

  function doneLabel(type: ResolvedEntityType, before: EntityRecord, after: EntityRecord, values: EntityValues, name: string): string | undefined {
    const rule = doneFieldsOf(type);
    const field = doneFieldOf(type.fields.flatMap((candidate) => candidate.custom ?? []));
    if (!rule || !field || !Object.hasOwn(values, field.id) || Object.hasOwn(values, rule.state)) return undefined;
    const moved = (key: string) => JSON.stringify(before.values[key] ?? null) !== JSON.stringify(after.values[key] ?? null);
    if (!moved(rule.state) && !moved(rule.due)) return undefined;
    return type.editLabel?.({ [rule.state]: after.values[rule.state], ...(moved(rule.due) && { [rule.due]: after.values[rule.due] }) }, name, before.values);
  }

  async function valueName(db: JournalReader, field: ResolvedField, value: unknown): Promise<string | null | undefined> {
    if (isEmptyValue(value)) return null;
    if (field.kind === "fixedOption") return fixedValueOf(fixedListOf(field.fixedList), value)?.label;
    if (field.kind !== "singleOption" || typeof value !== "string") return undefined;
    return (await optionNames(db, apiOptionListParts, field.list, [value])).get(value);
  }

  async function setLabel(tx: JournalTx, type: ResolvedEntityType, store: EntityStore, values: EntityValues, written: EntityRecord[]) {
    const keys = Object.keys(values);
    const field = keys.length === 1 ? type.fields.find((candidate) => candidate.key === keys[0]) : undefined;
    const to = field && (await valueName(tx, field, values[field.key]));
    const [only] = written;
    if (written.length === 1 && only) {
      const name = await store.oneLine(tx, only);
      const said = type.editLabel?.(values, name, only.values);
      if (said) return said;
      if (!field) return changeLabel.edited(type.labels, name);
      return typeof to === "string" ? changeLabel.nowIs(fieldName(field), name, to) : changeLabel.changed(fieldName(field), name);
    }
    const said = type.bulkLabel?.(values, written.length);
    if (said) return said;
    return field && to !== undefined ? changeLabel.changedCount(fieldName(field), written.length, type.labels, to) : changeLabel.editedCount(written.length, type.labels);
  }

  async function archiveLabel(tx: JournalTx, store: EntityStore, archived: boolean, written: readonly EntityRecord[]) {
    const [only] = written;
    if (written.length === 1 && only) return changeLabel[archived ? "archived" : "restored"](store.type.labels, await store.oneLine(tx, only));
    return changeLabel[archived ? "archivedCount" : "restoredCount"](written.length, store.type.labels);
  }

  async function create(store: EntityStore, values: EntityValues, how: "added" | "duplicated" = "added", given?: unknown, timeZone?: string) {
    const after = afterCreate[store.type.slug];
    const sent = after?.parse(given);
    const { data, change } = await journal.record(
      (tx, { record }: { record: EntityRecord; extra: object | undefined }) => label(how, store, record, tx),
      async (tx) => {
        const record = await store.create(tx, values, timeZone);
        return { record, extra: await after?.run(tx, record, sent) };
      },
    );
    return { data: data.record, change, ...data.extra };
  }

  return async (app: FastifyInstance) => {
    app.get<{ Params: TypeParams; Querystring: { archived?: string } }>("/api/entities/:slug", { schema: queryOf("archived") }, async (request) =>
      find(request.params.slug).list(db, archivedOf(request.query.archived)),
    );

    app.post<{ Params: TypeParams }>("/api/entities/:slug", async (request) => {
      const store = find(request.params.slug);
      const type = await store.resolve(db);
      if (namesGoneField(type, request.body)) throw new FieldGone();
      const { input, given } = takenOut(request.body, afterCreate[store.type.slug]);
      return create(store, withImplied(type, accepted(parseEntityValues(type, input, "create"))), "added", given, zoneOf(request));
    });

    app.patch<{ Params: TypeParams }>("/api/entities/:slug", async (request) => {
      const store = find(request.params.slug);
      const ids = accepted(parseBulkIds(request.body));
      const type = await store.resolve(db);
      const given = (request.body as { values?: unknown }).values;
      if (namesGoneField(type, given)) throw new FieldGone();
      const values = accepted(parseEntityValues(type, given, "update"));
      return journal.record(
        (tx, written: EntityRecord[]) => setLabel(tx, type, store, values, written),
        (tx) => store.updateMany(tx, ids, withImplied(type, values), zoneOf(request)),
      );
    });

    app.post<{ Params: TypeParams }>("/api/entities/:slug/delete", async (request) => {
      const store = find(request.params.slug);
      const ids = accepted(parseBulkIds(request.body));
      return journal.record(
        async (tx, removed: EntityRecord[]) =>
          removed.length === 1 && removed[0] ? changeLabel.deleted(store.type.labels, await store.oneLine(tx, removed[0])) : changeLabel.deletedCount(removed.length, store.type.labels),
        async (tx) => {
          const records = await store.getMany(tx, ids);
          const removed = new Set(await store.remove(tx, ids));
          return records.filter((record) => removed.has(record.id));
        },
      );
    });

    for (const { path, archived } of archiveActions) {
      app.post<{ Params: TypeParams }>(`/api/entities/:slug/${path}`, async (request) => {
        const store = find(request.params.slug);
        const ids = accepted(parseBulkIds(request.body));
        return journal.record(
          (tx, written: EntityRecord[]) => archiveLabel(tx, store, archived, written),
          (tx) => store.archive(tx, ids, archived),
        );
      });

      app.post<{ Params: RecordParams }>(`/api/entities/:slug/:id/${path}`, async (request) => {
        const { store, record } = await findRecord(request.params);
        return journal.record(
          (tx, written: EntityRecord) => archiveLabel(tx, store, archived, [written]),
          async (tx) => (await store.archive(tx, [record.id], archived))[0] ?? record,
        );
      });
    }

    app.post<{ Params: TypeParams }>("/api/entities/:slug/references", async (request) => {
      const store = find(request.params.slug);
      return store.references(db, accepted(parseBulkIds(request.body)));
    });

    app.get<{ Params: RecordParams }>("/api/entities/:slug/:id", async (request) => (await findRecord(request.params)).record);

    app.patch<{ Params: RecordParams }>("/api/entities/:slug/:id", async (request) => {
      const type = await find(request.params.slug).resolve(db);
      const { store, record } = await findRecord(request.params, type);
      if (namesGoneField(type, request.body)) throw new FieldGone();
      const values = accepted(parseEntityValues(type, request.body, "update"));
      const written = withImplied(type, values);
      const next = await store.describe(db, { ...record.values, ...written }, type);
      const said = await editLabel(type, store, record, next, values);
      return journal.record(
        async (tx, after: EntityRecord) => doneLabel(type, record, after, values, await store.oneLine(tx, after)) ?? said,
        (tx) => store.update(tx, record.id, written, zoneOf(request)),
      );
    });

    app.delete<{ Params: RecordParams }>("/api/entities/:slug/:id", async (request) => {
      const { store, record } = await findRecord(request.params);
      return journal.record(await label("deleted", store, record), async (tx) => {
        await store.remove(tx, [record.id]);
        return record;
      });
    });

    app.get<{ Params: RecordParams }>("/api/entities/:slug/:id/references", async (request) => {
      const { store, record } = await findRecord(request.params);
      return store.references(db, [record.id]);
    });

    app.post<{ Params: RecordParams }>("/api/entities/:slug/:id/duplicate", async (request) => {
      const { store, record } = await findRecord(request.params);
      if (!store.type.duplicate) throw new Refusal(404, copy.server.records.noDuplicateError(store.type.labels));
      const type = await store.resolve(db);
      return create(store, accepted(parseEntityValues(type, duplicateValues(type, record.values), "create")), "duplicated");
    });
  };
}
