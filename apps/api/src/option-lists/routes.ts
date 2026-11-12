import { isUuid, parseOptionListSave, parseOptionName } from "@jobtracker/shared";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "../db/database.js";
import { pgErrorCode, pgErrors } from "../db/errors.js";
import type { Journal } from "../journal/journal.js";
import { OptionListRefusal, type OptionListStore } from "./store.js";

interface ListParams {
  slug: string;
}

interface OptionParams extends ListParams {
  id: string;
}

export function optionListRoutes(db: Db, stores: readonly OptionListStore[], journal: Journal) {
  const bySlug = new Map(stores.map((store) => [store.definition.slug, store]));

  function find(slug: string, reply: FastifyReply): OptionListStore | undefined {
    const store = bySlug.get(slug);
    if (!store) reply.code(404).send({ message: `There is no list ${slug}.` });
    return store;
  }

  async function refusing<T>(reply: FastifyReply, write: () => Promise<T>, uniqueMessage: string) {
    try {
      return await write();
    } catch (error) {
      if (error instanceof OptionListRefusal) return reply.code(error.status).send({ message: error.message });
      if (pgErrorCode(error) === pgErrors.uniqueViolation) return reply.code(409).send({ message: uniqueMessage });
      throw error;
    }
  }

  // A save that deletes is named by what it deletes, so its toast says what Undo brings back.
  async function saveLabel(store: OptionListStore, deleted: readonly string[]): Promise<string> {
    const { definition } = store;
    if (deleted.length > 1) return `Deleted ${deleted.length} ${definition.labels.plural.toLowerCase()}`;
    const name = deleted[0] && (await store.list(db)).find((option) => option.id === deleted[0])?.name;
    return name ? `Deleted ${definition.labels.singular} "${name}"` : `Edited ${definition.title}`;
  }

  return async (app: FastifyInstance) => {
    app.get<{ Params: ListParams }>("/api/option-lists/:slug", async (request, reply) => {
      const store = find(request.params.slug, reply);
      return store ? store.list(db) : reply;
    });

    app.post<{ Params: ListParams }>("/api/option-lists/:slug", async (request, reply) => {
      const store = find(request.params.slug, reply);
      if (!store) return reply;
      const { labels } = store.definition;
      const name = parseOptionName(store.definition, request.body);
      if (!name.ok) return reply.code(400).send({ message: name.message });
      return refusing(
        reply,
        () => journal.record(`Added ${labels.singular} "${name.value}"`, (tx) => store.add(tx, name.value)),
        `A ${labels.singular.toLowerCase()} named "${name.value}" exists.`,
      );
    });

    app.put<{ Params: ListParams }>("/api/option-lists/:slug", async (request, reply) => {
      const store = find(request.params.slug, reply);
      if (!store) return reply;
      const save = parseOptionListSave(store.definition, request.body);
      if (!save.ok) return reply.code(400).send({ message: save.message });
      const label = await saveLabel(store, save.value.deleted);
      return refusing(
        reply,
        () => journal.record(label, (tx) => store.save(tx, save.value)),
        `${store.definition.title} changed since it was loaded. Reload and try again.`,
      );
    });

    app.get<{ Params: OptionParams }>("/api/option-lists/:slug/:id/usages", async (request, reply) => {
      const store = find(request.params.slug, reply);
      if (!store) return reply;
      if (!isUuid(request.params.id)) return reply.code(404).send({ message: "There is no such option." });
      return { count: await store.usages(db, request.params.id) };
    });
  };
}
